import logging
import re

import pytest
from httpx import AsyncClient

_LINK_RE = re.compile(r"reset-password\?token=(\S+)")


def _extract_token(caplog: pytest.LogCaptureFixture) -> str:
    match = _LINK_RE.search(caplog.text)
    assert match, "expected the mocked reset email to be logged"
    return match.group(1)


async def test_forgot_password_responds_the_same_for_a_known_and_unknown_email(
    client: AsyncClient, register_payload: dict
) -> None:
    await client.post("/auth/register", json=register_payload)

    known = await client.post("/auth/forgot-password", json={"email": register_payload["email"]})
    unknown = await client.post("/auth/forgot-password", json={"email": "nobody@example.com"})

    assert known.status_code == 200
    assert unknown.status_code == 200
    assert known.json() == unknown.json()


async def test_reset_password_with_a_valid_token_changes_the_password(
    client: AsyncClient, register_payload: dict, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="app.mailer")
    await client.post("/auth/register", json=register_payload)

    await client.post("/auth/forgot-password", json={"email": register_payload["email"]})
    token = _extract_token(caplog)

    reset = await client.post(
        "/auth/reset-password", json={"token": token, "password": "NewPassw0rd"}
    )
    assert reset.status_code == 200

    old_login = await client.post(
        "/auth/login",
        json={"email": register_payload["email"], "password": register_payload["password"]},
    )
    assert old_login.status_code == 401

    new_login = await client.post(
        "/auth/login",
        json={"email": register_payload["email"], "password": "NewPassw0rd"},
    )
    assert new_login.status_code == 200


async def test_reset_password_token_cannot_be_reused(
    client: AsyncClient, register_payload: dict, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="app.mailer")
    await client.post("/auth/register", json=register_payload)
    await client.post("/auth/forgot-password", json={"email": register_payload["email"]})
    token = _extract_token(caplog)

    first = await client.post(
        "/auth/reset-password", json={"token": token, "password": "NewPassw0rd"}
    )
    assert first.status_code == 200

    second = await client.post(
        "/auth/reset-password", json={"token": token, "password": "AnotherPassw0rd"}
    )
    assert second.status_code == 400


async def test_reset_password_rejects_reusing_the_current_password(
    client: AsyncClient, register_payload: dict, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, logger="app.mailer")
    await client.post("/auth/register", json=register_payload)
    await client.post("/auth/forgot-password", json={"email": register_payload["email"]})
    token = _extract_token(caplog)

    reset = await client.post(
        "/auth/reset-password", json={"token": token, "password": register_payload["password"]}
    )
    assert reset.status_code == 400


async def test_reset_password_with_a_bogus_token_returns_400(client: AsyncClient) -> None:
    response = await client.post(
        "/auth/reset-password", json={"token": "not-a-real-token", "password": "NewPassw0rd"}
    )

    assert response.status_code == 400
