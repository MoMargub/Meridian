from httpx import AsyncClient


async def test_register_returns_created_user_without_password(
    client: AsyncClient, register_payload: dict
) -> None:
    response = await client.post("/v1/auth/register", json=register_payload)

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == register_payload["email"]
    assert body["name"] == register_payload["name"]
    assert body["role"] == "user"
    assert "password" not in body
    assert "passwordHash" not in body


async def test_register_duplicate_email_returns_409(
    client: AsyncClient, register_payload: dict
) -> None:
    first = await client.post("/v1/auth/register", json=register_payload)
    assert first.status_code == 201

    second = await client.post("/v1/auth/register", json=register_payload)

    assert second.status_code == 409
    assert "already exists" in second.json()["message"]


async def test_register_weak_password_returns_422_with_field_error(
    client: AsyncClient, register_payload: dict
) -> None:
    register_payload["password"] = "alllowercase"

    response = await client.post("/v1/auth/register", json=register_payload)

    assert response.status_code == 422
    body = response.json()
    assert "message" in body
    assert "password" in body["errors"]
