from enum import Enum

from pydantic import BaseModel, Field, model_validator


class ScopeStatus(str, Enum):
    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"


class ProjectArchetype(str, Enum):
    WEBSITE = "website"
    ECOMMERCE = "ecommerce"
    APP = "app"
    REDESIGN = "redesign"


class OutreachTone(str, Enum):
    WHATSAPP = "whatsapp"
    EMAIL = "email"
    FORMAL = "formal"


class ExportFormat(str, Enum):
    MARKDOWN = "markdown"
    PLAIN_TEXT = "plain_text"


class TextSpan(BaseModel):
    """Verbatim character anchor inside the immutable original request."""

    start: int = Field(ge=0)
    end: int = Field(ge=0)
    quote: str
    sender: str | None = None
    timestamp: str | None = None

    @model_validator(mode="after")
    def validate_span(self):
        if self.end <= self.start:
            raise ValueError("end must be greater than start")

        if not self.quote.strip():
            raise ValueError("quote cannot be empty")

        return self
