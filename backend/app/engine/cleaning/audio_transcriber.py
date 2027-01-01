import re
import shutil
import subprocess
import tempfile
import wave
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Protocol

import numpy as np
from faster_whisper import WhisperModel

from app.core.config import get_settings

_SAFE_EXT_RE = re.compile(r"^\.[A-Za-z0-9]{1,10}$")
_TRANSCRIPTION_PROMPT = (
    "Freelance client project requirements: website, e-commerce store, "
    "mobile app, redesign, Razorpay, Stripe, GST, animations, budget, deadline."
)
_MAX_TRANSCRIPT_CHARS = 50_000


class AudioTranscriptionError(Exception):
    """Base exception for audio decoding or speech-to-text failures."""


class AudioTooLargeError(AudioTranscriptionError):
    """Raised when an uploaded audio clip exceeds the configured size limit."""


class AudioUnsupportedError(AudioTranscriptionError):
    """Raised when no decodable audio track or intelligible speech is found."""


class AudioEngineUnavailableError(AudioTranscriptionError):
    """Raised when ffmpeg or the local Whisper runtime is unavailable."""


@dataclass(frozen=True, slots=True)
class AudioTranscriptionResult:
    """Normalized speech-to-text result emitted by AudioTranscriber."""

    transcript: str
    duration_seconds: float
    detected_language: str | None
    filename: str | None
    model: str


class AudioTranscriberProtocol(Protocol):
    """Minimal transcriber interface for dependency injection and testing."""

    max_bytes: int

    def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str | None = None,
        language: str | None = None,
    ) -> AudioTranscriptionResult: ...


@lru_cache(maxsize=2)
def get_whisper_model(model_name: str) -> WhisperModel:
    """Load and cache local CTranslate2 Whisper model on CPU (int8)."""
    try:
        return WhisperModel(model_name, device="cpu", compute_type="int8")
    except Exception as exc:
        raise AudioEngineUnavailableError(
            f"Unable to initialize local Whisper model '{model_name}': {exc}"
        ) from exc


def _sanitize_extension(filename: str | None) -> str:
    if not filename:
        return ".audio"
    suffix = Path(filename).suffix.lower()
    return suffix if _SAFE_EXT_RE.match(suffix) else ".audio"


def _load_normalized_wav(wav_path: Path) -> tuple[np.ndarray, float]:
    """Load a 16 kHz mono 16-bit PCM WAV into normalized float32 samples."""
    with wave.open(str(wav_path), "rb") as wav_file:
        frame_rate = wav_file.getframerate()
        frame_count = wav_file.getnframes()
        pcm_bytes = wav_file.readframes(frame_count)
    if frame_rate <= 0 or frame_count <= 0:
        return np.zeros(0, dtype=np.float32), 0.0
    samples = np.frombuffer(pcm_bytes, dtype=np.int16).astype(np.float32) / 32768.0
    return samples, frame_count / float(frame_rate)


def _transcode_to_wav(
    audio_bytes: bytes,
    *,
    filename: str | None,
    work_dir: Path,
) -> tuple[np.ndarray, float]:
    """Decode any ffmpeg-supported audio/video container to 16 kHz mono PCM."""
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise AudioEngineUnavailableError(
            "FFmpeg binary was not found on PATH; cannot decode audio uploads."
        )

    src_path = work_dir / f"upload{_sanitize_extension(filename)}"
    wav_path = work_dir / "normalized.wav"
    src_path.write_bytes(audio_bytes)

    try:
        proc = subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-hide_banner",
                "-loglevel",
                "error",
                "-i",
                str(src_path),
                "-vn",
                "-ac",
                "1",
                "-ar",
                "16000",
                "-c:a",
                "pcm_s16le",
                str(wav_path),
            ],
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise AudioUnsupportedError(
            "Audio decoding timed out. Try a shorter voice clip."
        ) from exc

    if proc.returncode != 0 or not wav_path.exists() or wav_path.stat().st_size <= 44:
        raise AudioUnsupportedError(
            "Could not decode a valid audio track from this file. "
            "Upload any playable audio or video clip (mp3, wav, ogg, opus, m4a, webm, mp4)."
        )

    samples, duration = _load_normalized_wav(wav_path)
    if duration <= 0.0 or samples.size == 0:
        raise AudioUnsupportedError("Uploaded audio contains zero playable frames.")

    return samples, round(duration, 2)


class AudioTranscriber:
    """Any-format audio decoder (FFmpeg) + local Whisper speech-to-text."""

    def __init__(
        self,
        model_name: str | None = None,
        max_bytes: int | None = None,
        beam_size: int | None = None,
    ) -> None:
        settings = get_settings()
        self.model_name = model_name or settings.whisper_model
        self.max_bytes = (
            max_bytes if max_bytes is not None else settings.max_audio_upload_bytes
        )
        self.beam_size = (
            beam_size if beam_size is not None else settings.whisper_beam_size
        )

    def _run_whisper(
        self,
        model: WhisperModel,
        audio_samples: np.ndarray,
        *,
        language: str | None,
        vad_filter: bool,
    ) -> tuple[str, str | None]:
        segments, info = model.transcribe(
            audio_samples,
            beam_size=self.beam_size,
            vad_filter=vad_filter,
            language=language,
            initial_prompt=_TRANSCRIPTION_PROMPT if vad_filter else None,
            condition_on_previous_text=False,
            no_speech_threshold=0.6,
        )
        parts = [
            seg.text.strip()
            for seg in segments
            if seg.text and seg.text.strip() and getattr(seg, "no_speech_prob", 0.0) < 0.85
        ]
        transcript = " ".join(parts).strip()
        detected_lang = getattr(info, "language", None) or language
        return transcript, detected_lang

    def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str | None = None,
        language: str | None = None,
    ) -> AudioTranscriptionResult:
        if not audio_bytes:
            raise AudioUnsupportedError("Uploaded audio file is empty.")
        if len(audio_bytes) > self.max_bytes:
            limit_mb = max(1, self.max_bytes // (1024 * 1024))
            raise AudioTooLargeError(
                f"Audio file exceeds the {limit_mb} MB upload limit."
            )

        normalized_lang: str | None = None
        if language and language.strip() and language.strip().lower() != "auto":
            normalized_lang = language.strip().lower()

        with tempfile.TemporaryDirectory(prefix="briefready_audio_") as tmp_dir:
            audio_samples, duration = _transcode_to_wav(
                audio_bytes,
                filename=filename,
                work_dir=Path(tmp_dir),
            )
            model = get_whisper_model(self.model_name)

            transcript, detected_lang = self._run_whisper(
                model,
                audio_samples,
                language=normalized_lang,
                vad_filter=True,
            )
            # Retry once without VAD only for short clips where energy exceeds silence.
            if not transcript and float(np.max(np.abs(audio_samples))) > 0.005:
                transcript, detected_lang = self._run_whisper(
                    model,
                    audio_samples,
                    language=normalized_lang,
                    vad_filter=False,
                )

        if not transcript:
            raise AudioUnsupportedError(
                "No intelligible speech was detected in this audio file."
            )

        if len(transcript) > _MAX_TRANSCRIPT_CHARS:
            transcript = transcript[:_MAX_TRANSCRIPT_CHARS].rstrip()

        return AudioTranscriptionResult(
            transcript=transcript,
            duration_seconds=duration,
            detected_language=detected_lang,
            filename=Path(filename).name if filename else None,
            model=self.model_name,
        )
