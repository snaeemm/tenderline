"""AWS Lambda support: persist SQLite + uploads in S3, run long jobs asynchronously.

Design (see docs/AWS_ARCHITECTURE.md):
  * Lambda runs with reserved concurrency 1, so one process owns the state at a time.
  * On cold start, the DB and uploaded PDFs are restored from s3://$STATE_BUCKET/state/ into /tmp.
  * After every mutating request (and every background job) they are written back.
  * Model extraction can exceed API Gateway's 30 s limit, so it runs in a separate async
    self-invocation of the same function.
No servers, no hourly-billed database, no VPC/NAT.
"""
from __future__ import annotations

import json
import logging
import os
from pathlib import Path

log = logging.getLogger("fleet.cloud")
IN_LAMBDA = bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
BUCKET = os.getenv("STATE_BUCKET")
PREFIX = "state/"


def _s3():
    import boto3
    return boto3.client("s3")


def restore(data_dir: Path) -> None:
    if not (IN_LAMBDA and BUCKET):
        return
    s3 = _s3()
    data_dir.mkdir(parents=True, exist_ok=True)
    pages = s3.get_paginator("list_objects_v2").paginate(Bucket=BUCKET, Prefix=PREFIX)
    n = 0
    for page in pages:
        for obj in page.get("Contents", []):
            rel = obj["Key"][len(PREFIX):]
            if not rel or rel.startswith("chroma/"):
                continue  # vector store is rebuilt in /tmp on demand
            dest = data_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            s3.download_file(BUCKET, obj["Key"], str(dest))
            n += 1
    log.info("restored %d state files from s3://%s/%s", n, BUCKET, PREFIX)


def persist(data_dir: Path) -> None:
    if not (IN_LAMBDA and BUCKET):
        return
    s3 = _s3()
    db = data_dir / "fleet_bid_review.db"
    if db.exists():
        import sqlite3
        with sqlite3.connect(db) as c:  # fold WAL into the main file before copying
            c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        s3.upload_file(str(db), BUCKET, PREFIX + db.name)
    up = data_dir / "uploads"
    if up.exists():
        existing = {o["Key"] for p in s3.get_paginator("list_objects_v2").paginate(Bucket=BUCKET, Prefix=PREFIX + "uploads/")
                    for o in p.get("Contents", [])}
        for f in up.glob("*.pdf"):
            key = f"{PREFIX}uploads/{f.name}"
            if key not in existing:
                s3.upload_file(str(f), BUCKET, key)


def run_async(task: str, **kwargs) -> bool:
    """In Lambda, invoke this same function asynchronously for a background task. Returns False locally."""
    if not IN_LAMBDA:
        return False
    import boto3
    boto3.client("lambda").invoke(FunctionName=os.environ["AWS_LAMBDA_FUNCTION_NAME"], InvocationType="Event",
                                  Payload=json.dumps({"fbr_task": task, **kwargs}).encode())
    return True
