from httpx import AsyncClient


async def _login(client: AsyncClient, register_payload: dict) -> None:
    await client.post("/auth/register", json=register_payload)
    await client.post(
        "/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )


async def test_refresh_rotates_the_refresh_token_and_old_one_stops_working(
    client: AsyncClient, register_payload: dict
) -> None:
    await _login(client, register_payload)
    old_refresh_token = client.cookies["refresh_token"]

    first_refresh = await client.post("/auth/refresh")
    assert first_refresh.status_code == 200
    assert client.cookies["refresh_token"] != old_refresh_token

    # Replay the token the server already rotated away from.
    client.cookies.set("refresh_token", old_refresh_token)
    replayed = await client.post("/auth/refresh")

    assert replayed.status_code == 401


async def test_logout_invalidates_the_refresh_token(
    client: AsyncClient, register_payload: dict
) -> None:
    await _login(client, register_payload)
    refresh_token_before_logout = client.cookies["refresh_token"]

    logout = await client.post("/auth/logout")
    assert logout.status_code == 200

    # The server's Set-Cookie(Max-Age=0) already clears it client-side; set
    # the pre-logout value back by hand to prove the *server* revoked the
    # token, not just that the cookie jar forgot it.
    client.cookies.set("refresh_token", refresh_token_before_logout)
    refresh_attempt = await client.post("/auth/refresh")

    assert refresh_attempt.status_code == 401


async def test_refresh_without_any_cookie_returns_401(client: AsyncClient) -> None:
    response = await client.post("/auth/refresh")

    assert response.status_code == 401
