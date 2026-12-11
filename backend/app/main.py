from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.db import get_upload_dir, init_db
from app.routers import auth, portfolio, tenders
from app.services.extractor import log_gemini_startup_status

load_dotenv(override=False)
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    log_gemini_startup_status()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="BidSure Decision Support API",
        version="1.0.0",
        description="Deterministic cash-flow, bank guarantee, and liquidity decision engine for contractors.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    upload_dir = get_upload_dir()
    app.mount("/uploads", StaticFiles(directory=str(upload_dir)), name="uploads")

    app.include_router(auth.router, tags=["Authentication & Onboarding"])
    app.include_router(portfolio.router, tags=["Portfolio & Dashboard"])
    app.include_router(tenders.router, tags=["Tenders & Simulation"])

    return app


app = create_app()
