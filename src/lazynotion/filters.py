from __future__ import annotations

from lazynotion.constants import DEFAULT_STATUS_OPTIONS, TASK_SORTS
from lazynotion.dates import parse_date_only
from lazynotion.models import NoteItem, ParaItem, TaskItem


def unique_named_options(values: list[str] | None) -> list[str]:
    options = list(dict.fromkeys(value for value in (values or []) if value))
    return options or list(DEFAULT_STATUS_OPTIONS)


def format_para_label(item: ParaItem) -> str:
    title = item.title or "Untitled"
    icon = (item.icon or "").strip()
    return f"{icon} {title}".strip() if icon else title


def para_name(para_by_id: dict[str, ParaItem], relation_ids: list[str]) -> str:
    if not relation_ids:
        return ""
    item = para_by_id.get(relation_ids[0])
    return format_para_label(item) if item else relation_ids[0]


def filter_tasks(
    tasks: list[TaskItem],
    *,
    date_mode: str,
    section: str,
    statuses: set[str],
    para_id: str,
    query: str = "",
) -> list[TaskItem]:
    from lazynotion.dates import matches_date_filter

    needle = query.strip().lower()
    filtered: list[TaskItem] = []
    for task in tasks:
        if not matches_date_filter(task.do_on, date_mode):
            continue
        if section and (task.section_day or "") != section:
            continue
        if statuses and (task.status or "") not in statuses:
            continue
        if para_id and para_id not in (task.para_relation_ids or []):
            continue
        if needle and needle not in (task.title or "").lower():
            continue
        filtered.append(task)
    return filtered


def filter_notes(
    notes: list[NoteItem],
    *,
    date_mode: str,
    para_id: str,
    query: str = "",
) -> list[NoteItem]:
    from lazynotion.dates import matches_date_filter

    needle = query.strip().lower()
    filtered: list[NoteItem] = []
    for note in notes:
        if not matches_date_filter(note.date, date_mode):
            continue
        if para_id and para_id not in (note.para_relation_ids or []):
            continue
        if needle and needle not in (note.title or "").lower():
            continue
        filtered.append(note)
    return filtered


def sort_tasks(tasks: list[TaskItem], mode: str, para_by_id: dict[str, ParaItem]) -> list[TaskItem]:
    sort_mode = mode if mode in TASK_SORTS else "section_asc"

    def key(task: TaskItem) -> tuple:
        if sort_mode == "section_asc":
            return (task.section_day or "", task.title or "")
        if sort_mode == "para_asc":
            return (para_name(para_by_id, task.para_relation_ids).lower(), task.title or "")
        if sort_mode == "status_asc":
            return (task.status or "", task.title or "")
        parsed = parse_date_only(task.do_on)
        stamp = parsed.toordinal() if parsed else 10**9
        if sort_mode == "do_on_desc":
            return (-stamp if parsed else stamp, task.title or "")
        return (stamp, task.title or "")

    return sorted(tasks, key=key)


def postpone_highlight(counter: int) -> str:
    value = int(counter or 0)
    if value > 5:
        return "alert"
    if value > 3:
        return "warn"
    return ""


def journal_note_name() -> str:
    from lazynotion.dates import get_date_string

    return f"[{get_date_string()}] "


def cycle_choice(current: str, choices: tuple[str, ...] | list[str]) -> str:
    items = list(choices)
    if current not in items:
        return items[0]
    return items[(items.index(current) + 1) % len(items)]
