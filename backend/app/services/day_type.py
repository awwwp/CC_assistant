"""Day type inference.

Looks at the recurring-task occurrences on a given date and bucket-sums
their categories. DESIGN.md §4.4.5:

    compound  iff has_exercise AND has_work
    training  iff has_exercise (and not work)
    work      iff has_work (and not exercise)
    rest      otherwise

Events are NOT considered for inference — only `recurrence_rules.category`
contributes. Events have no category field by design (kept lightweight).
If you create an event whose nature would dictate a different day type
(e.g. a one-shot training session), generate the plan with
`day_type_override` instead of relying on inference.
"""

from datetime import date, datetime, time
from typing import Literal

from dateutil.rrule import rrulestr
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import RecurrenceRule

DayType = Literal["work", "training", "rest", "compound"]


def infer_day_type(db: Session, target_date: date) -> DayType:
    """Return the inferred day_type for `target_date` based on the categories
    of recurring tasks scheduled that day."""
    rules = db.scalars(
        select(RecurrenceRule)
        .where(RecurrenceRule.deleted_at.is_(None))
        .where(RecurrenceRule.is_active.is_(True))
        .where(RecurrenceRule.dtstart <= target_date)
        .where(
            or_(
                RecurrenceRule.dtend.is_(None),
                RecurrenceRule.dtend >= target_date,
            )
        )
    ).all()

    categories: set[str] = set()
    target_start = datetime.combine(target_date, time.min)
    target_end = datetime.combine(target_date, time.max)

    for rule in rules:
        if not rule.category:
            continue
        try:
            r = rrulestr(
                f"RRULE:{rule.rrule}",
                dtstart=datetime.combine(rule.dtstart, time.min),
            )
        except Exception:
            continue
        # Does this rule actually produce an occurrence on target_date?
        if r.between(target_start, target_end, inc=True):
            categories.add(rule.category)

    has_exercise = "exercise" in categories
    has_work = "work" in categories

    if has_exercise and has_work:
        return "compound"
    if has_exercise:
        return "training"
    if has_work:
        return "work"
    return "rest"
