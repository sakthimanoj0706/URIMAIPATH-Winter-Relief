from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from URIMAIPATH_* environment variables."""

    model_config = SettingsConfigDict(
        env_prefix="URIMAIPATH_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "URIMAIPATH Winter Relief API"
    app_version: str = "0.1.0"
    api_v1_prefix: str = "/api/v1"
    database_path: Path = Path("data/urimaipath.db")
    ollama_host: str = "http://127.0.0.1:11434"
    extraction_model_id: str = "qwen3:4b"
    extraction_timeout_seconds: float = Field(default=30.0, gt=0, le=120)
    extraction_max_tokens: int = Field(default=300, ge=32, le=2048)


@lru_cache
def get_settings() -> Settings:
    return Settings()
