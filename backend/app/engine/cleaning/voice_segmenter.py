from app.engine.cleaning.thread_cleaner import CleanedSegment


def segment_voice_transcript(segments: list[CleanedSegment]) -> list[CleanedSegment]:
    """Split run-on voice transcripts on conversational pivots without altering original character indices.

    Owner: Track 1 — Rajarshi.
    """
    raise NotImplementedError("Implement during Round 2 build window.")
