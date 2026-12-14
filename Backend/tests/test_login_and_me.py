import time

from httpx import AsyncClient

from app.config import get_settings


async def test_login_sets_cookies_and_me_returns_the_user(
    client: AsyncClient, register_payload: dict
) -> None:
    await client.post("/v1/auth/register", json=register_payload)

    login = await client.post(
        "/v1/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )

    assert login.status_code == 200
    assert "access_token" in login.cookies
    assert "refresh_token" in login.cookies

    # readable (non-httpOnly) so the dashboard can show a countdown without
    # ever touching the access_token value itself
    expires_at = int(login.cookies["access_token_expires_at"])
    max_expected = int(time.time()) + get_settings().access_token_expire_seconds
    assert int(time.time()) < expires_at <= max_expected

    me = await client.get("/v1/users/me")
    assert me.status_code == 200
    assert me.json()["email"] == register_payload["email"]


async def test_login_with_wrong_password_returns_401(
    client: AsyncClient, register_payload: dict
) -> None:
    await client.post("/v1/auth/register", json=register_payload)

    response = await client.post(
        "/v1/auth/login",
        json={"email": register_payload["email"], "password": "WrongPassword1"},
    )

    assert response.status_code == 401
    assert response.json()["message"] == "Invalid email or password."
    assert "access_token" not in response.cookies


async def test_me_without_a_session_returns_401(client: AsyncClient) -> None:
    response = await client.get("/v1/users/me")

    assert response.status_code == 401
