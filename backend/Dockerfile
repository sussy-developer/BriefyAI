FROM python:3.12-slim

ARG WHISPER_MODEL=tiny

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/app/.cache/huggingface \
    WHISPER_MODEL=${WHISPER_MODEL}

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && python -m spacy download en_core_web_sm \
    && python -c "import os; from faster_whisper import WhisperModel; WhisperModel(os.environ['WHISPER_MODEL'], device='cpu', compute_type='int8')"

COPY app ./app
COPY scripts ./scripts

RUN python scripts/reset_demo_db.py --seed

EXPOSE 8000

CMD sh -c 'if [ ! -f "${SQLITE_DB_PATH:-briefready.db}" ]; then python scripts/reset_demo_db.py --seed; fi && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}'
