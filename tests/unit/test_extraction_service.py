import asyncio
import logging

import pytest

from app.core.errors import (
    ExtractionFailedError,
    ExtractionTimeoutError,
    ExtractionUnavailableError,
)
from app.schemas.extraction import RawExtractionDraft
from app.services.extraction_service import (
    ExtractionService,
    build_verified_extraction,
)

pytestmark = pytest.mark.unit

TAMIL_NOTE = (
    "மதுரையில் வசிக்கும் 4 பேர் கொண்ட குடும்பத்திற்கு கம்பளிகள் தேவை. "
    "தமிழ் மொழியில் தொடர்பு கொள்ளவும்."
)
TANGLISH_NOTE = (
    "Salem la irukku 5 peru family. Blanket and warm clothes venum."
)
COIMBATORE_NOTE = (
    "கோயம்புத்தூரில் வசிக்கும் குடும்பத்திற்கு கம்பளிகள் மற்றும் சூடான ஆடைகள் தேவை. "
    "தமிழ் மொழியில் தொடர்பு கொள்ளவும்."
)


class FakeAgent:
    def __init__(self, raw=None, *, error=None, delay=0.0):
        self.raw = raw
        self.error = error
        self.delay = delay
        self.descriptions = []

    async def extract_raw(self, description: str) -> RawExtractionDraft:
        self.descriptions.append(description)
        if self.delay:
            await asyncio.sleep(self.delay)
        if self.error is not None:
            raise self.error
        return self.raw


def run_extract(description: str, raw, *, timeout_seconds: float = 1.0):
    service = ExtractionService(FakeAgent(raw), timeout_seconds=timeout_seconds)
    return asyncio.run(service.extract_household_draft(description))


def test_service_extracts_tamil_fields_with_verbatim_evidence():
    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": "மதுரை", "evidence": "மதுரையில்"},
            "household_size": {"value": 4, "evidence": "4 பேர்"},
            "preferred_language": {"value": "தமிழ்", "evidence": "தமிழ் மொழியில்"},
            "winter_support_needs": {
                "value": "கம்பளிகள்",
                "evidence": "கம்பளிகள் தேவை",
            },
        }
    )

    result = run_extract(TAMIL_NOTE, raw)

    assert result.district == "மதுரை"
    assert result.household_size == 4
    assert result.preferred_language == "தமிழ்"
    assert result.winter_support_needs == "கம்பளிகள்"
    assert result.field_evidence == {
        "district": "மதுரையில்",
        "household_size": "4 பேர்",
        "preferred_language": "தமிழ் மொழியில்",
        "winter_support_needs": "கம்பளிகள் தேவை",
    }
    assert result.missing_fields == []
    assert result.requires_confirmation is True


def test_coimbatore_raw_district_is_cleared_when_value_not_verbatim_in_locative_evidence():
    """Exact verification rejects the base name inside its Tamil locative form.

    "கோயம்புத்தூர்" is not a character-for-character substring of
    "கோயம்புத்தூரில்" (the ending changes before the locative suffix), so the
    unchanged verifier clears district. This pins the verifier's exact-evidence
    rule for the Coimbatore note while the other fields still verify.
    """
    assert "கோயம்புத்தூர்" not in "கோயம்புத்தூரில்"

    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": "கோயம்புத்தூர்", "evidence": "கோயம்புத்தூரில்"},
            "household_size": {"value": None, "evidence": None},
            "preferred_language": {
                "value": "தமிழ்",
                "evidence": "தமிழ் மொழியில்",
            },
            "winter_support_needs": {
                "value": "கம்பளிகள் மற்றும் சூடான ஆடைகள்",
                "evidence": "கம்பளிகள் மற்றும் சூடான ஆடைகள் தேவை",
            },
        }
    )

    result = run_extract(COIMBATORE_NOTE, raw)

    assert result.district is None
    assert result.household_size is None
    assert result.preferred_language == "தமிழ்"
    assert result.winter_support_needs == "கம்பளிகள் மற்றும் சூடான ஆடைகள்"
    assert result.field_evidence == {
        "preferred_language": "தமிழ் மொழியில்",
        "winter_support_needs": "கம்பளிகள் மற்றும் சூடான ஆடைகள் தேவை",
    }
    assert result.missing_fields == ["district", "household_size"]


