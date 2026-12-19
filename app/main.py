import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.router import api_router
from app.api.routes import health
from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.db.database import Database

logger = logging.getLogger(__name__)


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: list[dict[str, str]] | None = None,
) -> JSONResponse:
    error: dict[str, object] = {"code": code, "message": message}
    if details:
        error["details"] = details
    return JSONResponse(status_code=status_code, content={"error": error})


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        if exc.status_code >= 500:
            logger.error(
                "Application error on %s (%s): %s",
                request.url.path,
                exc.code,
                exc.internal_detail,
            )
        return error_response(exc.status_code, exc.code, exc.message)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        details: list[dict[str, str]] = []
        for error in exc.errors():
            location = [str(part) for part in error.get("loc", ()) if part != "body"]
            details.append(
                {
                    "field": ".".join(location) or "body",
                    "message": str(error.get("msg", "Invalid value")),
                    "type": str(error.get("type", "value_error")),
                }
            )
        return error_response(
            422,
            "validation_error",
            "Request validation failed",
            details,
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        if exc.status_code == 404:
            return error_response(404, "not_found", "Resource not found.")
        message = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return error_response(exc.status_code, "http_error", message)

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s", request.url.path)
        return error_response(500, "internal_error", "An unexpected error occurred.")


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved_settings = settings or get_settings()
    application = FastAPI(
        title=resolved_settings.app_name,
        version=resolved_settings.app_version,
        description=(
            "Backend foundation for confirmed household winter-support intake. "
            "Python owns validation and persistence; eligibility scoring, benefit "
            "amounts, and resource-matching rules are intentionally not implemented."
        ),
    )

    database = Database(resolved_settings.database_path)
    database.initialize()
    application.state.settings = resolved_settings
    application.state.db = database

    register_exception_handlers(application)
    application.include_router(health.router)
    application.include_router(api_router, prefix=resolved_settings.api_v1_prefix)

    @application.get("/", include_in_schema=False, response_class=PlainTextResponse)
    def root() -> str:
        return "Hello, World!"

    return application


app = create_app()
