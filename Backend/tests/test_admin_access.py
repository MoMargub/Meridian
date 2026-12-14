from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.models import User, UserRole


async def _promote_to_admin(
    session_factory: async_sessionmaker[AsyncSession], email: str, *, verified: bool
) -> None:
    async with session_factory() as session:
        user = (await session.execute(select(User).where(User.email == email))).scalar_one()
        user.role = UserRole.admin
        user.email_verified = verified
        await session.commit()


async def test_regular_user_cannot_list_users(
    client: AsyncClient, register_payload: dict
) -> None:
    await client.post("/v1/auth/register", json=register_payload)
    await client.post(
        "/v1/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )

    response = await client.get("/v1/admin/users")

    assert response.status_code == 403


async def test_unverified_admin_is_still_blocked(
    client: AsyncClient, register_payload: dict, session_factory: async_sessionmaker[AsyncSession]
) -> None:
    await client.post("/v1/auth/register", json=register_payload)
    await _promote_to_admin(session_factory, register_payload["email"], verified=False)
    await client.post(
        "/v1/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )

    response = await client.get("/v1/admin/users")

    assert response.status_code == 403


async def test_verified_admin_can_list_all_users(
    client: AsyncClient, register_payload: dict, session_factory: async_sessionmaker[AsyncSession]
) -> None:
    await client.post("/v1/auth/register", json=register_payload)
    await _promote_to_admin(session_factory, register_payload["email"], verified=True)
    await client.post(
        "/v1/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )

    other = {"name": "Other User", "email": "other@example.com", "password": "Sup3rSecret"}
    await client.post("/v1/auth/register", json=other)

    response = await client.get("/v1/admin/users")

    assert response.status_code == 200
    emails = {user["email"] for user in response.json()}
    assert emails == {register_payload["email"], other["email"]}
