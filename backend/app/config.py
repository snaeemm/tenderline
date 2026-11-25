"""Runtime configuration from environment variables (12-factor)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    llm_provider: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "ollama"))  # ollama | bedrock
    ollama_model: str = field(default_factory=lambda: os.getenv("OLLAMA_MODEL", "qwen2.5:7b-instruct"))
    ollama_base_url: str = field(default_factory=lambda: os.getenv("OLLAMA_BASE_URL", "http://localhost:11434"))
    embed_model: str = field(default_factory=lambda: os.getenv("EMBED_MODEL", "nomic-embed-text"))
    bedrock_model_id: str = field(default_factory=lambda: os.getenv("BEDROCK_MODEL_ID", "amazon.nova-lite-v1:0"))
    bedrock_embed_model_id: str = field(default_factory=lambda: os.getenv("BEDROCK_EMBED_MODEL_ID", "amazon.titan-embed-text-v2:0"))
    aws_region: str = field(default_factory=lambda: os.getenv("BEDROCK_REGION") or os.getenv("AWS_REGION", "us-east-1"))
    llm_timeout_s: float = field(default_factory=lambda: float(os.getenv("LLM_TIMEOUT_S", "180")))


def get_settings() -> Settings:
    # LangSmith tracing is opt-in: LangChain reads LANGSMITH_TRACING / LANGSMITH_API_KEY itself.
    os.environ.setdefault("LANGSMITH_TRACING", "false")
    return Settings()
