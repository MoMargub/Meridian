"""Domain-level exceptions and their mapping to HTTP responses.

Services raise these instead of HTTPException so they stay framework-agnostic
and testable in isolation. `register_exception_handlers` maps each one to an
HTTP response at the edge of the application, in the same shape every error
response uses: `{"message": "<human readable>", "errors": {...}}` (errors
omitted when there's nothing field-specific to report), so the frontend's
generic error handling (`err.message`) always has something sensible to show
a user, regardless of which layer raised it.
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("app.errors")


class AppError(Exception):
    """Base class for all domain errors. `message` is safe to show a user."""

    status_code: int = 500
    message: str = "Something went wrong. Please try again."

    def __init__(self, message: str | None = None) -> None:
        if message:
            self.message = message
        super().__init__(self.message)


class EmailAlreadyRegisteredError(AppError):
    status_code = 409
    message = "An account with this email already exists."


class InvalidCredentialsError(AppError):
    status_code = 401
    message = "Invalid email or password."


class InvalidAccessTokenError(AppError):
    status_code = 401
    message = "Your session has expired. Please sign in again."


class InvalidRefreshTokenError(AppError):
    status_code = 401
    message = "Your session has expired. Please sign in again."


class UserNotFoundError(AppError):
    status_code = 401
    message = "Your session has expired. Please sign in again."


def _error_body(message: str, errors: dict[str, str] | None = None) -> dict:
    body: dict = {"message": message}
    if errors:
        body["errors"] = errors
    return body


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=_error_body(exc.message))

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        field_errors: dict[str, str] = {}
        for error in exc.errors():
            # error["loc"] looks like ("body", "email") — drop the "body"/"query" prefix.
            field = ".".join(str(part) for part in error["loc"][1:]) or "request"
            field_errors.setdefault(field, error["msg"])

        summary = next(iter(field_errors.values()), "Please check the details you submitted.")
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content=_error_body(summary, field_errors),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled exception", exc_info=exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_body("Something went wrong. Please try again."),
        )
