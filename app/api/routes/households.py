from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status

from app.schemas.errors import ErrorResponse
from app.schemas.extraction import (
    ExtractionEnvelope,
    ExtractionRequest,
)
from app.schemas.household import HouseholdCreate, HouseholdEnvelope
from app.services.extraction_agent import (
    ExtractionAgent,
    StrandsOllamaExtractionAgent,
)
from app.services.extraction_service import ExtractionService
from app.services.household_service import HouseholdService

router = APIRouter(prefix="/households", tags=["households"])


def get_household_service(request: Request) -> HouseholdService:
    return HouseholdService(request.app.state.db)


HouseholdServiceDep = Annotated[HouseholdService, Depends(get_household_service)]


def get_extraction_agent(request: Request) -> ExtractionAgent:
    agent = getattr(request.app.state, "extraction_agent", None)
    if agent is None:
        agent = StrandsOllamaExtractionAgent(request.app.state.settings)
        request.app.state.extraction_agent = agent
    return agent


def get_extraction_service(request: Request) -> ExtractionService:
    settings = request.app.state.settings
    return ExtractionService(
        get_extraction_agent(request),
        timeout_seconds=settings.extraction_timeout_seconds,
    )


ExtractionServiceDep = Annotated[
    ExtractionService, Depends(get_extraction_service)
]


@router.post(
    "/extract",
    response_model=ExtractionEnvelope,
    responses={
        422: {"model": ErrorResponse, "description": "Validation error"},
        502: {"model": ErrorResponse, "description": "Extraction output was malformed"},
        503: {"model": ErrorResponse, "description": "Extraction assistant unavailable"},
        504: {"model": ErrorResponse, "description": "Extraction request timed out"},
    },
)
async def extract_household(
    payload: ExtractionRequest,
    service: ExtractionServiceDep,
) -> ExtractionEnvelope:
    """Return an editable draft verified against the note; never persists it."""
    return ExtractionEnvelope(
        data=await service.extract_household_draft(payload.description)
    )


@router.post(
    "",
    response_model=HouseholdEnvelope,
    status_code=status.HTTP_201_CREATED,
    responses={
        422: {"model": ErrorResponse, "description": "Validation or confirmation error"},
        500: {"model": ErrorResponse, "description": "Unexpected server error"},
    },
)
def create_household(
    payload: HouseholdCreate,
    request: Request,
    response: Response,
    service: HouseholdServiceDep,
) -> HouseholdEnvelope:
    record = service.create_household(payload)
    response.headers["Location"] = f"{request.url.path.rstrip('/')}/{record.id}"
    return HouseholdEnvelope(data=record)


@router.get(
    "/{household_id}",
    response_model=HouseholdEnvelope,
    responses={
        404: {"model": ErrorResponse, "description": "Household not found"},
        500: {"model": ErrorResponse, "description": "Unexpected server error"},
    },
)
def get_household(
    household_id: str,
    service: HouseholdServiceDep,
) -> HouseholdEnvelope:
    return HouseholdEnvelope(data=service.get_household(household_id))
