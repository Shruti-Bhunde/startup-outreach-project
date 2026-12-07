"""Controlled test-only SMTP email sending service."""

from email.message import EmailMessage
import logging
import smtplib

from app.config.settings import get_settings
from app.utils.validators import is_valid_email

logger = logging.getLogger("founderreach.email")


class EmailSendConfigError(Exception):
    """Raised when test-mode guards fail or SMTP configuration is missing."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


class EmailSendDeliveryError(Exception):
    """Raised when SMTP connection or message delivery fails."""


def send_controlled_test_email(
    subject: str,
    body: str,
    founder_email: str | None,
    explicit_test_mode: bool,
    known_founder_emails: set[str],
) -> str:
    """
    Send a single email strictly to TEST_EMAIL_RECIPIENT when explicit test mode is enabled.

    Never sends to a startup founder's email address.
    """
    cfg = get_settings()

    if not explicit_test_mode or not cfg.email_test_mode:
        raise EmailSendConfigError(
            "Controlled test mode must be explicitly enabled (test_mode=true and EMAIL_TEST_MODE=true).",
            status_code=403,
        )

    recipient = (cfg.test_email_recipient or "").strip()
    if not is_valid_email(recipient):
        raise EmailSendConfigError(
            "TEST_EMAIL_RECIPIENT is missing or invalid in .env. Configure your own test email address.",
            status_code=400,
        )

    rec_lower = recipient.lower()
    if founder_email and rec_lower == founder_email.strip().lower():
        raise EmailSendConfigError(
            "TEST_EMAIL_RECIPIENT cannot match the target founder's email address.",
            status_code=403,
        )
    if rec_lower in known_founder_emails:
        raise EmailSendConfigError(
            "TEST_EMAIL_RECIPIENT cannot be any startup founder email from the database.",
            status_code=403,
        )

    if not cfg.smtp_host or not cfg.smtp_user or not cfg.smtp_password:
        raise EmailSendConfigError(
            "SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASSWORD) are not configured in .env.",
            status_code=503,
        )

    from_addr = (cfg.smtp_from_email or cfg.smtp_user).strip()
    msg = EmailMessage()
    msg["Subject"] = f"[TEST OUTREACH] {subject}"
    msg["From"] = from_addr
    msg["To"] = recipient
    msg.set_content(body)

    try:
        with smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=10) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(cfg.smtp_user, cfg.smtp_password)
            server.send_message(msg)
    except smtplib.SMTPAuthenticationError as exc:
        logger.error("SMTP authentication failed for host=%s port=%s", cfg.smtp_host, cfg.smtp_port)
        raise EmailSendDeliveryError(
            "SMTP authentication failed. Verify SMTP_USER and SMTP_PASSWORD in environment variables."
        ) from exc
    except (smtplib.SMTPException, OSError) as exc:
        logger.error(
            "SMTP delivery error (%s) on host=%s port=%s",
            type(exc).__name__,
            cfg.smtp_host,
            cfg.smtp_port,
        )
        raise EmailSendDeliveryError(
            "Failed to send test email via SMTP server."
        ) from exc

    return recipient
