from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth_service import AuthService
from app.cookies import ACCESS_TOKEN_COOKIE
from app.database import get_db
from app.exceptions import AdminAccessRequiredError, EmailNotVerifiedError, InvalidAccessTokenError
from app.models import User, UserRole

DbSession = Annotated[AsyncSession, Depends(get_db)]


def get_auth_service(session: DbSession) -> AuthService:
    return AuthService(session)


AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]


async def get_current_user(request: Request, auth_service: AuthServiceDep) -> User:
    access_token = request.cookies.get(ACCESS_TOKEN_COOKIE)
    if not access_token:
        raise InvalidAccessTokenError("You're not signed in.")
    return await auth_service.get_current_user(access_token)


CurrentUser = Annotated[User, Depends(get_current_user)]


async def require_verified_admin(current_user: CurrentUser) -> User:
    # two independent gates: role (RBAC) and verification status, each its own 403
    if current_user.role != UserRole.admin:
        raise AdminAccessRequiredError()
    if not current_user.email_verified:
        raise EmailNotVerifiedError()
    return current_user


AdminUser = Annotated[User, Depends(require_verified_admin)]
