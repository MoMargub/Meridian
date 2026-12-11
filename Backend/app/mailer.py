import logging
import smtplib
from email.message import EmailMessage

from app.config import get_settings

logger = logging.getLogger("app.mailer")
_settings = get_settings()


def _deliver(to_email: str, subject: str, body: str) -> None:
    if not (_settings.smtp_host and _settings.smtp_username and _settings.smtp_password):
        logger.info("%s for %s: %s", subject, to_email, body)
        return

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = _settings.smtp_from_email or _settings.smtp_username
    message["To"] = to_email
    message.set_content(body)

    try:
        with smtplib.SMTP(_settings.smtp_host, _settings.smtp_port) as server:
            if _settings.smtp_use_tls:
                server.starttls()
            server.login(_settings.smtp_username, _settings.smtp_password)
            server.send_message(message)
    except (smtplib.SMTPException, OSError):
        # a broken SMTP config shouldn't take down registration/reset — log the link as a fallback
        logger.exception("Failed to send email to %s, falling back to a logged link", to_email)
        logger.info("%s for %s: %s", subject, to_email, body)


def send_password_reset_email(to_email: str, raw_token: str) -> None:
    link = f"{_settings.frontend_url}/reset-password?token={raw_token}"
    _deliver(to_email, "Password reset link", f"Reset your password: {link}")


def send_verification_email(to_email: str, raw_token: str) -> None:
    link = f"{_settings.frontend_url}/verify-email?token={raw_token}"
    _deliver(to_email, "Verification link", f"Verify your email: {link}")
