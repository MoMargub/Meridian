import time

from fastapi import Response

from app.config import get_settings

# every cookie this API sets or clears shares these attributes, so none goes stale
ACCESS_TOKEN_COOKIE = "access_token"
REFRESH_TOKEN_COOKIE = "refresh_token"
# not the token itself, just the moment it expires — readable by the browser so the
# UI can show a countdown without ever getting at the httpOnly access_token value
ACCESS_TOKEN_EXPIRES_AT_COOKIE = "access_token_expires_at"

_settings = get_settings()
_cookie_kwargs = {
    "path": "/",
    "httponly": True,
    "samesite": "lax",
    "secure": _settings.cookie_secure,
    "domain": _settings.cookie_domain,
}
_readable_cookie_kwargs = {**_cookie_kwargs, "httponly": False}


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
    expires_at = int(time.time()) + access_max_age
    response.set_cookie(
        ACCESS_TOKEN_EXPIRES_AT_COOKIE,
        str(expires_at),
        max_age=access_max_age,
        **_readable_cookie_kwargs,
    )


def clear_session_cookies(response: Response) -> None:
    response.set_cookie(ACCESS_TOKEN_COOKIE, "", max_age=0, **_cookie_kwargs)
    response.set_cookie(REFRESH_TOKEN_COOKIE, "", max_age=0, **_cookie_kwargs)
    response.set_cookie(ACCESS_TOKEN_EXPIRES_AT_COOKIE, "", max_age=0, **_readable_cookie_kwargs)