def test_service_extracts_tanglish_fields_and_derives_missing_language():
    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": "Salem", "evidence": "Salem la irukku"},
            "household_size": {"value": 5, "evidence": "5 peru"},
            "preferred_language": {"value": None, "evidence": None},
            "winter_support_needs": {
                "value": "Blanket and warm clothes",
                "evidence": "Blanket and warm clothes venum",
            },
        }
    )

    result = run_extract(TANGLISH_NOTE, raw)

    assert result.district == "Salem"
    assert result.household_size == 5
    assert result.preferred_language is None
    assert result.winter_support_needs == "Blanket and warm clothes"
    assert result.field_evidence == {
        "district": "Salem la irukku",
        "household_size": "5 peru",
        "winter_support_needs": "Blanket and warm clothes venum",
    }
    assert result.missing_fields == ["preferred_language"]
    assert result.requires_confirmation is True


def test_service_returns_every_field_missing_when_model_returns_only_nulls():
    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": None, "evidence": None},
            "household_size": {"value": None, "evidence": None},
            "preferred_language": {"value": None, "evidence": None},
            "winter_support_needs": {"value": None, "evidence": None},
        }
    )

    result = run_extract("The weather is nice today and I like tea.", raw)

    assert result.district is None
    assert result.household_size is None
    assert result.preferred_language is None
    assert result.winter_support_needs is None
    assert result.field_evidence == {}
    assert result.missing_fields == [
        "district",
        "household_size",
        "preferred_language",
        "winter_support_needs",
    ]
    assert result.requires_confirmation is True


def test_evidence_must_be_exact_substring_of_original_description():
    description = "Madurai family of 4 needs blankets."
    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": "Madurai", "evidence": "Madurai city"},
            "household_size": {"value": 4, "evidence": "family of 4"},
            "winter_support_needs": {"value": "blankets", "evidence": "needs blankets."},
        }
    )

    result = build_verified_extraction(description, raw)

    assert result.district is None
    assert result.household_size == 4
    assert result.winter_support_needs == "blankets"
    assert "district" not in result.field_evidence
    assert result.missing_fields == ["district", "preferred_language"]


def test_evidence_tolerates_surrounding_whitespace_but_not_case_or_paraphrase():
    description = "Madurai family of 4 needs blankets."
    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": "Madurai", "evidence": "  Madurai  "},
            "household_size": {"value": 4, "evidence": "FAMILY OF 4"},
            "winter_support_needs": {"value": "blankets", "evidence": "needs  blankets."},
        }
    )

    result = build_verified_extraction(description, raw)

    assert result.district == "Madurai"
    assert result.field_evidence["district"] == "Madurai"
    assert result.household_size is None
    assert result.winter_support_needs is None
    assert result.missing_fields == [
        "household_size",
        "preferred_language",
        "winter_support_needs",
    ]


def test_value_must_be_supported_by_evidence():
    description = "Madurai family needs blankets and food."
    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": "Madurai", "evidence": "Madurai family"},
            "winter_support_needs": {
                "value": "blankets and food and medicine",
                "evidence": "needs blankets and food.",
            },
        }
    )

    result = build_verified_extraction(description, raw)

    assert result.district == "Madurai"
    assert result.winter_support_needs is None
    assert result.missing_fields == [
        "household_size",
        "preferred_language",
        "winter_support_needs",
    ]


