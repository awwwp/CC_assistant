from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import UserSettings
from app.schemas.settings import SettingsUpsert


class SettingsConflictError(ValueError):
    pass


class SettingsRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self) -> UserSettings | None:
        return self.db.scalar(select(UserSettings).where(UserSettings.id == 1))

    def save(self, data: SettingsUpsert) -> UserSettings:
        current = self.get()
        now = int(datetime.now(timezone.utc).timestamp())
        fields = data.model_dump(exclude={"version"})
        if current is None:
            if data.version is not None:
                raise SettingsConflictError("settings are not configured")
            row = UserSettings(id=1, **fields, version=1, created_at=now, updated_at=now)
            self.db.add(row)
            self.db.commit()
            self.db.refresh(row)
            return row

        if data.version != current.version:
            raise SettingsConflictError("settings changed on another device")

        result = self.db.execute(
            update(UserSettings)
            .where(UserSettings.id == 1, UserSettings.version == data.version)
            .values(**fields, version=current.version + 1, updated_at=now)
        )
        if result.rowcount != 1:
            self.db.rollback()
            raise SettingsConflictError("settings changed on another device")
        self.db.commit()
        self.db.refresh(current)
        return current
