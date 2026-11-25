"""AWS Lambda entry point: API Gateway HTTP API -> Mangum -> FastAPI, plus async background tasks."""
from __future__ import annotations

from mangum import Mangum

from . import cloud, db
from .main import app

cloud.restore(db.DATA_DIR)
db.init()
_asgi = Mangum(app, lifespan="off")
MUTATING = {"POST", "PUT", "PATCH", "DELETE"}


def handler(event, context):
    if isinstance(event, dict) and "fbr_task" in event:  # async self-invocation
        from . import services
        if event["fbr_task"] == "process":
            services.process_document(event["doc_id"], event.get("mode", "auto"))
        cloud.persist(db.DATA_DIR)
        return {"ok": True}
    resp = _asgi(event, context)
    method = (event.get("requestContext", {}).get("http", {}) or {}).get("method", "GET")
    if method in MUTATING:
        cloud.persist(db.DATA_DIR)
    return resp
