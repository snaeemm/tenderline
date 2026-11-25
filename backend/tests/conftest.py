from pathlib import Path

import pytest
from langchain_core.runnables import RunnableLambda

SAMPLES = Path(__file__).resolve().parents[2] / "data" / "samples"


@pytest.fixture(scope="session", autouse=True)
def sample_pdfs():
    if not (SAMPLES / "bid_gulf_axle.pdf").exists():
        import subprocess, sys
        subprocess.run([sys.executable, str(Path(__file__).resolve().parents[1] / "scripts" / "generate_samples.py")], check=True)
    return SAMPLES


def mock_chain(result):
    """Stands in for the LLM chain: returns a fixed LLMBidExtraction (no Ollama needed)."""
    return RunnableLambda(lambda _inputs: result)
