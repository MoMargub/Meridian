"""httpOnly cookie helpers shared by the login/refresh/logout routes.

Centralised so every cookie this API sets or clears agrees on attributes
(Path, SameSite, Secure) — a mismatch between set and delete is a classic way
to leave a stale cookie the browser won't overwrite.
"""

from fastapi import Response

from app.config import get_settings

ACCESS_TOKEN_COOKIE = "access_token"
REFRESH_TOKEN_COOKIE = "refresh_token"

_settings = get_settings()
_cookie_kwargs = {
    "path": "/",
    "httponly": True,
    "samesite": "lax",
    "secure": _settings.cookie_secure,
    "domain": _settings.cookie_domain,
}


def set_session_cookies(
    response: Response,
    *,
    access_token: str,
    access_max_age: int,
    refresh_token: str,
    refresh_max_age: int,
) -> None:
    response.set_cookie(
        ACCESS_TOKEN_COOKIE, access_token, max_age=access_max_age, **_cookie_kwargs
    )
    response.set_cookie(
        REFRESH_TOKEN_COOKIE, refresh_token, max_age=refresh_max_age, **_cookie_kwargs
    )


def set_access_cookie(response: Response, *, access_token: str, access_max_age: int) -> None:
    response.set_cookie(
        ACCESS_TOKEN_COOKIE, access_token, max_age=access_max_age, **_cookie_kwargs
    )


def clear_session_cookies(response: Response) -> None:
    response.set_cookie(ACCESS_TOKEN_COOKIE, "", max_age=0, **_cookie_kwargs)
    response.set_cookie(REFRESH_TOKEN_COOKIE, "", max_age=0, **_cookie_kwargs)
