"""Tabbed Notion command center."""

from __future__ import annotations

import asyncio

from rich.text import Text
from textual.app import App, ComposeResult
from textual.binding import Binding
from textual.widgets import DataTable, Footer, Header, Input, Static, TabbedContent, TabPane

from lazynotion.browse import open_url
from lazynotion.config import Settings, mask_token, save_settings
from lazynotion.constants import DATE_FILTERS, DEFAULT_STATUS_OPTIONS, NOTE_DATE_FILTERS, TASK_SORTS
from lazynotion.dates import get_date_string
from lazynotion.filters import (
    cycle_choice,
    filter_notes,
    filter_tasks,
    format_para_label,
    para_name,
    postpone_highlight,
    sort_tasks,
    unique_named_options,
)
from lazynotion.models import NoteItem, NotesSchema, ParaItem, StatusConfig, TaskItem
from lazynotion.notion import NotionApiError, NotionClient
from lazynotion.tui.widgets import (
    PICKER_CSS,
    MultiValuePicker,
    NoteFormScreen,
    NoteReaderScreen,
    TaskFormScreen,
    TextPromptScreen,
    ValuePicker,
)


class TabsApp(App[None]):
    TITLE = "lazynotion"
    CSS = PICKER_CSS + """
    Screen { background: #111318; }
    Header { background: #1b1f2a; color: #9db4ff; }
    Footer { background: #1b1f2a; }
    #boot { dock: top; height: auto; padding: 1 2; background: #243056; color: #e8eeff; }
    #boot.hidden { display: none; }
    #search { dock: top; height: 3; display: none; }
    #search.visible { display: block; }
    #status { height: 8; border: round #2a3142; padding: 0 1; color: #d5d9e6; }
    DataTable { height: 1fr; }
    TabbedContent { height: 1fr; }
    """
    BINDINGS = [
        Binding("q", "quit", "Quit"),
        Binding("r", "reload", "Refresh"),
        Binding("n", "new_item", "New"),
        Binding("enter", "edit_item", "Edit"),
        Binding("e", "edit_fields", "Fields"),
        Binding("p", "postpone", "Postpone"),
        Binding("o", "open_notion", "Open"),
        Binding("d", "cycle_date", "Date"),
        Binding("s", "pick_status_filter", "Status"),
        Binding("a", "pick_para_filter", "PARA"),
        Binding("c", "pick_section_filter", "Section"),
        Binding("g", "cycle_sort", "Sort"),
        Binding("t", "test_connection", "Test", show=False),
        Binding("slash", "focus_search", "Filter"),
        Binding("/", "focus_search", "Filter", show=False),
        Binding("escape", "hide_search", "Close filter", show=False),
        Binding("1", "show_tab('tasks')", "Tasks", show=False),
        Binding("2", "show_tab('notes')", "Notes", show=False),
        Binding("3", "show_tab('settings')", "Settings", show=False),
    ]

    def __init__(self, client: NotionClient, settings: Settings | None = None) -> None:
        super().__init__()
        self.client = client
        self.settings = settings or Settings()
        self.tasks: list[TaskItem] = []
        self.notes: list[NoteItem] = []
        self.para_items: list[ParaItem] = []
        self.para_by_id: dict[str, ParaItem] = {}
        self.status_config = StatusConfig(options=list(DEFAULT_STATUS_OPTIONS))
        self.notes_schema = NotesSchema()
        self.filter_text = ""
        self.date_filter = "today"
        self.note_date_filter = "all"
        self.section_filter = ""
        self.para_filter = ""
        self.status_filter: set[str] = set()
        self.sort_mode = "section_asc"
        self.task_rows: list[TaskItem] = []
        self.note_rows: list[NoteItem] = []
        self._loaded = False

    def compose(self) -> ComposeResult:
        yield Header(show_clock=True)
        yield Static("Loading Notion…", id="boot", markup=False)
        yield Input(placeholder="Filter titles", id="search", disabled=True)
        with TabbedContent(id="tabs"):
            with TabPane("Tasks", id="tasks"):
                yield DataTable(id="task-table", cursor_type="row")
            with TabPane("Notes", id="notes"):
                yield DataTable(id="note-table", cursor_type="row")
            with TabPane("Settings", id="settings"):
                yield DataTable(id="settings-table", cursor_type="row")
        yield Static("n new · enter edit · p postpone · o open in Notion", id="status", markup=False)
        yield Footer()

    async def on_mount(self) -> None:
        self.query_one("#task-table", DataTable).add_columns("section", "title", "PARA", "status", "do on", "n")
        self.query_one("#note-table", DataTable).add_columns("name", "PARA", "status", "date")
        settings = self.query_one("#settings-table", DataTable)
        settings.add_columns("option", "value")
        settings.can_focus = True
        for table in self.query(DataTable):
            table.zebra_stripes = True
        self.sub_title = "Loading Notion…"
        await asyncio.sleep(0)
        await self.reload()

    async def reload(self) -> None:
        boot = self.query_one("#boot", Static)
        boot.remove_class("hidden")
        try:
            await self._progress("Testing workspace")
            if self.settings.mock:
                self.sub_title = "demo"
            else:
                info = await self.client.test_connection()
                self.sub_title = info.name
            await self._progress("Fetching PARA")
            try:
                self.para_items = await self.client.fetch_para_instances()
            except NotionApiError as exc:
                self.para_items = []
                self.notify(str(exc), severity="warning")
            self.para_by_id = {item.id: item for item in self.para_items}
            await self._progress("Fetching tasks")
            try:
                self.tasks, self.status_config = await self.client.fetch_all_tasks()
            except NotionApiError as exc:
                self.tasks = []
                self.notify(str(exc), severity="warning")
            if self.settings.notes_database_id or self.settings.mock:
                await self._progress("Fetching notes")
                try:
                    self.notes, self.notes_schema = await self.client.fetch_notes()
                except NotionApiError as exc:
                    self.notes = []
                    self.notify(str(exc), severity="warning")
            self._loaded = True
            self._fill()
        except NotionApiError as exc:
            self._fail(str(exc))
        finally:
            boot.add_class("hidden")

    async def _progress(self, message: str) -> None:
        self.query_one("#boot", Static).update(f"Loading Notion\n{message}")
        self.query_one("#status", Static).update(message)
        await asyncio.sleep(0)

    def _fail(self, message: str) -> None:
        self.query_one("#status", Static).update(message)
        self.notify(message, severity="error")

    def _active_tab(self) -> str:
        return self.query_one("#tabs", TabbedContent).active

    def action_show_tab(self, tab: str) -> None:
        self.query_one("#tabs", TabbedContent).active = tab
        self._fill_status()

    def _fill(self) -> None:
        self._fill_tasks()
        self._fill_notes()
        self._fill_settings()
        self._fill_status()

    def _fill_status(self) -> None:
        tab = self._active_tab()
        if tab == "notes":
            para = format_para_label(self.para_by_id[self.para_filter]) if self.para_filter in self.para_by_id else "all PARA"
            text = (
                f"Notes  date={self.note_date_filter}  PARA={para}  "
                f"{len(self.note_rows)}/{len(self.notes)}  n new  enter open"
            )
        elif tab == "settings":
            mode = "demo" if self.settings.mock else "live"
            text = f"Settings  {mode}  token={mask_token(self.settings.token)}  enter to edit  t test"
        else:
            statuses = ",".join(sorted(self.status_filter)) if self.status_filter else "all"
            para = format_para_label(self.para_by_id[self.para_filter]) if self.para_filter in self.para_by_id else "all PARA"
            section = self.section_filter or "all sections"
            text = (
                f"Tasks  {self.date_filter}  {section}  {statuses}  {para}  sort={self.sort_mode}  "
                f"{len(self.task_rows)}/{len(self.tasks)}"
            )
        self.query_one("#status", Static).update(text)

    def _fill_tasks(self) -> None:
        table = self.query_one("#task-table", DataTable)
        cursor = table.cursor_row
        table.clear()
        rows = sort_tasks(
            filter_tasks(
                self.tasks,
                date_mode=self.date_filter,
                section=self.section_filter,
                statuses=self.status_filter,
                para_id=self.para_filter,
                query=self.filter_text,
            ),
            self.sort_mode,
            self.para_by_id,
        )
        self.task_rows = rows
        for task in rows:
            title = Text(task.title)
            highlight = postpone_highlight(task.counter)
            if highlight == "alert":
                title.stylize("bold red")
            elif highlight == "warn":
                title.stylize("bold yellow")
            table.add_row(
                task.section_day or "-",
                title,
                para_name(self.para_by_id, task.para_relation_ids) or "-",
                task.status or "-",
                (task.do_on or "")[:10],
                str(task.counter or 0),
                key=task.id,
            )
        if rows and 0 <= cursor < len(rows):
            table.move_cursor(row=cursor)

    def _fill_notes(self) -> None:
        table = self.query_one("#note-table", DataTable)
        cursor = table.cursor_row
        table.clear()
        rows = filter_notes(
            self.notes,
            date_mode=self.note_date_filter,
            para_id=self.para_filter,
            query=self.filter_text,
        )
        self.note_rows = rows
        for note in rows:
            table.add_row(
                note.title,
                para_name(self.para_by_id, note.para_relation_ids) or "-",
                note.status or "-",
                (note.date or "")[:10],
                key=note.id,
            )
        if rows and 0 <= cursor < len(rows):
            table.move_cursor(row=cursor)

    def _fill_settings(self) -> None:
        table = self.query_one("#settings-table", DataTable)
        table.clear()
        rows = [
            ("mode", "demo" if self.settings.mock else "live"),
            ("token", mask_token(self.settings.token)),
            ("task_database_id", self.settings.task_database_id or "(not set)"),
            ("para_database_id", self.settings.para_database_id or "(not set)"),
            ("notes_database_id", self.settings.notes_database_id or "(not set)"),
            ("test_connection", "enter to call users/me"),
        ]
        for option, value in rows:
            table.add_row(option, value, key=option)

    async def action_reload(self) -> None:
        await self.reload()

    def action_focus_search(self) -> None:
        search = self.query_one("#search", Input)
        search.disabled = False
        search.add_class("visible")
        search.focus()

    def action_hide_search(self) -> None:
        search = self.query_one("#search", Input)
        search.remove_class("visible")
        search.blur()

    def on_input_changed(self, event: Input.Changed) -> None:
        if event.input.id != "search":
            return
        self.filter_text = event.value
        self._fill()

    def on_tabbed_content_tab_activated(self, event: TabbedContent.TabActivated) -> None:
        self._fill_status()

    def _selected_task(self) -> TaskItem | None:
        table = self.query_one("#task-table", DataTable)
        if not self.task_rows or table.cursor_row >= len(self.task_rows):
            return None
        return self.task_rows[table.cursor_row]

    def _selected_note(self) -> NoteItem | None:
        table = self.query_one("#note-table", DataTable)
        if not self.note_rows or table.cursor_row >= len(self.note_rows):
            return None
        return self.note_rows[table.cursor_row]

    async def action_new_item(self) -> None:
        tab = self._active_tab()
        if tab == "notes":
            await self._new_note()
        elif tab == "tasks":
            await self._new_task()

    async def _new_task(self) -> None:
        statuses = unique_named_options(self.status_config.options)
        draft = await self.push_screen_wait(
            TaskFormScreen(heading="New task", para_items=self.para_items, statuses=statuses)
        )
        if draft is None:
            return
        try:
            await self.client.create_task(
                title=draft.title,
                section_day=draft.section_day,
                para_relation_id=draft.para_relation_id,
                due_date=draft.due_date,
                status_name=draft.status,
            )
            self.notify("Task created.")
            await self.reload()
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")

    async def _new_note(self) -> None:
        if not self.settings.mock and not self.settings.notes_database_id:
            self.notify("Set notes database ID in Settings.", severity="error")
            return
        statuses = unique_named_options(self.notes_schema.status_options)
        draft = await self.push_screen_wait(
            NoteFormScreen(
                heading="New journal note",
                para_items=self.para_items,
                statuses=statuses,
                date_editable=self.notes_schema.date_type == "date",
                include_body=True,
            )
        )
        if draft is None:
            return
        try:
            created = await self.client.create_note(
                title=draft.title,
                para_relation_id=draft.para_relation_id,
                status_name=draft.status,
                date=draft.date if self.notes_schema.date_type == "date" else get_date_string(),
            )
            if draft.body.strip():
                await self.client.replace_note_content(created.id, draft.body)
            self.notify("Note created.")
            await self.reload()
            await self._open_note(created)
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")

    async def action_edit_item(self) -> None:
        tab = self._active_tab()
        if tab == "settings":
            await self._edit_setting()
            return
        if tab == "notes":
            note = self._selected_note()
            if note:
                await self._open_note(note)
            return
        await self.action_edit_fields()

    async def action_edit_fields(self) -> None:
        tab = self._active_tab()
        if tab == "notes":
            await self._edit_note_fields()
            return
        if tab != "tasks":
            return
        task = self._selected_task()
        if not task:
            return
        statuses = unique_named_options(self.status_config.options + [task.status])
        draft = await self.push_screen_wait(
            TaskFormScreen(heading="Edit task", para_items=self.para_items, statuses=statuses, task=task)
        )
        if draft is None:
            return
        try:
            await self.client.update_task_fields(
                task.id,
                title=draft.title,
                section_day=draft.section_day,
                para_relation_id=draft.para_relation_id,
                status_name=draft.status,
                due_date=draft.due_date,
            )
            self.notify("Task updated.")
            await self.reload()
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")

    async def _edit_note_fields(self) -> None:
        note = self._selected_note()
        if not note:
            return
        statuses = unique_named_options(self.notes_schema.status_options + [note.status])
        draft = await self.push_screen_wait(
            NoteFormScreen(
                heading="Edit note",
                para_items=self.para_items,
                statuses=statuses,
                note=note,
                date_editable=self.notes_schema.date_type == "date",
            )
        )
        if draft is None:
            return
        try:
            await self.client.update_note_fields(
                note.id,
                title=draft.title,
                para_relation_id=draft.para_relation_id,
                status_name=draft.status,
                date=draft.date,
            )
            self.notify("Note updated.")
            await self.reload()
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")

    async def _open_note(self, note: NoteItem) -> None:
        try:
            _, text = await self.client.fetch_note_content(note.id)
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")
            return
        result = await self.push_screen_wait(NoteReaderScreen(note, text))
        if result is None:
            return
        try:
            await self.client.replace_note_content(note.id, result)
            self.notify("Note content saved.")
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")

    async def action_postpone(self) -> None:
        if self._active_tab() != "tasks":
            return
        task = self._selected_task()
        if not task:
            return
        try:
            await self.client.postpone_task(task.id, due_date=task.do_on, counter=task.counter)
            self.notify("Task postponed by 1 day.")
            await self.reload()
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")

    def action_open_notion(self) -> None:
        tab = self._active_tab()
        url = ""
        if tab == "notes":
            note = self._selected_note()
            url = note.url if note else ""
        elif tab == "tasks":
            task = self._selected_task()
            url = task.url if task else ""
        if not url:
            self.notify("No Notion URL on this row.", severity="warning")
            return
        open_url(url)

    def action_cycle_date(self) -> None:
        if self._active_tab() == "notes":
            self.note_date_filter = cycle_choice(self.note_date_filter, NOTE_DATE_FILTERS)
        else:
            self.date_filter = cycle_choice(self.date_filter, DATE_FILTERS)
        self._fill()

    def action_cycle_sort(self) -> None:
        if self._active_tab() != "tasks":
            return
        self.sort_mode = cycle_choice(self.sort_mode, TASK_SORTS)
        self._fill()

    async def action_pick_section_filter(self) -> None:
        if self._active_tab() != "tasks":
            return
        sections = ["(all sections)"] + sorted({task.section_day for task in self.tasks if task.section_day})
        picked = await self.push_screen_wait(ValuePicker("Section day", "Filter tasks by Sekcja dnia.", sections, selected=self.section_filter or "(all sections)"))
        if picked is None:
            return
        self.section_filter = "" if picked == "(all sections)" else picked
        self._fill()

    async def action_pick_para_filter(self) -> None:
        labels = ["(all PARA)"] + [format_para_label(item) for item in self.para_items]
        current = format_para_label(self.para_by_id[self.para_filter]) if self.para_filter in self.para_by_id else "(all PARA)"
        picked = await self.push_screen_wait(ValuePicker("PARA", "Filter by PARA relation.", labels, selected=current))
        if picked is None:
            return
        if picked == "(all PARA)":
            self.para_filter = ""
        else:
            match = next((item for item in self.para_items if format_para_label(item) == picked), None)
            self.para_filter = match.id if match else ""
        self._fill()

    async def action_pick_status_filter(self) -> None:
        if self._active_tab() != "tasks":
            return
        options = unique_named_options(self.status_config.options + [task.status for task in self.tasks])
        picked = await self.push_screen_wait(MultiValuePicker("Statuses", options, self.status_filter))
        if picked is None:
            return
        self.status_filter = picked
        self._fill()

    async def action_test_connection(self) -> None:
        try:
            info = await self.client.test_connection()
            self.notify(f"Connection successful: {info.name}")
        except NotionApiError as exc:
            self.notify(str(exc), severity="error")

    async def _edit_setting(self) -> None:
        table = self.query_one("#settings-table", DataTable)
        if table.row_count == 0:
            return
        key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
        option = str(key.value if hasattr(key, "value") else key)
        if option == "test_connection":
            await self.action_test_connection()
            return
        if option == "mode":
            self.settings.mock = not self.settings.mock
            save_settings(self.settings)
            self.notify("Restart lazynotion to apply mode, or press r after saving token/IDs.")
            self._fill_settings()
            return
        if option == "token":
            value = await self.push_screen_wait(TextPromptScreen("Notion API token", placeholder="secret_... / ntn_...", password=True))
            if value is None:
                return
            self.settings.token = value
            save_settings(self.settings, persist_token=True)
            self.notify("Token saved to ~/.config/lazynotion/secrets.toml")
            return
        field_map = {
            "task_database_id": "task_database_id",
            "para_database_id": "para_database_id",
            "notes_database_id": "notes_database_id",
        }
        attr = field_map.get(option)
        if not attr:
            return
        current = getattr(self.settings, attr)
        value = await self.push_screen_wait(TextPromptScreen(option.replace("_", " "), value=current))
        if value is None:
            return
        setattr(self.settings, attr, value)
        save_settings(self.settings)
        self.notify("Settings saved.")
        self._fill_settings()
