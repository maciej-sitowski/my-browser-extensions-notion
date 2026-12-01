from __future__ import annotations

from dataclasses import dataclass

from textual.app import ComposeResult
from textual.binding import Binding
from textual.containers import Horizontal, Vertical
from textual.screen import ModalScreen, Screen
from textual.widgets import Button, Footer, Header, Input, Label, OptionList, Select, Static, TextArea
from textual.widgets.option_list import Option

from lazynotion.constants import DEFAULT_STATUS_OPTIONS, SECTION_DAY_OPTIONS
from lazynotion.dates import get_date_string
from lazynotion.filters import format_para_label, journal_note_name
from lazynotion.models import NoteItem, ParaItem, TaskItem

PICKER_CSS = """
#picker {
    width: 64;
    height: auto;
    border: round #7ee787;
    background: #161b22;
    padding: 1 2;
}
#picker OptionList { height: 12; max-height: 12; }
#picker Input { width: 100%; margin: 1 0; }
.muted { color: #8b949e; }
#task-form, #note-form {
    width: 76;
    height: auto;
    border: round #9db4ff;
    background: #161b22;
    padding: 1 2;
}
#task-form-title, #note-form-title { text-style: bold; color: #9db4ff; }
#task-form Input, #task-form Select, #note-form Input, #note-form Select, #note-form TextArea {
    width: 100%;
}
#note-form TextArea { height: 10; margin-bottom: 1; }
#task-form #actions, #note-form #actions { height: auto; margin-top: 1; }
#task-form Button, #note-form Button { margin-right: 1; }
#reader { height: 1fr; }
#reader-body { height: 1fr; }
"""


class ValuePicker(ModalScreen[str | None]):
    BINDINGS = [
        Binding("escape", "cancel", "Cancel"),
        Binding("enter", "pick", "Select", show=False),
    ]

    def __init__(self, title: str, hint: str, options: list[str], *, selected: str = "") -> None:
        super().__init__()
        self.heading = title
        self.hint = hint
        self.options = options or ["(empty)"]
        self.selected = selected if selected in self.options else self.options[0]

    def compose(self) -> ComposeResult:
        with Vertical(id="picker"):
            yield Label(self.heading, id="picker-title")
            yield Static(self.hint, classes="muted")
            yield OptionList(*[Option(name) for name in self.options], id="choices")
            yield Button("Cancel", id="cancel", variant="default")

    def on_mount(self) -> None:
        listing = self.query_one("#choices", OptionList)
        try:
            listing.highlighted = self.options.index(self.selected)
        except (ValueError, AttributeError):
            pass

    def on_option_list_option_selected(self, event: OptionList.OptionSelected) -> None:
        self.dismiss(str(event.option.prompt))

    def action_pick(self) -> None:
        listing = self.query_one("#choices", OptionList)
        opt = listing.highlighted_option
        self.dismiss(str(opt.prompt) if opt else self.selected)

    def action_cancel(self) -> None:
        self.dismiss(None)

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "cancel":
            self.dismiss(None)


class MultiValuePicker(ModalScreen[set[str] | None]):
    BINDINGS = [
        Binding("escape", "cancel", "Cancel"),
        Binding("enter", "confirm", "Apply"),
        Binding("space", "toggle", "Toggle", show=False),
    ]

    def __init__(self, title: str, options: list[str], selected: set[str]) -> None:
        super().__init__()
        self.heading = title
        self.options = options
        self.chosen = set(selected)

    def compose(self) -> ComposeResult:
        with Vertical(id="picker"):
            yield Label(self.heading, id="picker-title")
            yield Static("Space toggles. Enter applies. Empty set = all statuses.", classes="muted")
            yield OptionList(*[Option(self._label(name), id=name) for name in self.options], id="choices")
            with Horizontal(id="actions"):
                yield Button("Apply", id="create", variant="primary")
                yield Button("Clear", id="clear")
                yield Button("Cancel", id="cancel")

    def _label(self, name: str) -> str:
        mark = "☑" if name in self.chosen else "☐"
        return f"{mark} {name}"

    def _refresh(self) -> None:
        listing = self.query_one("#choices", OptionList)
        highlighted = listing.highlighted
        listing.clear_options()
        listing.add_options([Option(self._label(name), id=name) for name in self.options])
        if highlighted is not None:
            listing.highlighted = highlighted

    def action_toggle(self) -> None:
        listing = self.query_one("#choices", OptionList)
        opt = listing.highlighted_option
        if opt is None:
            return
        name = str(opt.id)
        if name in self.chosen:
            self.chosen.remove(name)
        else:
            self.chosen.add(name)
        self._refresh()

    def on_option_list_option_selected(self, event: OptionList.OptionSelected) -> None:
        name = str(event.option.id)
        if name in self.chosen:
            self.chosen.remove(name)
        else:
            self.chosen.add(name)
        self._refresh()

    def action_confirm(self) -> None:
        self.dismiss(set(self.chosen))

    def action_cancel(self) -> None:
        self.dismiss(None)

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "create":
            self.dismiss(set(self.chosen))
        elif event.button.id == "clear":
            self.chosen.clear()
            self._refresh()
        elif event.button.id == "cancel":
            self.dismiss(None)


