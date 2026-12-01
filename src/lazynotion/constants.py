SECTION_DAY_OPTIONS = [
    "ALL",
    "07:00 Learning",
    "08:00 Improving",
    "09:00 Planning",
    "10:00 Deep Working",
    "15:00 Work Closure",
    "15:30 Training",
    "16:30 Family Time",
    "20:30 Close Day",
]

DEFAULT_STATUS_OPTIONS = ["Not started", "In progress", "Waiting on", "Done"]

POSTPONE_WARN_AFTER = 3
POSTPONE_ALERT_AFTER = 5

SECTION_DAY_NOTION_COLORS = {
    "ALL": "red",
    "07:00 Learning": "gray",
    "08:00 Improving": "brown",
    "09:00 Planning": "orange",
    "10:00 Deep Working": "yellow",
    "15:00 Work Closure": "green",
    "15:30 Training": "blue",
    "16:30 Family Time": "purple",
    "20:30 Close Day": "default",
}

DATE_FILTERS = ("today", "yesterday", "this_week", "last_week", "all")
NOTE_DATE_FILTERS = ("all", "today", "yesterday", "this_week", "last_week")
TASK_SORTS = ("section_asc", "do_on_asc", "do_on_desc", "para_asc", "status_asc")

NOTION_VERSION = "2022-06-28"
NOTION_BASE_URL = "https://api.notion.com/v1"
