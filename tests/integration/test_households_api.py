import sqlite3
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.errors import StorageError
from app.main import create_app

pytestmark = pytest.mark.integration

HOUSEHOLDS_URL = "/api/v1/households"


def count_households(database_path) -> int:
    with sqlite3.connect(database_path) as connection:
        return connection.execute("SELECT COUNT(*) FROM households").fetchone()[0]


def test_health_returns_ok(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "URIMAIPATH Winter Relief API",
        "version": "0.1.0",
    }


def test_openapi_document_exposes_versioned_endpoints(client):
    response = client.get("/openapi.json")

    assert response.status_code == 200
    paths = response.json()["paths"]
    assert "/health" in paths
    assert HOUSEHOLDS_URL in paths
    assert f"{HOUSEHOLDS_URL}/{{household_id}}" in paths
    assert client.get("/docs").status_code == 200


def test_valid_household_intake_returns_created_id_and_location(client, valid_payload):
    response = client.post(HOUSEHOLDS_URL, json=valid_payload)

    assert response.status_code == 201
    data = response.json()["data"]
    parsed_id = UUID(data["id"])
    assert str(parsed_id) == data["id"]
    assert data["district"] == valid_payload["district"]
    assert data["household_size"] == valid_payload["household_size"]
    assert data["preferred_language"] == valid_payload["preferred_language"]
    assert data["winter_support_needs"] == valid_payload["winter_support_needs"]
    assert data["confirmed"] is True
    assert data["created_at"]
    assert response.headers["location"] == f"{HOUSEHOLDS_URL}/{data['id']}"


@pytest.mark.parametrize(
    "missing_field",
    [
        "district",
        "household_size",
        "preferred_language",
        "winter_support_needs",
        "confirmed",
    ],
)
def test_missing_required_values_are_rejected(client, valid_payload, missing_field):
    del valid_payload[missing_field]

    response = client.post(HOUSEHOLDS_URL, json=valid_payload)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    fields = {
        detail["field"] for detail in response.json()["error"].get("details", [])
    }
    assert any(field.endswith(missing_field) for field in fields)


@pytest.mark.parametrize("invalid_size", [0, -2, 51, "four", True])
def test_invalid_household_size_is_rejected(client, valid_payload, invalid_size):
    valid_payload["household_size"] = invalid_size

    response = client.post(HOUSEHOLDS_URL, json=valid_payload)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert any(detail["field"] == "household_size" for detail in error["details"])


def test_unconfirmed_profile_is_rejected_and_not_persisted(
    client, settings, valid_payload
):
    valid_payload["confirmed"] = False

    response = client.post(HOUSEHOLDS_URL, json=valid_payload)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "unconfirmed_profile"
    assert count_households(settings.database_path) == 0


def test_confirmed_profile_is_persisted_in_sqlite(client, settings, valid_payload):
    response = client.post(HOUSEHOLDS_URL, json=valid_payload)
    household_id = response.json()["data"]["id"]

    with sqlite3.connect(settings.database_path) as connection:
        connection.row_factory = sqlite3.Row
        row = connection.execute(
            "SELECT * FROM households WHERE id = ?", (household_id,)
        ).fetchone()

    assert row is not None
    assert row["district"] == valid_payload["district"]
    assert row["household_size"] == valid_payload["household_size"]
    assert row["preferred_language"] == valid_payload["preferred_language"]
    assert row["winter_support_needs"] == valid_payload["winter_support_needs"]
    assert row["confirmed"] == 1


def test_saved_profile_can_be_retrieved(client, valid_payload):
    created = client.post(HOUSEHOLDS_URL, json=valid_payload).json()["data"]

    response = client.get(f"{HOUSEHOLDS_URL}/{created['id']}")

    assert response.status_code == 200
    assert response.json()["data"] == created


def test_unknown_household_id_returns_not_found(client):
    response = client.get(f"{HOUSEHOLDS_URL}/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {
        "error": {
            "code": "household_not_found",
            "message": "Household not found.",
        }
    }


def test_injection_like_household_id_is_treated_as_unknown(client):
    response = client.get(f"{HOUSEHOLDS_URL}/' OR 1=1 --")

    assert response.status_code == 404


def test_invalid_json_payload_is_rejected(client):
    response = client.post(
        HOUSEHOLDS_URL,
        content="{not valid json",
        headers={"Content-Type": "application/json"},
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_non_object_json_payload_is_rejected(client):
    response = client.post(HOUSEHOLDS_URL, json=["not", "an", "object"])

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_unexpected_fields_are_rejected(client, valid_payload):
    valid_payload["aadhaar_number"] = "0000-0000-0000"

    response = client.post(HOUSEHOLDS_URL, json=valid_payload)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_validation_errors_do_not_echo_submitted_input(client, valid_payload):
    secret_like_value = "PRIVATE-NEEDS-TEXT-DO-NOT-ECHO"
    valid_payload["household_size"] = secret_like_value

    response = client.post(HOUSEHOLDS_URL, json=valid_payload)

    assert response.status_code == 422
    assert secret_like_value not in response.text


def test_storage_failure_returns_generic_internal_error(app, client, valid_payload):
    def fail_insert(_record):
        raise StorageError("disk is full at C:/private/path")

    app.state.db.insert_household = fail_insert

    response = client.post(HOUSEHOLDS_URL, json=valid_payload)

    assert response.status_code == 500
    assert response.json() == {
        "error": {
            "code": "internal_error",
            "message": "An unexpected error occurred.",
        }
    }
    assert "private" not in response.text
    assert "disk" not in response.text


def test_separate_app_databases_are_isolated(tmp_path, valid_payload):
    settings_a = Settings(database_path=tmp_path / "database-a.db")
    settings_b = Settings(database_path=tmp_path / "database-b.db")

    with (
        TestClient(create_app(settings_a)) as client_a,
        TestClient(create_app(settings_b)) as client_b,
    ):
        created = client_a.post(HOUSEHOLDS_URL, json=valid_payload)
        assert created.status_code == 201
        household_id = created.json()["data"]["id"]

        assert client_a.get(f"{HOUSEHOLDS_URL}/{household_id}").status_code == 200
        assert client_b.get(f"{HOUSEHOLDS_URL}/{household_id}").status_code == 404

    assert count_households(settings_a.database_path) == 1
    assert count_households(settings_b.database_path) == 0
