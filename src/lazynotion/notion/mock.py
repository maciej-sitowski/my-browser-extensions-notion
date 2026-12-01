from __future__ import annotations

from lazynotion.config import Settings
from lazynotion.dates import get_date_string
from lazynotion.models import ConnectionInfo, NoteBlock, NoteItem, NotesSchema, ParaItem, StatusConfig, TaskItem
from lazynotion.notion.base import NotionClient


class MockNotionClient(NotionClient):
    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or Settings(mock=True)
        today = get_date_string()
        self.para = [
            ParaItem(id="para-work", title="Work", icon="💼"),
            ParaItem(id="para-home", title="Home", icon="🏠"),
            ParaItem(id="para-learn", title="Learning", icon="📚"),
        ]
        self.tasks = [
            TaskItem(
                id="task-1",
                title="Write weekly review",
                section_day="09:00 Planning",
                para_relation_ids=["para-work"],
                status="In progress",
                do_on=today,
                counter=0,
                url="https://www.notion.so/task-1",
            ),
            TaskItem(
                id="task-2",
                title="Deep work on CLI",
                section_day="10:00 Deep Working",
                para_relation_ids=["para-learn"],
                status="Not started",
                do_on=today,
                counter=4,
                url="https://www.notion.so/task-2",
            ),
            TaskItem(
                id="task-3",
                title="Family walk",
                section_day="16:30 Family Time",
                para_relation_ids=["para-home"],
                status="Waiting on",
                do_on=today,
                counter=6,
                url="https://www.notion.so/task-3",
            ),
        ]
        self.notes = [
            NoteItem(
                id="note-1",
                title=f"[{today}] Morning",
                para_relation_ids=["para-learn"],
                status="In progress",
                date=today,
                url="https://www.notion.so/note-1",
            )
        ]
        self.note_text = {
            "note-1": "# Morning\n- [x] Coffee\n- [ ] Write\n\n> Keep it small."
        }
        self.status = StatusConfig(options=["Not started", "In progress", "Waiting on", "Done"])
        self.schema = NotesSchema(status_options=list(self.status.options), date_type="date")
        self._next = 10

    async def test_connection(self) -> ConnectionInfo:
        return ConnectionInfo(id="mock-user", name="Demo user")

    async def fetch_para_instances(self) -> list[ParaItem]:
        return list(self.para)

    async def fetch_all_tasks(self) -> tuple[list[TaskItem], StatusConfig]:
        return list(self.tasks), self.status

    async def create_task(
        self,
        *,
        title: str,
        section_day: str = "",
        para_relation_id: str = "",
        due_date: str = "",
        status_name: str = "",
    ) -> TaskItem:
        self._next += 1
        item = TaskItem(
            id=f"task-{self._next}",
            title=title.strip(),
            section_day=section_day,
            para_relation_ids=[para_relation_id] if para_relation_id else [],
            status=status_name or "Not started",
            do_on=due_date or get_date_string(),
            url=f"https://www.notion.so/task-{self._next}",
        )
        self.tasks.insert(0, item)
        return item

    async def update_task_fields(
        self,
        page_id: str,
        *,
        title: str,
        section_day: str = "",
        para_relation_id: str = "",
        status_name: str = "",
        due_date: str = "",
    ) -> TaskItem:
        item = next(task for task in self.tasks if task.id == page_id)
        item.title = title
        item.section_day = section_day
        item.para_relation_ids = [para_relation_id] if para_relation_id else []
        item.status = status_name
        item.do_on = due_date
        return item

    async def postpone_task(self, page_id: str, *, due_date: str, counter: int) -> tuple[str, int]:
        from lazynotion.dates import next_postpone_state

        item = next(task for task in self.tasks if task.id == page_id)
        item.do_on, item.counter = next_postpone_state(due_date or item.do_on, counter if counter is not None else item.counter)
        return item.do_on, item.counter

    async def fetch_notes(self) -> tuple[list[NoteItem], NotesSchema]:
        return list(self.notes), self.schema

    async def create_note(
        self,
        *,
        title: str,
        para_relation_id: str = "",
        status_name: str = "",
        date: str = "",
    ) -> NoteItem:
        self._next += 1
        item = NoteItem(
            id=f"note-{self._next}",
            title=title.strip(),
            para_relation_ids=[para_relation_id] if para_relation_id else [],
            status=status_name,
            date=date or get_date_string(),
            url=f"https://www.notion.so/note-{self._next}",
        )
        self.notes.insert(0, item)
        self.note_text[item.id] = ""
        return item

    async def update_note_fields(
        self,
        page_id: str,
        *,
        title: str,
        para_relation_id: str = "",
        status_name: str = "",
        date: str = "",
    ) -> NoteItem:
        item = next(note for note in self.notes if note.id == page_id)
        item.title = title
        item.para_relation_ids = [para_relation_id] if para_relation_id else []
        item.status = status_name
        item.date = date
        return item

    async def fetch_note_content(self, page_id: str) -> tuple[list[NoteBlock], str]:
        text = self.note_text.get(page_id, "")
        return [NoteBlock(type="paragraph", text=text)], text

    async def replace_note_content(self, page_id: str, text: str) -> tuple[list[NoteBlock], str]:
        self.note_text[page_id] = text
        return [NoteBlock(type="paragraph", text=text)], text


def build_client(settings: Settings) -> NotionClient:
    if settings.mock:
        return MockNotionClient(settings)
    return LiveNotionClient(settings)