@dataclass(frozen=True)
class TaskDraft:
    title: str
    section_day: str
    para_relation_id: str
    status: str
    due_date: str


class TaskFormScreen(ModalScreen[TaskDraft | None]):
    BINDINGS = [
        Binding("escape", "cancel", "Cancel"),
        Binding("ctrl+s", "submit", "Save", show=False),
    ]

    def __init__(
        self,
        *,
        heading: str,
        para_items: list[ParaItem],
        statuses: list[str],
        task: TaskItem | None = None,
    ) -> None:
        super().__init__()
        self.heading = heading
        self.para_items = para_items
        self.statuses = statuses or list(DEFAULT_STATUS_OPTIONS)
        self.task = task

    def compose(self) -> ComposeResult:
        sections = [(name, name) for name in SECTION_DAY_OPTIONS]
        paras = [(item.id, format_para_label(item)) for item in self.para_items]
        statuses = [(name, name) for name in self.statuses]
        task = self.task
        with Vertical(id="task-form"):
            yield Label(self.heading, id="task-form-title")
            yield Static("Ctrl+S saves · Esc cancels. Title, section, and PARA are required for create.", classes="muted")
            yield Input(value=task.title if task else "", placeholder="Task title", id="title")
            yield Select(
                sections,
                prompt="Section day",
                value=task.section_day if task and task.section_day else Select.BLANK,
                allow_blank=True,
                id="section",
            )
            yield Select(
                paras,
                prompt="PARA",
                value=(task.para_relation_ids[0] if task and task.para_relation_ids else Select.BLANK),
                allow_blank=True,
                id="para",
            )
            yield Select(
                statuses,
                prompt="Status",
                value=(task.status if task and task.status in self.statuses else self.statuses[0]),
                allow_blank=False,
                id="status",
            )
            yield Input(value=(task.do_on[:10] if task and task.do_on else get_date_string()), placeholder="YYYY-MM-DD", id="due")
            with Horizontal(id="actions"):
                yield Button("Save", id="create", variant="primary")
                yield Button("Cancel", id="cancel")

    def on_mount(self) -> None:
        self.query_one("#title", Input).focus()

    def on_input_submitted(self, event: Input.Submitted) -> None:
        if event.input.id in {"title", "due"}:
            self.action_submit()

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "create":
            self.action_submit()
        elif event.button.id == "cancel":
            self.action_cancel()

    def action_submit(self) -> None:
        title = self.query_one("#title", Input).value.strip()
        if not title:
            self.notify("Title is required", severity="error")
            return
        section = str(self.query_one("#section", Select).value or "")
        para = str(self.query_one("#para", Select).value or "")
        if section == Select.BLANK:
            section = ""
        if para == Select.BLANK:
            para = ""
        if self.task is None and (not section or not para):
            self.notify("Section day and PARA are required", severity="error")
            return
        status = str(self.query_one("#status", Select).value or "")
        due = self.query_one("#due", Input).value.strip() or get_date_string()
        self.dismiss(TaskDraft(title=title, section_day=section, para_relation_id=para, status=status, due_date=due))

    def action_cancel(self) -> None:
        self.dismiss(None)


@dataclass(frozen=True)
class NoteDraft:
    title: str
    para_relation_id: str
    status: str
    date: str
    body: str


