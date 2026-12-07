from __future__ import annotations

import asyncio
from typing import List, Tuple

from arq.connections import RedisSettings
from arq.worker import Worker, create_worker

from app.core.config import get_settings
from app.workers import q_enrichment, q_llm_batch, q_mail_io, q_realtime


async def start_embedded_workers() -> Tuple[List[Worker], List[asyncio.Task]]:
    """
    Runs all 4 ARQ queues + q_mail_io cron jobs inside the FastAPI event loop
    so single-container free deployments (e.g. Render 512MB) execute full async queues
    without spawning 5 separate Python processes.
    """
    redis_settings = RedisSettings.from_dsn(get_settings().REDIS_URL)
    worker_classes = [
        q_realtime.WorkerSettings,
        q_enrichment.WorkerSettings,
        q_llm_batch.WorkerSettings,
        q_mail_io.WorkerSettings,
    ]
    workers: List[Worker] = []
    tasks: List[asyncio.Task] = []

    for cls in worker_classes:
        w = create_worker(
            cls,
            redis_settings=redis_settings,
            handle_signals=False,
            on_startup=None,
            on_shutdown=None,
        )
        workers.append(w)
        tasks.append(asyncio.create_task(w.main(), name=f"arq_{cls.queue_name}"))

    return workers, tasks


async def stop_embedded_workers(workers: List[Worker], tasks: List[asyncio.Task]) -> None:
    for t in tasks:
        t.cancel()
    for t in tasks:
        try:
            await t
        except asyncio.CancelledError:
            pass
    for w in workers:
        try:
            await w.close()
        except Exception:
            pass
