from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

MAX_HOUSEHOLD_SIZE = 50

HouseholdSize = Annotated[StrictInt, Field(ge=1, le=MAX_HOUSEHOLD_SIZE)]


class HouseholdBase(BaseModel):
    """Confirmed household intake fields. Extra/unknown fields are rejected."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    district: str = Field(min_length=1, max_length=100, description="District or location")
    household_size: HouseholdSize = Field(description="Number of people in the household")
    preferred_language: str = Field(
        min_length=1, max_length=50, description="Preferred language for communication"
    )
    winter_support_needs: str = Field(
        min_length=1,
        max_length=1000,
        description="Volunteer-described winter-support needs",
    )


class HouseholdCreate(HouseholdBase):
    confirmed: StrictBool = Field(
        description="Explicit volunteer/user confirmation; unconfirmed profiles are rejected"
    )


class HouseholdRecord(HouseholdBase):
    id: str
    confirmed: bool
    created_at: datetime


class HouseholdEnvelope(BaseModel):
    data: HouseholdRecord
