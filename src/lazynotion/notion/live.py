from __future__ import annotations

import asyncio
from typing import Any

import httpx

from lazynotion.config import Settings
from lazynotion.constants import NOTION_BASE_URL, NOTION_VERSION
from lazynotion.dates import get_date_string, next_postpone_state
from lazynotion.models import ConnectionInfo, NoteBlock, NoteItem, NotesSchema, ParaItem, StatusConfig, TaskItem
from lazynotion.notion.base import NotionClient
from lazynotion.notion.mapping import (
    SKIP_CHILDREN,
    assign_status_property,
    blocks_to_editable_text,
    build_section_day_select_options,
    extract_status_config,
    map_block,
    map_note_item,
    map_para_item,
    map_task_item,
    parse_notes_schema,
    section_day_colors_need_update,
    text_to_notion_blocks,
)


class NotionApiError(RuntimeError):
    pass


class LiveNotionClient(NotionClient):
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._http = httpx.AsyncClient(timeout=30.0)

    async def aclose(self) -> None:
        await self._http.aclose()

    async def _request(self, method: str, path: str, *, json: dict[str, Any] | None = None, attempt: int = 0) -> Any:
        token = self.settings.token
        if not token:
            raise NotionApiError("Token is missing. Save your Notion token first.")
        response = await self._http.request(
            method,
            f"{NOTION_BASE_URL}{path}",
            headers={
                "Authorization": f"Bearer {token}",
                "Notion-Version": NOTION_VERSION,
                "Content-Type": "application/json",
            },
            json=json,
        )
        try:
            data = response.json() if response.content else {}
        except ValueError as exc:
            raise NotionApiError("Notion API returned non-JSON response.") from exc
        if not response.is_success:
            message = data.get("message") or f"Notion API error ({response.status_code})."
            if response.status_code == 400:
                message = (
                    "Database schema mismatch (HTTP 400). Check property names. "
                    "Tasks expect Name, Do on, Sekcja dnia, PARA, Status. "
                    "Notes need a title property and optional PARA relation."
                )
            elif response.status_code in {401, 403}:
                message = "Unauthorized token. Check token and workspace access."
            elif response.status_code == 404:
                message = "Database not found or not shared with integration."
            elif response.status_code == 429:
                if attempt < 4:
                    await asyncio.sleep(0.4 * (attempt + 1))
                    return await self._request(method, path, json=json, attempt=attempt + 1)
                message = "Rate limited by Notion. Wait and retry."
            raise NotionApiError(message)
        return data

    async def _query_all(self, database_id: str, body: dict[str, Any]) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        payload = dict(body)
        payload.setdefault("page_size", 100)
        while True:
            data = await self._request("POST", f"/databases/{database_id}/query", json=payload)
            results.extend(data.get("results") or [])
            if not data.get("has_more"):
                break
            payload["start_cursor"] = data.get("next_cursor")
        return results

    async def test_connection(self) -> ConnectionInfo:
        me = await self._request("GET", "/users/me")
        name = me.get("name") or ((me.get("bot") or {}).get("owner") or {}).get("user", {}).get("name") or "unknown"
        return ConnectionInfo(id=me.get("id") or "", name=name)

    async def fetch_para_instances(self) -> list[ParaItem]:
        database_id = self.settings.para_database_id
        if not database_id:
            raise NotionApiError("PARA database ID missing. Save it in Settings.")
        rows = await self._query_all(database_id, {})
        items = [map_para_item(row) for row in rows]
        unique: dict[str, ParaItem] = {}
        for item in items:
            if item.id and item.title.strip():
                unique[item.id] = ParaItem(id=item.id, title=item.title.strip(), icon=item.icon, url=item.url)
        return list(unique.values())

    async def _get_database(self, database_id: str) -> dict[str, Any]:
        return await self._request("GET", f"/databases/{database_id}")

    async def _status_config(self, database_id: str) -> StatusConfig:
        payload = await self._get_database(database_id)
        return extract_status_config(payload.get("properties") or {})

    async def _ensure_section_day_option_colors(self, database_id: str, database: dict[str, Any]) -> None:
        property_ = (database.get("properties") or {}).get("Sekcja dnia") or {}
        if property_.get("type") != "select":
            return
        existing = (property_.get("select") or {}).get("options") or []
        if not section_day_colors_need_update(existing):
            return
        try:
            await self._request(
                "PATCH",
                f"/databases/{database_id}",
                json={"properties": {"Sekcja dnia": {"select": {"options": build_section_day_select_options(existing)}}}},
            )
        except NotionApiError:
            return

    def _require_task_db(self) -> str:
        database_id = self.settings.task_database_id
        if not database_id:
            raise NotionApiError("Task database ID missing. Open Settings and save it.")
        return database_id

    def _require_notes_db(self) -> str:
        database_id = self.settings.notes_database_id
        if not database_id:
            raise NotionApiError("Notes database ID missing. Open Settings and save it.")
        return database_id

    async def fetch_all_tasks(self) -> tuple[list[TaskItem], StatusConfig]:
        database_id = self._require_task_db()
        database = await self._get_database(database_id)
        status_config = extract_status_config(database.get("properties") or {})
        await self._ensure_section_day_option_colors(database_id, database)
        rows = await self._query_all(
            database_id,
            {"sorts": [{"property": "Do on", "direction": "ascending"}]},
        )
        return [map_task_item(row, status_config) for row in rows], status_config

    async def create_task(
        self,
        *,
        title: str,
        section_day: str = "",
        para_relation_id: str = "",
        due_date: str = "",
        status_name: str = "",
    ) -> TaskItem:
        database_id = self._require_task_db()
        cleaned = title.strip()
        if not cleaned:
            raise NotionApiError("Task title is required.")
        due = due_date.strip() or get_date_string()
        status = status_name.strip() or "Not started"
        properties: dict[str, Any] = {"Name": {"title": [{"text": {"content": cleaned}}]}}
        if due:
            properties["Do on"] = {"date": {"start": due}}
        if section_day.strip():
            properties["Sekcja dnia"] = {"select": {"name": section_day.strip()}}
        if para_relation_id.strip():
            properties["PARA"] = {"relation": [{"id": para_relation_id.strip()}]}
        if status:
            assign_status_property(properties, await self._status_config(database_id), status)
        payload = await self._request("POST", "/pages", json={"parent": {"database_id": database_id}, "properties": properties})
        items, _ = await self.fetch_all_tasks()
        return next((item for item in items if item.id == payload["id"]), TaskItem(id=payload["id"], title=cleaned, url=payload.get("url") or "", do_on=due, status=status))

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
        database_id = self._require_task_db()
        if not page_id:
            raise NotionApiError("Task ID is required.")
        cleaned = title.strip()
        if not cleaned:
            raise NotionApiError("Task title is required.")
        properties: dict[str, Any] = {
            "Name": {"title": [{"text": {"content": cleaned}}]},
            "Sekcja dnia": {"select": {"name": section_day.strip()} if section_day.strip() else None},
            "PARA": {"relation": [{"id": para_relation_id.strip()}] if para_relation_id.strip() else []},
            "Do on": {"date": {"start": due_date.strip()} if due_date.strip() else None},
        }
        if status_name.strip():
            assign_status_property(properties, await self._status_config(database_id), status_name.strip())
        payload = await self._request("PATCH", f"/pages/{page_id}", json={"properties": properties})
        return TaskItem(id=payload["id"], title=cleaned, url=payload.get("url") or "", section_day=section_day, status=status_name, do_on=due_date, para_relation_ids=[para_relation_id] if para_relation_id else [])

    async def postpone_task(self, page_id: str, *, due_date: str, counter: int) -> tuple[str, int]:
        self._require_task_db()
        if not page_id:
            raise NotionApiError("Task ID is required.")
        next_due, next_counter = next_postpone_state(due_date, counter)
        await self._request(
            "PATCH",
            f"/pages/{page_id}",
            json={"properties": {"Do on": {"date": {"start": next_due}}, "Counter": {"number": next_counter}}},
        )
        return next_due, next_counter

    async def fetch_notes(self) -> tuple[list[NoteItem], NotesSchema]:
        database_id = self._require_notes_db()
        database = await self._get_database(database_id)
        schema = parse_notes_schema(database.get("properties") or {})
        sorts = (
            [{"property": schema.date_property, "direction": "descending"}]
            if schema.date_type == "date" and schema.date_property
            else [{"timestamp": "created_time", "direction": "descending"}]
        )
        rows = await self._query_all(database_id, {"sorts": sorts})
        return [map_note_item(row, schema) for row in rows], schema

    async def create_note(
        self,
        *,
        title: str,
        para_relation_id: str = "",
        status_name: str = "",
        date: str = "",
    ) -> NoteItem:
        database_id = self._require_notes_db()
        cleaned = title.strip()
        if not cleaned:
            raise NotionApiError("Note title is required.")
        database = await self._get_database(database_id)
        schema = parse_notes_schema(database.get("properties") or {})
        properties: dict[str, Any] = {schema.title_property: {"title": [{"text": {"content": cleaned}}]}}
        if schema.para_property and para_relation_id.strip():
            properties[schema.para_property] = {"relation": [{"id": para_relation_id.strip()}]}
        assign_status_property(properties, schema, status_name)
        if schema.date_type == "date" and schema.date_property:
            properties[schema.date_property] = {"date": {"start": date} if date else None}
        payload = await self._request("POST", "/pages", json={"parent": {"database_id": database_id}, "properties": properties})
        return NoteItem(
            id=payload["id"],
            title=cleaned,
            url=payload.get("url") or "",
            para_relation_ids=[para_relation_id] if para_relation_id else [],
            status=status_name,
            date=date,
        )

    async def update_note_fields(
        self,
        page_id: str,
        *,
        title: str,
        para_relation_id: str = "",
        status_name: str = "",
        date: str = "",
    ) -> NoteItem:
        database_id = self._require_notes_db()
        if not page_id:
            raise NotionApiError("Note ID is required.")
        cleaned = title.strip()
        if not cleaned:
            raise NotionApiError("Note title is required.")
        database = await self._get_database(database_id)
        schema = parse_notes_schema(database.get("properties") or {})
        properties: dict[str, Any] = {schema.title_property: {"title": [{"text": {"content": cleaned}}]}}
        if schema.para_property:
            properties[schema.para_property] = {"relation": [{"id": para_relation_id}] if para_relation_id else []}
        assign_status_property(properties, schema, status_name)
        if schema.date_type == "date" and schema.date_property:
            properties[schema.date_property] = {"date": {"start": date} if date else None}
        payload = await self._request("PATCH", f"/pages/{page_id}", json={"properties": properties})
        return NoteItem(id=payload["id"], title=cleaned, url=payload.get("url") or "", para_relation_ids=[para_relation_id] if para_relation_id else [], status=status_name, date=date)

    async def _list_child_blocks(self, block_id: str, max_results: int = 10**9) -> list[dict[str, Any]]:
        results: list[dict[str, Any]] = []
        cursor = ""
        while True:
            query = f"page_size=100"
            if cursor:
                query += f"&start_cursor={cursor}"
            payload = await self._request("GET", f"/blocks/{block_id}/children?{query}")
            results.extend(payload.get("results") or [])
            cursor = payload.get("next_cursor") or "" if payload.get("has_more") else ""
            if not cursor or len(results) >= max_results:
                break
        return results

    async def _fetch_block_children(self, block_id: str, depth: int = 0) -> list[NoteBlock]:
        if not block_id or depth > 4:
            return []
        items: list[NoteBlock] = []
        for block in await self._list_child_blocks(block_id, 250):
            mapped = map_block(block)
            if block.get("has_children") and block.get("type") not in SKIP_CHILDREN:
                mapped.children = await self._fetch_block_children(block["id"], depth + 1)
            items.append(mapped)
        return items

    async def fetch_note_content(self, page_id: str) -> tuple[list[NoteBlock], str]:
        if not page_id:
            raise NotionApiError("Note ID is required.")
        blocks = await self._fetch_block_children(page_id, 0)
        return blocks, blocks_to_editable_text(blocks)

    async def replace_note_content(self, page_id: str, text: str) -> tuple[list[NoteBlock], str]:
        if not page_id:
            raise NotionApiError("Note ID is required.")
        children = text_to_notion_blocks(text)
        existing = await self._list_child_blocks(page_id)
        for block in existing:
            if block.get("id"):
                await self._request("DELETE", f"/blocks/{block['id']}")
        for index in range(0, len(children), 100):
            chunk = children[index : index + 100]
            await self._request("PATCH", f"/blocks/{page_id}/children", json={"children": chunk})
        return await self.fetch_note_content(page_id)