@pytest.mark.parametrize(
    ("description", "size", "evidence", "expected_size", "is_missing"),
    [
        ("Family of 4 needs blankets.", 4, "Family of 4", 4, False),
        ("There are 14 people.", 4, "14 people", None, True),
        ("There are 45 people.", 4, "45 people", None, True),
        ("Family has 4 people.", 4, "4 people", 4, False),
        ("Family has 4.", 4, "4.", 4, False),
        ("Family has 4 or 5 people.", 4, "4 or 5", 4, False),
        ("Family size 0.", 0, "size 0", None, True),
        ("Family size 51.", 51, "size 51", None, True),
        ("Family size 50.", 50, "size 50", 50, False),
    ],
)
def test_household_size_requires_token_boundary_and_valid_range(
    description, size, evidence, expected_size, is_missing
):
    raw = RawExtractionDraft.model_validate(
        {"household_size": {"value": size, "evidence": evidence}}
    )

    result = build_verified_extraction(description, raw)

    assert result.household_size == expected_size
    assert ("household_size" in result.missing_fields) is is_missing


@pytest.mark.parametrize(
    ("field", "value", "evidence"),
    [
        ("district", "   ", "Madurai"),
        ("district", "x" * 101, "x" * 101),
        ("preferred_language", "   ", "Tamil"),
        ("preferred_language", "x" * 51, "x" * 51),
        ("winter_support_needs", "   ", "blankets"),
        ("winter_support_needs", "x" * 1001, "x" * 1001),
        ("district", "Madurai", "   "),
    ],
)
def test_blank_overlong_values_and_blank_evidence_are_cleared(field, value, evidence):
    description = f"Madurai Tamil blankets {value} {evidence}"
    raw = RawExtractionDraft.model_validate(
        {field: {"value": value, "evidence": evidence}}
    )

    result = build_verified_extraction(description, raw)

    assert getattr(result, field) is None
    assert field not in result.field_evidence
    assert field in result.missing_fields


def test_evidence_supports_value_with_raw_evidence_trimming_only():
    raw = RawExtractionDraft.model_validate(
        {
            "district": {"value": "  Madurai  ", "evidence": "  Madurai  "},
        }
    )

    result = build_verified_extraction("Madurai family needs blankets.", raw)

    assert result.district == "Madurai"
    assert result.field_evidence == {"district": "Madurai"}


def test_service_rejects_malformed_agent_payload_with_extra_decision_field():
    service = ExtractionService(
        FakeAgent({"district": {"value": "Madurai", "evidence": "Madurai"}, "eligible": True}),
        timeout_seconds=1.0,
    )

    with pytest.raises(ExtractionFailedError) as exc_info:
        asyncio.run(service.extract_household_draft("Madurai family needs blankets."))

    assert exc_info.value.code == "extraction_failed"
    assert "Madurai" not in str(exc_info.value)


def test_service_maps_agent_timeout_to_timeout_error_without_leaking_description(caplog):
    description = "PRIVATE-DESCRIPTION-TIMEOUT Madurai family of 4 needs blankets."
    service = ExtractionService(FakeAgent(delay=1.0), timeout_seconds=0.01)

    with caplog.at_level(logging.DEBUG):
        with pytest.raises(ExtractionTimeoutError) as exc_info:
            asyncio.run(service.extract_household_draft(description))

    assert exc_info.value.code == "extraction_timeout"
    assert "PRIVATE-DESCRIPTION-TIMEOUT" not in str(exc_info.value)
    assert "PRIVATE-DESCRIPTION-TIMEOUT" not in caplog.text


@pytest.mark.parametrize(
    ("agent_error", "expected_error"),
    [
        (ExtractionUnavailableError("model unreachable"), ExtractionUnavailableError),
        (ExtractionTimeoutError("model timeout"), ExtractionTimeoutError),
        (ExtractionFailedError("bad json"), ExtractionFailedError),
    ],
)
def test_service_propagates_mapped_agent_errors(agent_error, expected_error):
    service = ExtractionService(FakeAgent(error=agent_error), timeout_seconds=1.0)

    with pytest.raises(expected_error):
        asyncio.run(service.extract_household_draft("Madurai family of 4 needs blankets."))
