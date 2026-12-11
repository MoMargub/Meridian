import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EmailVerificationToken, PasswordResetToken, RefreshToken, User


class UserRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_email(self, email: str) -> User | None:
        result = await self._session.execute(select(User).where(User.email == email))
        return result.scalar_one_or_none()

    async def get_by_id(self, user_id: uuid.UUID) -> User | None:
        result = await self._session.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    async def create(self, *, name: str, email: str, password_hash: str) -> User:
        user = User(name=name, email=email, password_hash=password_hash)
        self._session.add(user)
        await self._session.flush()
        await self._session.refresh(user)
        return user

    async def list_all(self) -> list[User]:
        result = await self._session.execute(select(User).order_by(User.created_at))
        return list(result.scalars().all())

    async def set_password_hash(self, user: User, password_hash: str) -> None:
        user.password_hash = password_hash
        await self._session.flush()

    async def mark_email_verified(self, user: User) -> None:
        user.email_verified = True
        await self._session.flush()


def _as_aware_utc(value: datetime) -> datetime:
    # SQLite drops tzinfo on round-trip, so treat a naive value as UTC
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


class RefreshTokenRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(
        self, *, user_id: uuid.UUID, token_hash: str, expires_at: datetime
    ) -> RefreshToken:
        token = RefreshToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
        self._session.add(token)
        await self._session.flush()
        await self._session.refresh(token)
        return token

    async def get_valid_by_hash(self, token_hash: str) -> RefreshToken | None:
        # None covers both "doesn't exist" and "no longer valid" — callers treat them the same
        result = await self._session.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        token = result.scalar_one_or_none()
        if token is None or token.revoked:
            return None
        if _as_aware_utc(token.expires_at) < datetime.now(UTC):
            return None
        return token

    async def revoke(self, token: RefreshToken) -> None:
        token.revoked = True
        token.revoked_at = datetime.now(UTC)
        await self._session.flush()

    async def revoke_by_hash(self, token_hash: str) -> None:
        result = await self._session.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        token = result.scalar_one_or_none()
        if token is not None and not token.revoked:
            await self.revoke(token)

    async def revoke_all_for_user(self, user_id: uuid.UUID) -> None:
        # called after a password reset, so a stolen session dies with the old password
        result = await self._session.execute(
            select(RefreshToken).where(
                RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False)
            )
        )
        for token in result.scalars().all():
            token.revoked = True
            token.revoked_at = datetime.now(UTC)
        await self._session.flush()


class PasswordResetTokenRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(
        self, *, user_id: uuid.UUID, token_hash: str, expires_at: datetime
    ) -> PasswordResetToken:
        token = PasswordResetToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
        self._session.add(token)
        await self._session.flush()
        await self._session.refresh(token)
        return token

    async def get_valid_by_hash(self, token_hash: str) -> PasswordResetToken | None:
        result = await self._session.execute(
            select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
        )
        token = result.scalar_one_or_none()
        if token is None or token.used:
            return None
        if _as_aware_utc(token.expires_at) < datetime.now(UTC):
            return None
        return token

    async def mark_used(self, token: PasswordResetToken) -> None:
        token.used = True
        token.used_at = datetime.now(UTC)
        await self._session.flush()


class EmailVerificationTokenRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def create(
        self, *, user_id: uuid.UUID, token_hash: str, expires_at: datetime
    ) -> EmailVerificationToken:
        token = EmailVerificationToken(
            user_id=user_id, token_hash=token_hash, expires_at=expires_at
        )
        self._session.add(token)
        await self._session.flush()
        await self._session.refresh(token)
        return token

    async def get_valid_by_hash(self, token_hash: str) -> EmailVerificationToken | None:
        result = await self._session.execute(
            select(EmailVerificationToken).where(EmailVerificationToken.token_hash == token_hash)
        )
        token = result.scalar_one_or_none()
        if token is None or token.used:
            return None
        if _as_aware_utc(token.expires_at) < datetime.now(UTC):
            return None
        return token

    async def mark_used(self, token: EmailVerificationToken) -> None:
        token.used = True
        token.used_at = datetime.now(UTC)
        await self._session.flush()
