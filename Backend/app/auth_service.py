from dataclasses import dataclass
from uuid import UUID

import jwt
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import (
    EmailAlreadyRegisteredError,
    InvalidAccessTokenError,
    InvalidCredentialsError,
    InvalidRefreshTokenError,
    UserNotFoundError,
)
from app.models import User
from app.repositories import RefreshTokenRepository, UserRepository
from app.schemas import UserCreate, UserLogin
from app.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    hash_refresh_token,
    issue_refresh_token,
    verify_password,
)


@dataclass(frozen=True)
class IssuedSession:
    access_token: str
    access_max_age: int
    refresh_token: str
    refresh_max_age: int


class AuthService:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._users = UserRepository(session)
        self._refresh_tokens = RefreshTokenRepository(session)

    async def register(self, data: UserCreate) -> User:
        existing = await self._users.get_by_email(data.email)
        if existing is not None:
            raise EmailAlreadyRegisteredError()

        user = await self._users.create(
            name=data.name,
            email=data.email,
            password_hash=hash_password(data.password),
        )
        await self._session.commit()
        return user

    async def authenticate(self, data: UserLogin) -> User:
        user = await self._users.get_by_email(data.email)
        if user is None or not verify_password(data.password, user.password_hash):
            raise InvalidCredentialsError()
        return user

    async def issue_session(self, user: User) -> IssuedSession:
        access = create_access_token(user.id, user.role.value)
        refresh = issue_refresh_token()
        await self._refresh_tokens.create(
            user_id=user.id, token_hash=refresh.hash, expires_at=refresh.expires_at
        )
        await self._session.commit()
        return IssuedSession(
            access_token=access.token,
            access_max_age=access.expires_in_seconds,
            refresh_token=refresh.raw,
            refresh_max_age=refresh.expires_in_seconds,
        )

    async def refresh_session(self, raw_refresh_token: str) -> IssuedSession:
        """Rotates the refresh token: the old one is revoked and a new one
        issued, so a stolen-but-already-used cookie stops working."""
        token_hash = hash_refresh_token(raw_refresh_token)
        existing = await self._refresh_tokens.get_valid_by_hash(token_hash)
        if existing is None:
            raise InvalidRefreshTokenError()

        user = await self._users.get_by_id(existing.user_id)
        if user is None:
            raise InvalidRefreshTokenError()

        await self._refresh_tokens.revoke(existing)
        return await self.issue_session(user)

    async def revoke_session(self, raw_refresh_token: str) -> None:
        """Idempotent: logging out twice, or with a stale cookie, is a no-op
        rather than an error — there's nothing meaningful to report back."""
        await self._refresh_tokens.revoke_by_hash(hash_refresh_token(raw_refresh_token))
        await self._session.commit()

    async def get_current_user(self, access_token: str) -> User:
        try:
            payload = decode_access_token(access_token)
            user_id = UUID(payload["sub"])
        except (jwt.PyJWTError, KeyError, ValueError) as exc:
            raise InvalidAccessTokenError() from exc

        user = await self._users.get_by_id(user_id)
        if user is None:
            raise UserNotFoundError()
        return user
