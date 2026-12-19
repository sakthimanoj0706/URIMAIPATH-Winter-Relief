"""Request, model-output, and verified-draft schemas for household extraction."""

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictInt,
    StrictStr,
    model_validator,
)

from app.schemas.household import MAX_HOUSEHOLD_SIZE

MAX_DESCRIPTION_LENGTH = 2000

ExtractionField = Literal[
    "district",
    "household_size",
    "preferred_language",
    "winter_support_needs",
]

EXTRACTION_FIELDS: tuple[ExtractionField, ...] = (
    "district",
    "household_size",
    "preferred_language",
    "winter_support_needs",
)

STRING_FIELD_MAX_LENGTHS: dict[str, int] = {
    "district": 100,
    "preferred_language": 50,
    "winter_support_needs": 1000,
}


class ExtractionRequest(BaseModel):
    """Volunteer-written Tamil, Tanglish, or English household description."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    description: StrictStr = Field(
        min_length=1,
        max_length=MAX_DESCRIPTION_LENGTH,
        description="Free-text household note to turn into an editable draft",
    )


class RawFieldExtraction(BaseModel):
    """Unverified value/evidence pair returned by an extraction agent."""

    model_config = ConfigDict(extra="forbid")

    value: StrictStr | StrictInt | None = None
    evidence: StrictStr | None = None


class RawExtractionDraft(BaseModel):
    """Raw draft shape; the service verifies every value against the description."""

    model_config = ConfigDict(extra="forbid")

    district: RawFieldExtraction | None = None
    household_size: RawFieldExtraction | None = None
    preferred_language: RawFieldExtraction | None = None
    winter_support_needs: RawFieldExtraction | None = None


class DistrictFieldOutput(BaseModel):
    """Structured output model for the district field."""

    model_config = ConfigDict(extra="forbid")

    district: StrictStr | None = Field(
        default=None,
        description="District, city, or place household lives in exactly as written, or null",
    )
    evidence: StrictStr | None = Field(
        default=None,
        description="Exact verbatim excerpt from the note naming the district, or null",
    )


class HouseholdSizeFieldOutput(BaseModel):
    """Structured output model for the household size field."""

    model_config = ConfigDict(extra="forbid")

    household_size: StrictInt | None = Field(
        default=None,
        description="Exact number of household members when clearly stated, or null",
    )
    evidence: StrictStr | None = Field(
        default=None,
        description="Exact verbatim excerpt from the note containing the number, or null",
    )


class PreferredLanguageFieldOutput(BaseModel):
    """Structured output model for the preferred language field."""

    model_config = ConfigDict(extra="forbid")

    preferred_language: StrictStr | None = Field(
        default=None,
        description="Explicitly preferred communication language exactly as written, or null",
    )
    evidence: StrictStr | None = Field(
        default=None,
        description="Exact verbatim excerpt from the note stating the language preference, or null",
    )


class WinterSupportNeedsFieldOutput(BaseModel):
    """Structured output model for the winter support needs field."""

    model_config = ConfigDict(extra="forbid")

    winter_support_needs: StrictStr | None = Field(
        default=None,
        description="Explicitly requested winter support needs exactly as written, or null",
    )
    evidence: StrictStr | None = Field(
        default=None,
        description="Exact verbatim excerpt from the note stating the needs, or null",
    )


DistrictValue = Annotated[StrictStr, Field(min_length=1, max_length=100)]
LanguageValue = Annotated[StrictStr, Field(min_length=1, max_length=50)]
NeedsValue = Annotated[StrictStr, Field(min_length=1, max_length=1000)]
SizeValue = Annotated[StrictInt, Field(ge=1, le=MAX_HOUSEHOLD_SIZE)]
EvidenceValue = Annotated[StrictStr, Field(min_length=1)]


class ExtractionData(BaseModel):
    """Server-verified extraction draft. Never persisted automatically."""

    model_config = ConfigDict(extra="forbid")

    district: DistrictValue | None
    household_size: SizeValue | None
    preferred_language: LanguageValue | None
    winter_support_needs: NeedsValue | None
    field_evidence: dict[ExtractionField, EvidenceValue] = Field(default_factory=dict)
    missing_fields: list[ExtractionField] = Field(default_factory=list)
    requires_confirmation: Literal[True] = True

    @model_validator(mode="after")
    def validate_consistency(self) -> "ExtractionData":
        present = [
            field for field in EXTRACTION_FIELDS if getattr(self, field) is not None
        ]
        missing = [
            field for field in EXTRACTION_FIELDS if getattr(self, field) is None
        ]
        if self.missing_fields != missing:
            raise ValueError("missing_fields must list every and only missing field")
        if set(self.field_evidence) != set(present):
            raise ValueError("field_evidence must contain exactly the extracted fields")
        return self


class ExtractionEnvelope(BaseModel):
    data: ExtractionData
