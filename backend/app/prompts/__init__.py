"""Versioned ChatPromptTemplates. Bump the version constant whenever wording changes,
so stored extractions record exactly which prompt produced them."""
from .extraction import EXTRACTION_PROMPT, EXTRACTION_PROMPT_JSON, EXTRACTION_PROMPT_VERSION, COMMERCIAL_TASK, TECHNICAL_TASK

__all__ = ["EXTRACTION_PROMPT", "EXTRACTION_PROMPT_JSON", "EXTRACTION_PROMPT_VERSION",
           "COMMERCIAL_TASK", "TECHNICAL_TASK"]
