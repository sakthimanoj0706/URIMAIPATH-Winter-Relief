import pytest
from pydantic import ValidationError

from app.schemas.extraction import (
    DistrictFieldOutput,
    ExtractionData,
    ExtractionRequest,
    HouseholdSizeFieldOutput,
    RawExtractionDraft,
    RawFieldExtraction,
)

pytestmark = pytest.mark.unit


def make_extraction_data(**overrides) -> dict:
    data = {
        "district": "Madurai",
        "household_size": 4,
        "preferred_language": "Tamil",
        "winter_support_needs": "blankets",
        "field_evidence": {
            "district": "Madurai",
            "household_size": "4 people",
            "preferred_language": "Tamil",
            "winter_support_needs": "blankets",
        },
        "missing_fields": [],
        "requires_confirmation": True,
    }
    data.update(overrides)
    return data


def test_extraction_request_trims_description_and_accepts_short_note():
    request = ExtractionRequest(description="  Madurai family of 4 needs blankets.  ")

    assert request.description == "Madurai family of 4 needs blankets."


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"description": ""},
        {"description": "   "},
        {"description": "x" * 2001},
        {"description": 123},
        {"description": "valid", "confirmed": True},
    ],
)
def test_extraction_request_rejects_invalid_payloads(payload):
    with pytest.raises(ValidationError):
        ExtractionRequest.model_validate(payload)


def test_raw_extraction_draft_rejects_extra_keys_so_agent_cannot_add_decision_fields():
    with pytest.raises(ValidationError):
        RawExtractionDraft.model_validate({"eligible": True})
    with pytest.raises(ValidationError):
        RawExtractionDraft.model_validate(
            {"district": {"value": "Madurai", "evidence": "Madurai", "approved": True}}
        )
    with pytest.raises(ValidationError):
        RawFieldExtraction.model_validate(
            {"value": "Madurai", "evidence": "Madurai", "priority": "high"}
        )


def test_raw_extraction_draft_accepts_nullable_fields_and_strict_scalar_values():
    empty = RawExtractionDraft.model_validate(
        {
            "district": {"value": None, "evidence": None},
            "household_size": {"value": 4, "evidence": "4 people"},
            "winter_support_needs": {"value": None},
        }
    )

    assert empty.district is not None
    assert empty.district.value is None
    assert empty.household_size is not None
    assert empty.household_size.value == 4
    assert empty.winter_support_needs is not None
    assert empty.winter_support_needs.value is None
    assert empty.preferred_language is None

    with pytest.raises(ValidationError):
        RawFieldExtraction.model_validate({"value": True, "evidence": "1 person"})
    with pytest.raises(ValidationError):
        RawFieldExtraction.model_validate({"value": ["4"], "evidence": "4 people"})


def test_field_specific_structured_output_models_are_strict_and_forbid_extra_output():
    DistrictFieldOutput.model_validate({"district": "Madurai", "evidence": "Madurai"})
    HouseholdSizeFieldOutput.model_validate({"household_size": 4, "evidence": "4 people"})
    HouseholdSizeFieldOutput.model_validate({"household_size": None, "evidence": None})

    with pytest.raises(ValidationError):
        DistrictFieldOutput.model_validate(
            {"district": "Madurai", "evidence": "Madurai", "eligible": True}
        )
    with pytest.raises(ValidationError):
        HouseholdSizeFieldOutput.model_validate(
            {"household_size": True, "evidence": "1 person"}
        )
    with pytest.raises(ValidationError):
        HouseholdSizeFieldOutput.model_validate(
            {"household_size": "4", "evidence": "4 people"}
        )


def test_extraction_data_always_requires_confirmation_and_consistent_missing_fields():
    data = ExtractionData.model_validate(make_extraction_data())

    assert data.requires_confirmation is True
    assert data.missing_fields == []

    with pytest.raises(ValidationError):
        ExtractionData.model_validate(make_extraction_data(requires_confirmation=False))

    with pytest.raises(ValidationError):
        ExtractionData.model_validate(
            make_extraction_data(
                district=None,
                field_evidence={
                    "household_size": "4 people",
                    "preferred_language": "Tamil",
                    "winter_support_needs": "blankets",
                },
                missing_fields=[],
            )
        )

    with pytest.raises(ValidationError):
        ExtractionData.model_validate(
            make_extraction_data(
                field_evidence={
                    "district": "Madurai",
                    "household_size": "4 people",
                    "preferred_language": "Tamil",
                    "winter_support_needs": "blankets",
                    "eligible": "yes",
                }
            )
        )
