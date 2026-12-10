from httpx import AsyncClient


async def test_login_sets_cookies_and_me_returns_the_user(
    client: AsyncClient, register_payload: dict
) -> None:
    await client.post("/auth/register", json=register_payload)

    login = await client.post(
        "/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )

    assert login.status_code == 200
    assert "access_token" in login.cookies
    assert "refresh_token" in login.cookies

    me = await client.get("/users/me")
    assert me.status_code == 200
    assert me.json()["email"] == register_payload["email"]


async def test_login_with_wrong_password_returns_401(
    client: AsyncClient, register_payload: dict
) -> None:
    await client.post("/auth/register", json=register_payload)

    response = await client.post(
        "/auth/login",
        json={"email": register_payload["email"], "password": "WrongPassword1"},
    )

    assert response.status_code == 401
    assert response.json()["message"] == "Invalid email or password."
    assert "access_token" not in response.cookies


async def test_me_without_a_session_returns_401(client: AsyncClient) -> None:
    response = await client.get("/users/me")

    assert response.status_code == 401
