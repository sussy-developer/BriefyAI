class BriefReadyError(Exception):
    """Base domain exception for BriefReady."""


class QuoteVerificationError(BriefReadyError):
    """Raised when a requirement fails verbatim Quote-or-Block checks."""


class ProjectNotFoundError(BriefReadyError):
    """Raised when a requested project ID does not exist."""
