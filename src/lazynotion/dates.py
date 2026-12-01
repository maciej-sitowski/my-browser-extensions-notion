from __future__ import annotations

from datetime import date, timedelta


def get_date_string(days_offset: int = 0) -> str:
    return format_date_only(date.today() + timedelta(days=days_offset))


def normalize_date_input_value(value: str | None) -> str:
    return (value or "")[:10]


def parse_date_only(value: str | None) -> date | None:
    part = normalize_date_input_value(value)
    if not part:
        return None
    try:
        year, month, day = (int(item) for item in part.split("-"))
    except ValueError:
        return None
    if not year or not month or not day:
        return None
    try:
        return date(year, month, day)
    except ValueError:
        return None


def is_in_week(value: str | None, weeks_ago: int = 0) -> bool:
    parsed = parse_date_only(value)
    if parsed is None:
        return False
    today = date.today()
    days_since_monday = today.weekday()
    week_start = today - timedelta(days=days_since_monday + weeks_ago * 7)
    week_end = week_start + timedelta(days=6)
    return week_start <= parsed <= week_end


def matches_date_filter(value: str | None, mode: str | None) -> bool:
    if not mode or mode == "all":
        return True
    normalized = normalize_date_input_value(value)
    if mode == "today":
        return normalized == get_date_string()
    if mode == "yesterday":
        return normalized == get_date_string(-1)
    if mode == "this_week":
        return is_in_week(normalized, 0)
    if mode == "last_week":
        return is_in_week(normalized, 1)
    return True


def add_days_to_date_string(value: str | None, days: int) -> str:
    parsed = parse_date_only(value) or parse_date_only(get_date_string())
    assert parsed is not None
    return format_date_only(parsed + timedelta(days=days))


def next_postpone_state(due_date: str | None, counter: int | None) -> tuple[str, int]:
    return add_days_to_date_string(due_date, 1), (int(counter or 0) + 1)


def format_date_only(value: date) -> str:
    return value.isoformat()
