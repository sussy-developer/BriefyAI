import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from app.engine.cleaning.audio_transcriber import (
    AudioTooLargeError,
    AudioTranscriber,
    AudioUnsupportedError,
    _sanitize_extension,
    _transcode_to_wav,
    get_whisper_model,
)


def _generate_audio_sample(target: Path, fmt_args: list[str]) -> bytes:
    ffmpeg_bin = shutil.which("ffmpeg")
    assert ffmpeg_bin is not None
    subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=0.6",
            *fmt_args,
            str(target),
        ],
        check=True,
    )
    return target.read_bytes()


def test_sanitize_extension_strips_unsafe_suffixes() -> None:
    assert _sanitize_extension("voice note.OPUS") == ".opus"
    assert _sanitize_extension("clip.m4a") == ".m4a"
    assert _sanitize_extension("weird.toolongextension") == ".audio"
    assert _sanitize_extension(None) == ".audio"


@pytest.mark.parametrize(
    ("filename", "fmt_args"),
    [
        ("sample.wav", []),
        ("sample.mp3", ["-c:a", "libmp3lame"]),
        ("sample.ogg", ["-c:a", "libopus"]),
        ("sample.m4a", ["-c:a", "aac"]),
        ("sample.webm", ["-c:a", "libopus"]),
    ],
)
def test_transcode_to_wav_normalizes_any_supported_format(
    tmp_path: Path,
    filename: str,
    fmt_args: list[str],
) -> None:
    raw_bytes = _generate_audio_sample(tmp_path / filename, fmt_args)
    work_dir = tmp_path / f"work_{Path(filename).stem}"
    work_dir.mkdir()

    samples, duration = _transcode_to_wav(
        raw_bytes,
        filename=filename,
        work_dir=work_dir,
    )

    assert isinstance(samples, np.ndarray)
    assert samples.dtype == np.float32
    assert 0.4 <= duration <= 0.8
    assert samples.size == pytest.approx(round(duration * 16000), abs=400)


def test_transcribe_rejects_empty_oversize_and_corrupt_bytes(tmp_path: Path) -> None:
    transcriber = AudioTranscriber(model_name="base", max_bytes=128)

    with pytest.raises(AudioUnsupportedError, match="empty"):
        transcriber.transcribe(b"", filename="empty.wav")

    with pytest.raises(AudioTooLargeError, match="upload limit"):
        transcriber.transcribe(b"x" * 129, filename="huge.mp3")

    with pytest.raises(AudioUnsupportedError, match="valid audio"):
        transcriber.transcribe(b"not-a-valid-media-stream", filename="bad.ogg")


def test_transcribe_retries_without_vad_for_short_clips(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    wav_bytes = _generate_audio_sample(tmp_path / "short.wav", [])
    transcriber = AudioTranscriber(model_name="base")
    calls: list[bool] = []

    monkeypatch.setattr(
        "app.engine.cleaning.audio_transcriber.get_whisper_model",
        lambda _name: object(),
    )

    def _fake_run(
        _model: object,
        audio_samples: np.ndarray,
        *,
        language: str | None,
        vad_filter: bool,
    ) -> tuple[str, str | None]:
        assert audio_samples.dtype == np.float32
        assert audio_samples.size > 0
        calls.append(vad_filter)
        if vad_filter:
            return "", "en"
        return "Build a modern ecommerce website.", language or "en"

    monkeypatch.setattr(transcriber, "_run_whisper", _fake_run)

    result = transcriber.transcribe(wav_bytes, filename="voice/../../clip.wav", language="EN")

    assert calls == [True, False]
    assert result.transcript == "Build a modern ecommerce website."
    assert result.detected_language == "en"
    assert result.filename == "clip.wav"
    assert result.duration_seconds >= 0.4


def test_cached_whisper_model_loads_locally() -> None:
    first = get_whisper_model("base")
    second = get_whisper_model("base")
    assert first is second
