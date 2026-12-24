from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.deps import get_db
from app.repositories import SettingsConflictError, SettingsRepository
from app.schemas import SettingsRead, SettingsUpsert
from app.schemas.settings import known_time_zones


def require_time_zone_data() -> None:
    if not known_time_zones():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail="Time zone data unavailable")


router = APIRouter(
    prefix="/api/settings", tags=["settings"], dependencies=[Depends(require_time_zone_data)]
)


@router.get("", response_model=SettingsRead)
def get_settings(db: Session = Depends(get_db)):
    settings = SettingsRepository(db).get()
    if settings is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Settings not configured")
    return settings


@router.put("", response_model=SettingsRead)
def save_settings(data: SettingsUpsert, db: Session = Depends(get_db)):
    try:
        return SettingsRepository(db).save(data)
    except SettingsConflictError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=str(exc)) from exc
