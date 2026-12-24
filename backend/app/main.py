from fastapi import FastAPI

from app.config import settings
from app.routers import (
    calendar,
    completion_log,
    daily_plans,
    events,
    foods,
    meal_templates,
    rules,
    settings as settings_router,
    tags,
)

app = FastAPI(title=settings.app_name, debug=settings.debug)

app.include_router(tags.router)
app.include_router(events.router)
app.include_router(rules.router)
app.include_router(completion_log.router)
app.include_router(calendar.router)
app.include_router(foods.router)
app.include_router(meal_templates.router)
app.include_router(daily_plans.router)
app.include_router(settings_router.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
