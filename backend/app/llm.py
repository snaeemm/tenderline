"""Model factory: the only place that knows which LLM / embedding provider is in use.

LLM_PROVIDER=ollama  -> ChatOllama + OllamaEmbeddings (local, default)
LLM_PROVIDER=bedrock -> ChatBedrock + BedrockEmbeddings (AWS, Phase 7)
Nothing else in the codebase changes when the provider is swapped.
"""
from __future__ import annotations

from langchain_core.embeddings import Embeddings
from langchain_core.language_models.chat_models import BaseChatModel

from .config import Settings, get_settings


def get_chat_model(settings: Settings | None = None) -> BaseChatModel:
    s = settings or get_settings()
    if s.llm_provider == "ollama":
        from langchain_ollama import ChatOllama

        return ChatOllama(model=s.ollama_model, base_url=s.ollama_base_url, temperature=0, seed=42,
                          num_ctx=8192, client_kwargs={"timeout": s.llm_timeout_s})
    if s.llm_provider == "bedrock":
        from langchain_aws import ChatBedrock  # optional dependency: `uv sync --extra aws`

        return ChatBedrock(model_id=s.bedrock_model_id, region_name=s.aws_region,
                           model_kwargs={"temperature": 0})
    raise ValueError(f"Unknown LLM_PROVIDER: {s.llm_provider!r}")


def get_embeddings(settings: Settings | None = None) -> Embeddings:
    s = settings or get_settings()
    if s.llm_provider == "ollama":
        from langchain_ollama import OllamaEmbeddings

        return OllamaEmbeddings(model=s.embed_model, base_url=s.ollama_base_url)
    if s.llm_provider == "bedrock":
        from langchain_aws import BedrockEmbeddings

        return BedrockEmbeddings(region_name=s.aws_region)
    raise ValueError(f"Unknown LLM_PROVIDER: {s.llm_provider!r}")


def ollama_available(settings: Settings | None = None) -> bool:
    import urllib.request

    s = settings or get_settings()
    try:
        with urllib.request.urlopen(f"{s.ollama_base_url}/api/tags", timeout=2) as r:
            return r.status == 200
    except Exception:
        return False
