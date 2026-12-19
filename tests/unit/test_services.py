import sqlite3

import pytest

from app.core.errors import HouseholdNotFoundError, UnconfirmedHouseholdError
from app.db.database import Database
from app.schemas.household import HouseholdCreate
from app.services.household_service import HouseholdService

pytestmark = pytest.mark.unit


def make_payload(**overrides) -> HouseholdCreate:
    data = {
        "district": "Madurai",
        "household_size": 4,
        "preferred_language": "Tamil",
        "winter_support_needs": "Needs blankets for two children.",
        "confirmed": True,
    }
    data.update(overrides)
    return HouseholdCreate.model_validate(data)


def test_service_rejects_unconfirmed_profile_without_persisting(tmp_path):
    database_path = tmp_path / "service.db"
    database = Database(database_path)
    database.initialize()
    service = HouseholdService(database)

    with pytest.raises(UnconfirmedHouseholdError):
        service.create_household(make_payload(confirmed=False))

    with sqlite3.connect(database_path) as connection:
        count = connection.execute("SELECT COUNT(*) FROM households").fetchone()[0]
    assert count == 0


def test_service_raises_not_found_for_unknown_id(tmp_path):
    database = Database(tmp_path / "service.db")
    database.initialize()
    service = HouseholdService(database)

    with pytest.raises(HouseholdNotFoundError):
        service.get_household("00000000-0000-0000-0000-000000000000")


def test_service_round_trip_persists_confirmed_profile(tmp_path):
    database = Database(tmp_path / "service.db")
    database.initialize()
    service = HouseholdService(database)

    created = service.create_household(make_payload())
    fetched = service.get_household(created.id)

    assert fetched == created
