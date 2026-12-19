"""Application-level errors with safe public messages."""


class AppError(Exception):
    """Base error that maps to a stable API error envelope."""

    status_code: int = 500
    code: str = "app_error"
    message: str = "An unexpected error occurred."

    def __init__(
        self,
        message: str | None = None,
        *,
        internal_detail: str | None = None,
    ) -> None:
        if message is not None:
            self.message = message
        self.internal_detail = internal_detail if internal_detail is not None else self.message
        super().__init__(self.message)


class UnconfirmedHouseholdError(AppError):
    status_code = 422
    code = "unconfirmed_profile"
    message = "Household profile must be explicitly confirmed before saving."


class HouseholdNotFoundError(AppError):
    status_code = 404
    code = "household_not_found"
    message = "Household not found."


class StorageError(AppError):
    """Persist an internal failure reason without exposing it to clients."""

    status_code = 500
    code = "internal_error"
    message = "An unexpected error occurred."

    def __init__(self, internal_detail: str = "Storage operation failed.") -> None:
        super().__init__(internal_detail=internal_detail)


class ExtractionUnavailableError(AppError):
    """The local extraction model could not be reached or load the requested model."""

    status_code = 503
    code = "extraction_unavailable"
    message = (
        "The extraction assistant is currently unavailable. "
        "Please enter the household details manually."
    )

    def __init__(self, internal_detail: str = "Extraction model is unavailable.") -> None:
        super().__init__(internal_detail=internal_detail)


class ExtractionTimeoutError(AppError):
    """The local extraction request exceeded the configured time budget."""

    status_code = 504
    code = "extraction_timeout"
    message = (
        "The extraction assistant took too long to respond. "
        "Please try again or enter the details manually."
    )

    def __init__(self, internal_detail: str = "Extraction model request timed out.") -> None:
        super().__init__(internal_detail=internal_detail)


class ExtractionFailedError(AppError):
    """The local extraction model returned malformed or invalid structured output."""

    status_code = 502
    code = "extraction_failed"
    message = (
        "The extraction assistant could not produce a valid draft. "
        "Please try again or enter the details manually."
    )

    def __init__(self, internal_detail: str = "Extraction model returned invalid output.") -> None:
        super().__init__(internal_detail=internal_detail)
