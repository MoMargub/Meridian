from httpx import AsyncClient


async def test_login_is_rate_limited_after_too_many_attempts(
    client: AsyncClient, register_payload: dict
) -> None:
    await client.post("/v1/auth/register", json=register_payload)
    credentials = {"email": register_payload["email"], "password": "WrongPassword1"}

    # the configured limit is 5/minute; the first 5 attempts count normally against it
    for _ in range(5):
        response = await client.post("/v1/auth/login", json=credentials)
        assert response.status_code == 401

    limited = await client.post("/v1/auth/login", json=credentials)

    assert limited.status_code == 429


async def test_rate_limit_is_scoped_per_route_not_global(
    client: AsyncClient, register_payload: dict
) -> None:
    credentials = {"email": register_payload["email"], "password": "WrongPassword1"}
    for _ in range(5):
        await client.post("/v1/auth/login", json=credentials)
    await client.post("/v1/auth/login", json=credentials)  # trips the login limit

    # a different route for the same client should be unaffected
    me = await client.get("/v1/users/me")

    assert me.status_code == 401  # unauthenticated, not 429 — proves it wasn't rate-limited
