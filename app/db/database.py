import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from app.core.errors import StorageError
from app.schemas.household import MAX_HOUSEHOLD_SIZE, HouseholdRecord

CREATE_HOUSEHOLDS_TABLE = f"""
CREATE TABLE IF NOT EXISTS households (
    id TEXT PRIMARY KEY,
    district TEXT NOT NULL CHECK (length(trim(district)) > 0),
    household_size INTEGER NOT NULL CHECK (household_size BETWEEN 1 AND {MAX_HOUSEHOLD_SIZE}),
    preferred_language TEXT NOT NULL CHECK (length(trim(preferred_language)) > 0),
    winter_support_needs TEXT NOT NULL CHECK (length(trim(winter_support_needs)) > 0),
    confirmed INTEGER NOT NULL CHECK (confirmed = 1),
    created_at TEXT NOT NULL
)
"""

SELECT_HOUSEHOLD_COLUMNS = (
    "id, district, household_size, preferred_language, "
    "winter_support_needs, confirmed, created_at"
)


class Database:
    """Small SQLite gateway using only parameterized queries."""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)

    def _ensure_parent(self) -> None:
        if self.path.parent != Path("."):
            self.path.parent.mkdir(parents=True, exist_ok=True)

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        self._ensure_parent()
        connection = sqlite3.connect(self.path)
        try:
            connection.row_factory = sqlite3.Row
            connection.execute("PRAGMA foreign_keys = ON")
            yield connection
        finally:
            connection.close()

    def initialize(self) -> None:
        try:
            with self._connect() as connection:
                connection.execute(CREATE_HOUSEHOLDS_TABLE)
                connection.commit()
        except sqlite3.Error as exc:
            raise StorageError(str(exc)) from exc

    def insert_household(self, record: HouseholdRecord) -> None:
        try:
            with self._connect() as connection:
                connection.execute(
                    """
                    INSERT INTO households (
                        id, district, household_size, preferred_language,
                        winter_support_needs, confirmed, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        record.id,
                        record.district,
                        record.household_size,
                        record.preferred_language,
                        record.winter_support_needs,
                        int(record.confirmed),
                        record.created_at.isoformat(),
                    ),
                )
                connection.commit()
        except sqlite3.Error as exc:
            raise StorageError(str(exc)) from exc

    def get_household(self, household_id: str) -> HouseholdRecord | None:
        try:
            with self._connect() as connection:
                row = connection.execute(
                    f"SELECT {SELECT_HOUSEHOLD_COLUMNS} FROM households WHERE id = ?",
                    (household_id,),
                ).fetchone()
        except sqlite3.Error as exc:
            raise StorageError(str(exc)) from exc

        if row is None:
            return None

        try:
            return HouseholdRecord(
                id=row["id"],
                district=row["district"],
                household_size=row["household_size"],
                preferred_language=row["preferred_language"],
                winter_support_needs=row["winter_support_needs"],
                confirmed=bool(row["confirmed"]),
                created_at=datetime.fromisoformat(row["created_at"]),
            )
        except (TypeError, ValueError) as exc:
            raise StorageError("Stored household record is invalid.") from exc
