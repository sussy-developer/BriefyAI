import pytest
from pydantic import ValidationError

from app.schemas.common import ScopeStatus, TextSpan
from app.schemas.request import AnalyzeRequest


def test_analyze_request_rejects_empty_text() -> None:
    with pytest.raises(ValidationError):
        AnalyzeRequest(raw_text="")


def test_analyze_request_rejects_whitespace_and_preserves_original() -> None:
    with pytest.raises(ValidationError):
        AnalyzeRequest(raw_text="   \n\t  ")

    raw = "  Build a website  "
    req = AnalyzeRequest(raw_text=raw)
    assert req.raw_text == raw


def test_text_span_accepts_verbatim_offsets() -> None:
    span = TextSpan(start=15, end=22, quote="website", sender="Client")
    assert span.quote == "website"
    assert ScopeStatus.CONFIRMED.value == "confirmed"


def test_text_span_rejects_invalid_bounds_and_empty_quote() -> None:
    with pytest.raises(ValidationError):
        TextSpan(start=10, end=5, quote="modern website")

    with pytest.raises(ValidationError):
        TextSpan(start=5, end=5, quote="modern website")

    with pytest.raises(ValidationError):
        TextSpan(start=0, end=4, quote="   ")
