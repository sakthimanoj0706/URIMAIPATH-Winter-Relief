from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def settings(tmp_path) -> Settings:
    """Give each test its own SQLite database."""
    return Settings(database_path=tmp_path / "test-households.db")


@pytest.fixture
def app(settings: Settings):
    return create_app(settings)


@pytest.fixture
def client(app) -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def valid_payload() -> dict:
    return {
        "district": "Madurai",
        "household_size": 4,
        "preferred_language": "Tamil",
        "winter_support_needs": "Needs blankets and warm clothing for two children.",
        "confirmed": True,
    }
