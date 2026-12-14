from httpx import AsyncClient


async def _login(client: AsyncClient, register_payload: dict) -> None:
    await client.post("/v1/auth/register", json=register_payload)
    await client.post(
        "/v1/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )


async def test_refresh_rotates_the_refresh_token_and_old_one_stops_working(
    client: AsyncClient, register_payload: dict
) -> None:
    await _login(client, register_payload)
    old_refresh_token = client.cookies["refresh_token"]

    first_refresh = await client.post("/v1/auth/refresh")
    assert first_refresh.status_code == 200
    assert client.cookies["refresh_token"] != old_refresh_token

    # replay the token the server already rotated away from
    client.cookies.set("refresh_token", old_refresh_token)
    replayed = await client.post("/v1/auth/refresh")

    assert replayed.status_code == 401


async def test_logout_invalidates_the_refresh_token(
    client: AsyncClient, register_payload: dict
) -> None:
    await _login(client, register_payload)
    refresh_token_before_logout = client.cookies["refresh_token"]

    logout = await client.post("/v1/auth/logout")
    assert logout.status_code == 200
    assert logout.cookies.get("access_token_expires_at") in (None, "")

    # set the pre-logout value back by hand to prove the server revoked it, not just the cookie jar
    client.cookies.set("refresh_token", refresh_token_before_logout)
    refresh_attempt = await client.post("/v1/auth/refresh")

    assert refresh_attempt.status_code == 401


async def test_refresh_without_any_cookie_returns_401(client: AsyncClient) -> None:
    response = await client.post("/v1/auth/refresh")

    assert response.status_code == 401