class NoteFormScreen(ModalScreen[NoteDraft | None]):
    BINDINGS = [
        Binding("escape", "cancel", "Cancel"),
        Binding("ctrl+s", "submit", "Save", show=False),
    ]

    def __init__(
        self,
        *,
        heading: str,
        para_items: list[ParaItem],
        statuses: list[str],
        note: NoteItem | None = None,
        date_editable: bool = True,
        include_body: bool = False,
    ) -> None:
        super().__init__()
        self.heading = heading
        self.para_items = para_items
        self.statuses = statuses or list(DEFAULT_STATUS_OPTIONS)
        self.note = note
        self.date_editable = date_editable
        self.include_body = include_body

    def compose(self) -> ComposeResult:
        paras = [(item.id, format_para_label(item)) for item in self.para_items]
        statuses = [(name, name) for name in self.statuses]
        note = self.note
        with Vertical(id="note-form"):
            yield Label(self.heading, id="note-form-title")
            yield Static("Ctrl+S saves · Esc cancels. # headings, - lists, - [ ] todos.", classes="muted")
            yield Input(value=note.title if note else journal_note_name(), placeholder="Note title", id="title")
            yield Select(
                paras,
                prompt="PARA",
                value=(note.para_relation_ids[0] if note and note.para_relation_ids else Select.BLANK),
                allow_blank=True,
                id="para",
            )
            yield Select(
                statuses,
                prompt="Status",
                value=(note.status if note and note.status else Select.BLANK),
                allow_blank=True,
                id="status",
            )
            yield Input(
                value=(note.date[:10] if note and note.date else get_date_string()),
                placeholder="YYYY-MM-DD",
                id="date",
                disabled=not self.date_editable,
            )
            if self.include_body:
                yield TextArea(id="body")
            with Horizontal(id="actions"):
                yield Button("Save", id="create", variant="primary")
                yield Button("Cancel", id="cancel")

    def on_mount(self) -> None:
        self.query_one("#title", Input).focus()

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "create":
            self.action_submit()
        elif event.button.id == "cancel":
            self.action_cancel()

    def action_submit(self) -> None:
        title = self.query_one("#title", Input).value.strip() or journal_note_name().strip()
        para = str(self.query_one("#para", Select).value or "")
        status = str(self.query_one("#status", Select).value or "")
        if para == Select.BLANK:
            para = ""
        if status == Select.BLANK:
            status = ""
        date_value = self.query_one("#date", Input).value.strip()
        body = self.query_one("#body", TextArea).text if self.include_body else ""
        self.dismiss(NoteDraft(title=title, para_relation_id=para, status=status, date=date_value, body=body))

    def action_cancel(self) -> None:
        self.dismiss(None)


class TextPromptScreen(ModalScreen[str | None]):
    BINDINGS = [Binding("escape", "cancel", "Cancel")]

    def __init__(self, title: str, *, value: str = "", placeholder: str = "", password: bool = False) -> None:
        super().__init__()
        self.heading = title
        self.initial = value
        self.placeholder = placeholder
        self.password = password

    def compose(self) -> ComposeResult:
        with Vertical(id="task-form"):
            yield Label(self.heading, id="task-form-title")
            yield Static("Enter confirms · Esc cancels.", classes="muted")
            yield Input(
                value=self.initial,
                placeholder=self.placeholder,
                password=self.password,
                id="prompt-value",
            )
            with Horizontal(id="actions"):
                yield Button("Save", id="create", variant="primary")
                yield Button("Cancel", id="cancel")

    def on_mount(self) -> None:
        self.query_one("#prompt-value", Input).focus()

    def on_input_submitted(self, event: Input.Submitted) -> None:
        self.action_submit()

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "create":
            self.action_submit()
        elif event.button.id == "cancel":
            self.action_cancel()

    def action_submit(self) -> None:
        self.dismiss(self.query_one("#prompt-value", Input).value.strip())

    def action_cancel(self) -> None:
        self.dismiss(None)


class NoteReaderScreen(Screen[str | None]):
    BINDINGS = [
        Binding("escape", "close", "Back"),
        Binding("ctrl+s", "save", "Save"),
        Binding("e", "focus_editor", "Edit"),
    ]

    def __init__(self, note: NoteItem, text: str) -> None:
        super().__init__()
        self.note = note
        self.initial = text

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        with Vertical(id="reader"):
            yield Label(self.note.title or "Untitled", id="note-form-title")
            yield Static(
                "Ctrl+S saves content to Notion. Esc returns. # / - / - [ ] formatting.",
                classes="muted",
            )
            yield TextArea(self.initial, id="reader-body")
        yield Footer()

    def on_mount(self) -> None:
        self.query_one("#reader-body", TextArea).focus()

    def action_focus_editor(self) -> None:
        self.query_one("#reader-body", TextArea).focus()

    def action_save(self) -> None:
        self.dismiss(self.query_one("#reader-body", TextArea).text)

    def action_close(self) -> None:
        self.dismiss(None)
