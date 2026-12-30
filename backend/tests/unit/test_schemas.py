import pytest
from pydantic import ValidationError

from app.schemas.common import ScopeStatus, TextSpan
from app.schemas.request import AnalyzeRequest


def test_analyze_request_rejects_empty_text() -> None:
    with pytest.raises(ValidationError):
        AnalyzeRequest(raw_text="")


def test_text_span_accepts_verbatim_offsets() -> None:
    span = TextSpan(start=15, end=22, quote="website", sender="Client")
    assert span.quote == "website"
    assert ScopeStatus.CONFIRMED.value == "confirmed"
