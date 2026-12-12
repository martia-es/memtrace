"""Reads the JSON object an LLM was asked to answer with, tolerating a code fence or surrounding prose."""

import json
import re


def json_object(raw: str) -> dict:
    """The JSON object in `raw`. Raises `ValueError` when there is none."""
    text = raw.strip()
    fenced = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, re.DOTALL)
    if fenced:
        text = fenced.group(1)
    try:
        value = json.loads(text)
    except ValueError:
        start, end = text.find("{"), text.rfind("}")
        if start < 0 or end <= start:
            raise
        value = json.loads(text[start : end + 1])
    if not isinstance(value, dict):
        raise ValueError("The answer is not a JSON object")
    return value
