#!/usr/bin/env sh
set -eu

if [ "${ENABLE_EMBEDDED_WORKERS:-false}" = "true" ]; then
  echo "Starting embedded ARQ workers (q_realtime, q_enrichment, q_llm_batch, q_mail_io)..."
  arq app.workers.q_realtime.WorkerSettings &
  arq app.workers.q_enrichment.WorkerSettings &
  arq app.workers.q_llm_batch.WorkerSettings &
  arq app.workers.q_mail_io.WorkerSettings &
fi

PORT="${PORT:-8000}"
exec uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
