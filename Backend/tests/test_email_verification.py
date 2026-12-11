import logging
import re

import pytest
from httpx import AsyncClient

_LINK_RE = re.compile(r"verify-email\?token=(\S+)")


def _extract_token(caplog: pytest.LogCaptureFixture) -> str:
    match = _LINK_RE.search(caplog.text)
    assert match, "expected the mocked verification email to be logged on registration"
    return match.group(1)


async def test_new_accounts_start_unverified(client: AsyncClient, register_payload: dict) -> None:
    await client.post("/auth/register", json=register_payload)

    await client.post(
        "/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )
    me = await client.get("/users/me")

    assert me.json()["emailVerified"] is False


async def test_verify_email_with_the_registration_token_marks_the_account_verified(
    client: AsyncClient, register_payload: dict, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="app.mailer")
    await client.post("/auth/register", json=register_payload)
    token = _extract_token(caplog)

    verify = await client.post("/auth/verify-email", json={"token": token})
    assert verify.status_code == 200

    await client.post(
        "/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )
    me = await client.get("/users/me")

    assert me.json()["emailVerified"] is True


async def test_verify_email_token_cannot_be_reused(
    client: AsyncClient, register_payload: dict, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="app.mailer")
    await client.post("/auth/register", json=register_payload)
    token = _extract_token(caplog)

    first = await client.post("/auth/verify-email", json={"token": token})
    assert first.status_code == 200

    second = await client.post("/auth/verify-email", json={"token": token})
    assert second.status_code == 400


async def test_verify_email_with_a_bogus_token_returns_400(client: AsyncClient) -> None:
    response = await client.post("/auth/verify-email", json={"token": "not-a-real-token"})

    assert response.status_code == 400
