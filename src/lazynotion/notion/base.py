from __future__ import annotations

from abc import ABC, abstractmethod

from lazynotion.models import ConnectionInfo, NoteBlock, NoteItem, NotesSchema, ParaItem, StatusConfig, TaskItem


class NotionClient(ABC):
    @abstractmethod
    async def test_connection(self) -> ConnectionInfo: ...

    @abstractmethod
    async def fetch_para_instances(self) -> list[ParaItem]: ...

    @abstractmethod
    async def fetch_all_tasks(self) -> tuple[list[TaskItem], StatusConfig]: ...

    @abstractmethod
    async def create_task(
        self,
        *,
        title: str,
        section_day: str = "",
        para_relation_id: str = "",
        due_date: str = "",
        status_name: str = "",
    ) -> TaskItem: ...

    @abstractmethod
    async def update_task_fields(
        self,
        page_id: str,
        *,
        title: str,
        section_day: str = "",
        para_relation_id: str = "",
        status_name: str = "",
        due_date: str = "",
    ) -> TaskItem: ...

    @abstractmethod
    async def postpone_task(self, page_id: str, *, due_date: str, counter: int) -> tuple[str, int]: ...

    @abstractmethod
    async def fetch_notes(self) -> tuple[list[NoteItem], NotesSchema]: ...

    @abstractmethod
    async def create_note(
        self,
        *,
        title: str,
        para_relation_id: str = "",
        status_name: str = "",
        date: str = "",
    ) -> NoteItem: ...

    @abstractmethod
    async def update_note_fields(
        self,
        page_id: str,
        *,
        title: str,
        para_relation_id: str = "",
        status_name: str = "",
        date: str = "",
    ) -> NoteItem: ...

    @abstractmethod
    async def fetch_note_content(self, page_id: str) -> tuple[list[NoteBlock], str]: ...

    @abstractmethod
    async def replace_note_content(self, page_id: str, text: str) -> tuple[list[NoteBlock], str]: ...

    async def aclose(self) -> None:
        return None
