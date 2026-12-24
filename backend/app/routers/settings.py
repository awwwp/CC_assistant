from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.deps import get_db
from app.repositories.settings import SettingsConflictError, SettingsRepository
from app.schemas.settings import SettingsRead, SettingsUpsert

router = APIRouter(prefix="/api/settings", tags=["settings"])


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
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, detail="Settings already exist") from exc
