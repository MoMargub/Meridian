from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: str = "development"

    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/auth_db"

    jwt_secret_key: str = "change-me-in-.env-this-default-is-not-safe-for-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    password_reset_token_expire_minutes: int = 30
    email_verification_token_expire_hours: int = 24

    # only force Secure cookies once we're behind https, not on local http
    cookie_secure: bool = False
    cookie_domain: str | None = None

    cors_origins: list[str] = ["http://localhost:3000"]

    # where mocked email links point; the frontend origin, not this API's own
    frontend_url: str = "http://localhost:3000"

    # applies to /auth/login and /auth/register: slowapi's "<count>/<period>" syntax
    login_rate_limit: str = "5/minute"

    # empty smtp_host means "not configured" — mailer falls back to logging the link instead
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_use_tls: bool = True

    @property
    def access_token_expire_seconds(self) -> int:
        return self.access_token_expire_minutes * 60

    @property
    def refresh_token_expire_seconds(self) -> int:
        return self.refresh_token_expire_days * 24 * 60 * 60

    @property
    def password_reset_token_expire_seconds(self) -> int:
        return self.password_reset_token_expire_minutes * 60

    @property
    def email_verification_token_expire_seconds(self) -> int:
        return self.email_verification_token_expire_hours * 60 * 60


@lru_cache
def get_settings() -> Settings:
    return Settings()
