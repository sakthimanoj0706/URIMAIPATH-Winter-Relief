"""Server-side verification of extraction output against the original note."""

import asyncio
import re

from pydantic import ValidationError

from app.core.errors import (
    ExtractionFailedError,
    ExtractionTimeoutError,
)
from app.schemas.extraction import (
    STRING_FIELD_MAX_LENGTHS,
    ExtractionData,
    RawExtractionDraft,
)
from app.schemas.household import MAX_HOUSEHOLD_SIZE
from app.services.extraction_agent import ExtractionAgent


def _verify_string_field(
    description: str,
    value: object,
    evidence: object,
    *,
    max_length: int,
) -> tuple[str | None, str | None]:
    if type(value) is not str or type(evidence) is not str:
        return None, None

    cleaned_value = value.strip()
    excerpt = evidence.strip()
    if not cleaned_value or not excerpt:
        return None, None
    if len(cleaned_value) > max_length:
        return None, None
    if excerpt not in description:
        return None, None
    if cleaned_value not in excerpt:
        return None, None
    return cleaned_value, excerpt


def _verify_size_field(
    description: str,
    value: object,
    evidence: object,
) -> tuple[int | None, str | None]:
    if type(value) is not int:
        return None, None
    if value < 1 or value > MAX_HOUSEHOLD_SIZE:
        return None, None
    if type(evidence) is not str:
        return None, None

    excerpt = evidence.strip()
    if not excerpt or excerpt not in description:
        return None, None
    if re.search(rf"(?<!\d){value}(?!\d)", excerpt) is None:
        return None, None
    return value, excerpt


def build_verified_extraction(
    description: str,
    draft: RawExtractionDraft,
) -> ExtractionData:
    """Keep only values backed by exact evidence from the original description.

    Evidence is trimmed of surrounding whitespace only; no case folding,
    Unicode normalization, paraphrase matching, or model-claimed missing-field
    list is trusted. Every rejected or absent value is cleared and reflected
    deterministically in ``missing_fields``.
    """

    values: dict[str, str | int | None] = {}
    evidences: dict[str, str] = {}

    for field in (
        "district",
        "household_size",
        "preferred_language",
        "winter_support_needs",
    ):
        raw_field = getattr(draft, field)
        value = raw_field.value if raw_field is not None else None
        evidence = raw_field.evidence if raw_field is not None else None

        if field == "household_size":
            verified_value, excerpt = _verify_size_field(description, value, evidence)
        else:
            verified_value, excerpt = _verify_string_field(
                description,
                value,
                evidence,
                max_length=STRING_FIELD_MAX_LENGTHS[field],
            )

        values[field] = verified_value
        if excerpt is not None:
            evidences[field] = excerpt

    missing_fields = [
        field for field in values if values[field] is None
    ]

    return ExtractionData(
        district=values["district"],
        household_size=values["household_size"],
        preferred_language=values["preferred_language"],
        winter_support_needs=values["winter_support_needs"],
        field_evidence=evidences,
        missing_fields=missing_fields,
        requires_confirmation=True,
    )


class ExtractionService:
    """Runs the extraction agent with a timeout and verifies output; never touches DB."""

    def __init__(self, agent: ExtractionAgent, *, timeout_seconds: float) -> None:
        self._agent = agent
        self._timeout_seconds = timeout_seconds

    async def extract_household_draft(self, description: str) -> ExtractionData:
        try:
            raw = await asyncio.wait_for(
                self._agent.extract_raw(description),
                timeout=self._timeout_seconds,
            )
        except (asyncio.TimeoutError, TimeoutError):
            raise ExtractionTimeoutError(
                internal_detail="Extraction agent exceeded the request timeout."
            ) from None

        try:
            draft = RawExtractionDraft.model_validate(raw)
        except ValidationError:
            raise ExtractionFailedError(
                internal_detail="Extraction agent returned an invalid draft structure."
            ) from None

        return build_verified_extraction(description, draft)
