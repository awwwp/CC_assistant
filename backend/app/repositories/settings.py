from time import time

from sqlalchemy import update
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from app.models import UserSettings
from app.schemas.settings import SettingsRead, SettingsUpsert


class SettingsConflictError(ValueError):
    pass


class SettingsRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self) -> UserSettings | None:
        return self.db.get(UserSettings, 1)

    def save(self, data: SettingsUpsert) -> SettingsRead:
        now = int(time())
        fields = data.model_dump(exclude={"version"})
        if data.version is None:
            statement = (
                insert(UserSettings)
                .values(id=1, **fields, version=1, created_at=now, updated_at=now)
                .on_conflict_do_nothing(index_elements=[UserSettings.id])
            )
        else:
            statement = (
                update(UserSettings)
                .where(UserSettings.id == 1, UserSettings.version == data.version)
                .values(**fields, version=UserSettings.version + 1, updated_at=now)
            )

        # Capture the winning version before commit. A refresh after commit
        # could return the next writer's settings instead of this response.
        with self.db.begin():
            row = self.db.scalar(statement.returning(UserSettings))
            if row is None:
                raise SettingsConflictError("settings changed on another device")
            return SettingsRead.model_validate(row)
