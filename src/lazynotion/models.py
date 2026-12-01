from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class ParaItem:
    id: str
    title: str
    icon: str = ""
    url: str = ""


@dataclass
class StatusConfig:
    property_name: str = "Status"
    property_type: str = "status"
    options: list[str] = field(default_factory=list)


@dataclass
class NotesSchema:
    title_property: str = "Name"
    para_property: str = "PARA"
    date_property: str = "Date Created"
    date_type: str = "date"
    status_property: str = "Status"
    status_type: str = "status"
    status_options: list[str] = field(default_factory=list)


@dataclass
class TaskItem:
    id: str
    title: str
    section_day: str = ""
    para_relation_ids: list[str] = field(default_factory=list)
    status: str = ""
    do_on: str = ""
    counter: int = 0
    url: str = ""


@dataclass
class NoteItem:
    id: str
    title: str
    para_relation_ids: list[str] = field(default_factory=list)
    status: str = ""
    date: str = ""
    url: str = ""


@dataclass
class NoteBlock:
    id: str = ""
    type: str = "paragraph"
    text: str = ""
    checked: bool = False
    language: str = ""
    url: str = ""
    cells: list[str] = field(default_factory=list)
    children: list[NoteBlock] = field(default_factory=list)


@dataclass
class ConnectionInfo:
    id: str
    name: str
