import pytest
from pydantic import ValidationError

from app.schemas.household import HouseholdCreate

pytestmark = pytest.mark.unit


@pytest.fixture
def payload() -> dict:
    return {
        "district": "Madurai",
        "household_size": 4,
        "preferred_language": "Tamil",
        "winter_support_needs": "Needs blankets for two children.",
        "confirmed": True,
    }


def test_schema_strips_text_and_accepts_valid_payload(payload):
    payload["district"] = "  Madurai  "
    payload["preferred_language"] = " Tamil "

    household = HouseholdCreate.model_validate(payload)

    assert household.district == "Madurai"
    assert household.preferred_language == "Tamil"
    assert household.household_size == 4
    assert household.confirmed is True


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
def test_schema_rejects_missing_required_fields(payload, missing_field):
    del payload[missing_field]

    with pytest.raises(ValidationError):
        HouseholdCreate.model_validate(payload)


@pytest.mark.parametrize("invalid_size", [0, -1, 51, 2.5, "4", True, None])
def test_schema_rejects_invalid_household_size(payload, invalid_size):
    payload["household_size"] = invalid_size

    with pytest.raises(ValidationError):
        HouseholdCreate.model_validate(payload)


@pytest.mark.parametrize(
    "blank_field",
    ["district", "preferred_language", "winter_support_needs"],
)
def test_schema_rejects_blank_text_fields(payload, blank_field):
    payload[blank_field] = "   "

    with pytest.raises(ValidationError):
        HouseholdCreate.model_validate(payload)


def test_schema_rejects_unexpected_pii_fields(payload):
    payload["aadhaar_number"] = "0000-0000-0000"

    with pytest.raises(ValidationError):
        HouseholdCreate.model_validate(payload)
