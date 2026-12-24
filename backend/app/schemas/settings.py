from datetime import datetime, timezone
from functools import cache
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError, available_timezones

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator


@cache
def known_time_zones() -> set[str]:
    return available_timezones()


def validate_time_zone(value: str) -> str:
    value = value.strip()
    if value not in known_time_zones():
        raise ValueError("unknown IANA time zone")
    try:
        ZoneInfo(value)
    except ZoneInfoNotFoundError as exc:
        raise ValueError(f"unknown IANA time zone: {value}") from exc
    return value


class SettingsPayload(BaseModel):
    time_zone: str = Field(min_length=1, max_length=100)
    week_starts_on: int = Field(default=1, strict=True)
    block_minutes: int = Field(default=60, ge=1, le=1440, strict=True)
    weekly_capacity_minutes: int | None = Field(
        default=None, ge=0, le=10080, strict=True
    )

    @field_validator("time_zone")
    @classmethod
    def validate_zone(cls, value: str) -> str:
        return validate_time_zone(value)

    @field_validator("week_starts_on")
    @classmethod
    def validate_week_start(cls, value: int) -> int:
        if value not in (1, 7):
            raise ValueError("week_starts_on must be 1 (Monday) or 7 (Sunday)")
        return value


class SettingsUpsert(SettingsPayload):
    model_config = ConfigDict(extra="forbid")

    # Omit for first confirmation. Existing settings require the current version.
    version: int | None = Field(default=None, ge=1, le=2**63 - 1, strict=True)


class SettingsRead(SettingsPayload):
    model_config = ConfigDict(from_attributes=True)

    id: int
    version: int
    created_at: datetime
    updated_at: datetime

    @field_validator("created_at", "updated_at", mode="before")
    @classmethod
    def parse_unix_timestamp(cls, value: int | datetime) -> datetime:
        if isinstance(value, datetime):
            return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return datetime.fromtimestamp(value, tz=timezone.utc)

    @field_serializer("created_at", "updated_at")
    def serialize_utc_timestamp(self, value: datetime) -> str:
        return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
