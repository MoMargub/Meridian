from fastapi import APIRouter, Request, Response, status

from app.config import get_settings
from app.cookies import REFRESH_TOKEN_COOKIE, clear_session_cookies, set_session_cookies
from app.deps import AdminUser, AuthServiceDep, CurrentUser
from app.exceptions import InvalidRefreshTokenError
from app.rate_limit import limiter
from app.schemas import (
    ForgotPasswordRequest,
    MessageResponse,
    ResetPasswordRequest,
    UserCreate,
    UserLogin,
    UserRead,
    VerifyEmailRequest,
)

_settings = get_settings()

auth_router = APIRouter(prefix="/auth", tags=["auth"])
users_router = APIRouter(prefix="/users", tags=["users"])
admin_router = APIRouter(prefix="/admin", tags=["admin"])


@auth_router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
@limiter.limit(_settings.login_rate_limit)
async def register(request: Request, data: UserCreate, auth_service: AuthServiceDep) -> UserRead:
    user = await auth_service.register(data)
    return UserRead.model_validate(user)


@auth_router.post("/login", response_model=UserRead)
@limiter.limit(_settings.login_rate_limit)
async def login(
    request: Request, data: UserLogin, response: Response, auth_service: AuthServiceDep
) -> UserRead:
    user = await auth_service.authenticate(data)
    session = await auth_service.issue_session(user)
    set_session_cookies(
        response,
        access_token=session.access_token,
        access_max_age=session.access_max_age,
        refresh_token=session.refresh_token,
        refresh_max_age=session.refresh_max_age,
    )
    return UserRead.model_validate(user)


@auth_router.post("/refresh", response_model=MessageResponse)
async def refresh(
    request: Request, response: Response, auth_service: AuthServiceDep
) -> MessageResponse:
    raw_refresh_token = request.cookies.get(REFRESH_TOKEN_COOKIE)
    if not raw_refresh_token:
        raise InvalidRefreshTokenError("No session to refresh.")

    session = await auth_service.refresh_session(raw_refresh_token)
    set_session_cookies(
        response,
        access_token=session.access_token,
        access_max_age=session.access_max_age,
        refresh_token=session.refresh_token,
        refresh_max_age=session.refresh_max_age,
    )
    return MessageResponse(message="Session refreshed.")


@auth_router.post("/logout", response_model=MessageResponse)
async def logout(
    request: Request, response: Response, auth_service: AuthServiceDep
) -> MessageResponse:
    raw_refresh_token = request.cookies.get(REFRESH_TOKEN_COOKIE)
    if raw_refresh_token:
        await auth_service.revoke_session(raw_refresh_token)
    clear_session_cookies(response)
    return MessageResponse(message="Signed out.")


@auth_router.post("/forgot-password", response_model=MessageResponse)
@limiter.limit(_settings.login_rate_limit)
async def forgot_password(
    request: Request, data: ForgotPasswordRequest, auth_service: AuthServiceDep
) -> MessageResponse:
    await auth_service.request_password_reset(data.email)
    # same response whether the email exists or not, so this can't be used to enumerate accounts
    return MessageResponse(message="If that email is registered, a reset link has been sent.")


@auth_router.post("/reset-password", response_model=MessageResponse)
@limiter.limit(_settings.login_rate_limit)
async def reset_password(
    request: Request, data: ResetPasswordRequest, auth_service: AuthServiceDep
) -> MessageResponse:
    await auth_service.reset_password(data.token, data.password)
    return MessageResponse(message="Password updated. Please sign in again.")


@auth_router.post("/verify-email", response_model=MessageResponse)
@limiter.limit(_settings.login_rate_limit)
async def verify_email(
    request: Request, data: VerifyEmailRequest, auth_service: AuthServiceDep
) -> MessageResponse:
    await auth_service.verify_email(data.token)
    return MessageResponse(message="Email verified.")


@users_router.get("/me", response_model=UserRead)
async def get_me(current_user: CurrentUser) -> UserRead:
    return UserRead.model_validate(current_user)


@admin_router.get("/users", response_model=list[UserRead])
async def list_users(admin: AdminUser, auth_service: AuthServiceDep) -> list[UserRead]:
    users = await auth_service.list_users()
    return [UserRead.model_validate(user) for user in users]
