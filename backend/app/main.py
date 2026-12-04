import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import settings
from app.core.database import engine
from app.core.redis import redis_client
from app.routers import auth, evaluate, flags


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Verify connections on startup
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    await redis_client.ping()
    yield
    await engine.dispose()
    await redis_client.aclose()


app = FastAPI(title=settings.APP_NAME, version="0.1.0", lifespan=lifespan)

raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["system"])
async def health_check():
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    redis_ok = await redis_client.ping()
    return {"status": "ok", "postgres": "connected", "redis": bool(redis_ok)}


app.include_router(auth.router)
app.include_router(flags.router)
app.include_router(evaluate.router)