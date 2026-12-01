from lazynotion.dates import get_date_string, matches_date_filter, next_postpone_state
from lazynotion.filters import cycle_choice, filter_tasks, sort_tasks
from lazynotion.models import ParaItem, TaskItem
from lazynotion.notion.mapping import text_to_notion_blocks


def test_postpone_increments_counter() -> None:
    due, counter = next_postpone_state("2026-09-18", 2)
    assert due == "2026-09-19"
    assert counter == 3


def test_date_filter_today() -> None:
    assert matches_date_filter(get_date_string(), "today")
    assert not matches_date_filter("1999-01-01", "today")


def test_filter_and_sort_tasks() -> None:
    para = {"p1": ParaItem(id="p1", title="Work")}
    tasks = [
        TaskItem(id="a", title="B", section_day="09:00 Planning", para_relation_ids=["p1"], status="Done", do_on="2026-01-02"),
        TaskItem(id="b", title="A", section_day="07:00 Learning", para_relation_ids=["p1"], status="Not started", do_on="2026-01-01"),
    ]
    filtered = filter_tasks(tasks, date_mode="all", section="07:00 Learning", statuses=set(), para_id="", query="")
    assert [item.id for item in filtered] == ["b"]
    sorted_items = sort_tasks(tasks, "section_asc", para)
    assert [item.id for item in sorted_items] == ["b", "a"]


def test_cycle_choice() -> None:
    assert cycle_choice("today", ("today", "all")) == "all"
    assert cycle_choice("all", ("today", "all")) == "today"


def test_markdown_blocks() -> None:
    blocks = text_to_notion_blocks("# Title\n- item\n- [x] done\n")
    types = [block["type"] for block in blocks]
    assert types[:3] == ["heading_1", "bulleted_list_item", "to_do"]
    assert blocks[2]["to_do"]["checked"] is True
