from datetime import datetime, timezone
from uuid import uuid4

from app.core.errors import HouseholdNotFoundError, UnconfirmedHouseholdError
from app.db.database import Database
from app.schemas.household import HouseholdCreate, HouseholdRecord


class HouseholdService:
    """Owns household confirmation, identity creation, and persistence orchestration."""

    def __init__(self, database: Database) -> None:
        self._database = database

    def create_household(self, payload: HouseholdCreate) -> HouseholdRecord:
        if not payload.confirmed:
            raise UnconfirmedHouseholdError()

        record = HouseholdRecord(
            id=str(uuid4()),
            district=payload.district,
            household_size=payload.household_size,
            preferred_language=payload.preferred_language,
            winter_support_needs=payload.winter_support_needs,
            confirmed=True,
            created_at=datetime.now(timezone.utc),
        )
        self._database.insert_household(record)
        return record

    def get_household(self, household_id: str) -> HouseholdRecord:
        record = self._database.get_household(household_id)
        if record is None:
            raise HouseholdNotFoundError()
        return record
