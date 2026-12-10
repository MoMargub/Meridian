from fastapi import APIRouter, Request, Response, status

from app.cookies import REFRESH_TOKEN_COOKIE, clear_session_cookies, set_session_cookies
from app.deps import AuthServiceDep, CurrentUser
from app.exceptions import InvalidRefreshTokenError
from app.schemas import MessageResponse, UserCreate, UserLogin, UserRead

auth_router = APIRouter(prefix="/auth", tags=["auth"])
users_router = APIRouter(prefix="/users", tags=["users"])


@auth_router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def register(data: UserCreate, auth_service: AuthServiceDep) -> UserRead:
    user = await auth_service.register(data)
    return UserRead.model_validate(user)


@auth_router.post("/login", response_model=UserRead)
async def login(data: UserLogin, response: Response, auth_service: AuthServiceDep) -> UserRead:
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


@users_router.get("/me", response_model=UserRead)
async def get_me(current_user: CurrentUser) -> UserRead:
    return UserRead.model_validate(current_user)
