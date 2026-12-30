from app.schemas.request import AnalyzeRequest
from app.schemas.response import AnalyzeResponse


class BriefPipeline:
    """End-to-end orchestration contract linking Cleaning -> Extraction -> Verification -> Risk -> Generation."""

    def analyze(self, payload: AnalyzeRequest) -> AnalyzeResponse:
        """Execute the full deterministic Quote-or-Block pipeline."""
        raise NotImplementedError("Pipeline wiring will be implemented during Round 2 build window.")
