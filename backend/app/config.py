"""Configuration and deterministic engine thresholds for BidSure."""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    database_url: str = ""
    supabase_url: str = ""
    supabase_key: str = ""
    upload_dir: str = "./uploads"
    sqlite_path: str = "./bidsure.db"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()


# Engine & Alert Thresholds
CC_OD_BUFFER_THRESHOLD: float = 0.20  # 20% minimum remaining CC/OD headroom buffer
STRESS_DELAY_DAYS: int = 60  # Mandatory 60-day payment delay stress test
BG_EXPIRY_ALERT_DAYS: int = 30  # Flag BGs expiring in < 30 days
UNPAID_RA_BILL_ALERT_DAYS: int = 60  # Flag RA bills unpaid >= 60 days
CC_OD_UTILIZATION_ALERT_THRESHOLD: float = 0.85  # Flag CC/OD usage > 85%

PROJECTION_WEEKS: int = 13
WEEKS_PER_MONTH: float = 4.33
DAYS_PER_WEEK: int = 7

DEFAULT_CONTRACTOR_NAME: str = "My Company"

DECISION_DISCLAIMER: str = (
    "Decision support only. Not a credit score, lender approval or guaranteed bid recommendation."
)

# Default assumptions (percentage fields are in percentage points, e.g. 5.0 = 5%)
DEFAULT_ASSUMPTIONS: dict = {
    "client_payment_lag_days": 15,
    "overdue_collection_days": 21,
    "retention_release_months": 12,
    "monthly_cost_pct": 5.0,
    "bg_margin_pct": 20.0,
    "bg_commission_pct": 1.5,
    "min_cash_buffer_pct": 5.0,
    "kinds": {
        "client_payment_lag_days": "estimate",
        "overdue_collection_days": "estimate",
        "retention_release_months": "fact",
        "monthly_cost_pct": "estimate",
        "bg_margin_pct": "estimate",
        "bg_commission_pct": "fact",
        "min_cash_buffer_pct": "estimate",
    },
}

KEY_REQUIRED_TENDER_FIELDS: tuple[str, ...] = (
    "contract_value",
    "duration_months",
    "pbg_pct",
    "retention_pct",
    "payment_terms_days",
)
