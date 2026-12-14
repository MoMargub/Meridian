import secrets
from dataclasses import dataclass
from uuid import UUID

import jwt
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.exceptions import (
    EmailAlreadyRegisteredError,
    InvalidAccessTokenError,
    InvalidCredentialsError,
    InvalidRefreshTokenError,
    InvalidResetTokenError,
    InvalidVerificationTokenError,
    SamePasswordError,
    UserNotFoundError,
)
from app.mailer import send_password_reset_email, send_verification_email
from app.models import EmailVerificationToken, PasswordResetToken, User
from app.repositories import RefreshTokenRepository, SingleUseTokenRepository, UserRepository
from app.schemas import UserCreate, UserLogin
from app.security import (
    create_access_token,
    decode_access_token,
    hash_opaque_token,
    hash_password,
    issue_opaque_token,
    issue_refresh_token,
    verify_password,
)

_settings = get_settings()
# hashed once at import time; used when the email doesn't exist so a login attempt
# against an unregistered address takes the same time as a wrong password, not less
_DUMMY_PASSWORD_HASH = hash_password(secrets.token_urlsafe(32))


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
        self._password_reset_tokens = SingleUseTokenRepository(session, PasswordResetToken)
        self._verification_tokens = SingleUseTokenRepository(session, EmailVerificationToken)

    async def register(self, data: UserCreate) -> User:
        existing = await self._users.get_by_email(data.email)
        if existing is not None:
            raise EmailAlreadyRegisteredError()

        user = await self._users.create(
            name=data.name,
            email=data.email,
            password_hash=hash_password(data.password),
        )
        verification = issue_opaque_token(_settings.email_verification_token_expire_seconds)
        await self._verification_tokens.create(
            user_id=user.id, token_hash=verification.hash, expires_at=verification.expires_at
        )
        await self._session.commit()
        send_verification_email(user.email, verification.raw)
        return user

    async def authenticate(self, data: UserLogin) -> User:
        user = await self._users.get_by_email(data.email)
        password_hash = user.password_hash if user is not None else _DUMMY_PASSWORD_HASH
        password_ok = verify_password(data.password, password_hash)
        if user is None or not password_ok:
            raise InvalidCredentialsError()
        return user

    async def issue_session(self, user: User) -> IssuedSession:
        access = create_access_token(user.id)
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
        # rotates the token: old one revoked, new one issued, so a reused cookie stops working
        token_hash = hash_opaque_token(raw_refresh_token)
        existing = await self._refresh_tokens.get_valid_by_hash(token_hash)
        if existing is None:
            raise InvalidRefreshTokenError()

        user = await self._users.get_by_id(existing.user_id)
        if user is None:
            raise InvalidRefreshTokenError()

        await self._refresh_tokens.revoke(existing)
        return await self.issue_session(user)

    async def revoke_session(self, raw_refresh_token: str) -> None:
        # idempotent — logging out twice or with a stale cookie is just a no-op
        await self._refresh_tokens.revoke_by_hash(hash_opaque_token(raw_refresh_token))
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

    async def request_password_reset(self, email: str) -> None:
        # always succeeds either way — a differing response would leak which emails are registered
        user = await self._users.get_by_email(email)
        if user is None:
            return

        reset = issue_opaque_token(_settings.password_reset_token_expire_seconds)
        await self._password_reset_tokens.create(
            user_id=user.id, token_hash=reset.hash, expires_at=reset.expires_at
        )
        await self._session.commit()
        send_password_reset_email(user.email, reset.raw)

    async def reset_password(self, raw_token: str, new_password: str) -> None:
        token = await self._password_reset_tokens.get_valid_by_hash(hash_opaque_token(raw_token))
        if token is None:
            raise InvalidResetTokenError()

        user = await self._users.get_by_id(token.user_id)
        if user is None:
            raise InvalidResetTokenError()

        if verify_password(new_password, user.password_hash):
            raise SamePasswordError()

        await self._users.set_password_hash(user, hash_password(new_password))
        await self._password_reset_tokens.mark_used(token)
        # a password reset should end every session a stolen cookie was riding on
        await self._refresh_tokens.revoke_all_for_user(user.id)
        await self._session.commit()

    async def verify_email(self, raw_token: str) -> None:
        token = await self._verification_tokens.get_valid_by_hash(hash_opaque_token(raw_token))
        if token is None:
            raise InvalidVerificationTokenError()

        user = await self._users.get_by_id(token.user_id)
        if user is None:
            raise InvalidVerificationTokenError()

        await self._users.mark_email_verified(user)
        await self._verification_tokens.mark_used(token)
        await self._session.commit()

    async def list_users(self) -> list[User]:
        return await self._users.list_all()
