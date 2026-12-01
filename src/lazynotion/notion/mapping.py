from __future__ import annotations

import re
from typing import Any

from lazynotion.constants import SECTION_DAY_NOTION_COLORS
from lazynotion.models import NoteBlock, NoteItem, NotesSchema, ParaItem, StatusConfig, TaskItem


def extract_title(item: dict[str, Any]) -> str:
    if not item:
        return "Untitled"
    if item.get("object") == "page":
        title_prop = next(
            (prop for prop in (item.get("properties") or {}).values() if prop.get("type") == "title"),
            None,
        )
        title = "".join(part.get("plain_text", "") for part in (title_prop or {}).get("title") or []).strip()
        return title or "Untitled page"
    if item.get("object") == "database":
        title = "".join(part.get("plain_text", "") for part in item.get("title") or []).strip()
        return title or "Untitled database"
    return item.get("name") or "Untitled"


def extract_icon_label(icon: dict[str, Any] | None) -> str:
    if not icon:
        return ""
    if icon.get("type") == "emoji":
        return icon.get("emoji") or ""
    if icon.get("type") in {"external", "file"}:
        return "🔗"
    return ""


def find_title_from_properties(properties: dict[str, Any]) -> str:
    title_prop = next((prop for prop in (properties or {}).values() if prop.get("type") == "title"), None)
    title = "".join(part.get("plain_text", "") for part in (title_prop or {}).get("title") or []).strip()
    return title or "Untitled"


def pick_text_property(properties: dict[str, Any], key: str) -> str:
    prop = (properties or {}).get(key) or {}
    kind = prop.get("type")
    if kind == "select":
        return ((prop.get("select") or {}).get("name")) or ""
    if kind == "rich_text":
        return "".join(part.get("plain_text", "") for part in prop.get("rich_text") or [])
    if kind == "title":
        return "".join(part.get("plain_text", "") for part in prop.get("title") or "")
    return ""


def pick_number_property(properties: dict[str, Any], key: str) -> int:
    prop = (properties or {}).get(key) or {}
    if prop.get("type") == "number" and isinstance(prop.get("number"), (int, float)):
        return int(prop["number"])
    formula = prop.get("formula") or {}
    if prop.get("type") == "formula" and formula.get("type") == "number" and isinstance(formula.get("number"), (int, float)):
        return int(formula["number"])
    return 0


def find_number_property_name(properties: dict[str, Any], preferred: str, pattern: re.Pattern[str]) -> str:
    current = (properties or {}).get(preferred) or {}
    if current.get("type") in {"number", "formula"}:
        return preferred
    for name, prop in (properties or {}).items():
        if prop.get("type") == "number" and pattern.search(name):
            return name
    return ""


def pick_counter_value(properties: dict[str, Any]) -> int:
    key = find_number_property_name(properties, "Counter", re.compile("counter", re.I))
    return pick_number_property(properties, key) if key else 0


def pick_date_property(properties: dict[str, Any], key: str) -> str:
    prop = (properties or {}).get(key) or {}
    if prop.get("type") != "date":
        return ""
    return ((prop.get("date") or {}).get("start")) or ""


def pick_relation_ids(properties: dict[str, Any], key: str) -> list[str]:
    prop = (properties or {}).get(key) or {}
    if prop.get("type") != "relation":
        return []
    return [item["id"] for item in prop.get("relation") or [] if item.get("id")]


def pick_status_property(properties: dict[str, Any], key: str) -> str:
    prop = (properties or {}).get(key) or {}
    if prop.get("type") == "status":
        return ((prop.get("status") or {}).get("name")) or ""
    if prop.get("type") == "select":
        return ((prop.get("select") or {}).get("name")) or ""
    return ""


def extract_status_config(properties: dict[str, Any]) -> StatusConfig:
    props = properties or {}
    direct = props.get("Status") or {}
    if direct.get("type") == "status":
        return StatusConfig(
            property_name="Status",
            property_type="status",
            options=[opt["name"] for opt in (direct.get("status") or {}).get("options") or [] if opt.get("name")],
        )
    if direct.get("type") == "select":
        return StatusConfig(
            property_name="Status",
            property_type="select",
            options=[opt["name"] for opt in (direct.get("select") or {}).get("options") or [] if opt.get("name")],
        )
    for name, prop in props.items():
        if prop.get("type") == "status":
            return StatusConfig(
                property_name=name,
                property_type="status",
                options=[opt["name"] for opt in (prop.get("status") or {}).get("options") or [] if opt.get("name")],
            )
    for name, prop in props.items():
        if prop.get("type") == "select" and re.search("status", name, re.I):
            return StatusConfig(
                property_name=name,
                property_type="select",
                options=[opt["name"] for opt in (prop.get("select") or {}).get("options") or [] if opt.get("name")],
            )
    return StatusConfig()


def assign_status_property(properties: dict[str, Any], status_config: StatusConfig | NotesSchema, status_name: str | None) -> None:
    value = (status_name or "").strip()
    if isinstance(status_config, NotesSchema):
        property_name = status_config.status_property
        property_type = status_config.status_type
    else:
        property_name = status_config.property_name
        property_type = status_config.property_type
    if not value or not property_name:
        return
    if property_type == "select":
        properties[property_name] = {"select": {"name": value}}
        return
    properties[property_name] = {"status": {"name": value}}


def map_task_item(row: dict[str, Any], status_config: StatusConfig) -> TaskItem:
    properties = row.get("properties") or {}
    return TaskItem(
        id=row["id"],
        title=find_title_from_properties(properties),
        section_day=pick_text_property(properties, "Sekcja dnia"),
        para_relation_ids=pick_relation_ids(properties, "PARA"),
        status=pick_status_property(properties, status_config.property_name),
        do_on=pick_date_property(properties, "Do on"),
        counter=pick_counter_value(properties),
        url=row.get("url") or "",
    )


def parse_notes_schema(properties: dict[str, Any]) -> NotesSchema:
    props = properties or {}
    entries = list(props.items())
    title_entry = next((item for item in entries if item[1].get("type") == "title"), None)
    para_entry = next(
        (item for item in entries if item[1].get("type") == "relation" and item[0] == "PARA"),
        next((item for item in entries if item[1].get("type") == "relation" and re.search("para", item[0], re.I)), None),
    )
    date_entry = next((item for item in entries if item[0] == "Date Created"), None)
    if date_entry is None:
        date_entry = next((item for item in entries if item[1].get("type") == "date"), None)
    if date_entry is None:
        date_entry = next((item for item in entries if item[1].get("type") == "created_time"), None)
    status_config = extract_status_config(props)
    return NotesSchema(
        title_property=title_entry[0] if title_entry else "Name",
        para_property=para_entry[0] if para_entry else "PARA",
        date_property=date_entry[0] if date_entry else "Date Created",
        date_type=(date_entry[1].get("type") if date_entry else "date") or "date",
        status_property=status_config.property_name,
        status_type=status_config.property_type,
        status_options=status_config.options,
    )


def pick_date_like_property(properties: dict[str, Any], key: str) -> str:
    prop = (properties or {}).get(key) or {}
    kind = prop.get("type")
    if kind == "date":
        return ((prop.get("date") or {}).get("start")) or ""
    if kind == "created_time":
        return prop.get("created_time") or ""
    if kind == "last_edited_time":
        return prop.get("last_edited_time") or ""
    return ""


def map_note_item(row: dict[str, Any], schema: NotesSchema) -> NoteItem:
    properties = row.get("properties") or {}
    return NoteItem(
        id=row["id"],
        title=find_title_from_properties(properties),
        para_relation_ids=pick_relation_ids(properties, schema.para_property) if schema.para_property else [],
        status=pick_status_property(properties, schema.status_property),
        date=pick_date_like_property(properties, schema.date_property) or row.get("created_time") or "",
        url=row.get("url") or "",
    )


def map_para_item(row: dict[str, Any]) -> ParaItem:
    properties = row.get("properties") or {}
    return ParaItem(
        id=row["id"],
        title=find_title_from_properties(properties),
        icon=extract_icon_label(row.get("icon")),
        url=row.get("url") or "",
    )


def build_section_day_select_options(existing_options: list[dict[str, Any]]) -> list[dict[str, Any]]:
    leftover = {option["name"]: option for option in existing_options}
    options: list[dict[str, Any]] = []
    for name, color in SECTION_DAY_NOTION_COLORS.items():
        current = leftover.pop(name, None)
        if current and current.get("id"):
            options.append({"id": current["id"], "name": name, "color": color})
        else:
            options.append({"name": name, "color": color})
    for current in leftover.values():
        options.append({
            "id": current.get("id"),
            "name": current.get("name"),
            "color": current.get("color") or "default",
        })
    return options


def section_day_colors_need_update(existing_options: list[dict[str, Any]]) -> bool:
    by_name = {option["name"]: option for option in existing_options}
    return any(by_name.get(name) is None or by_name[name].get("color") != color for name, color in SECTION_DAY_NOTION_COLORS.items())


def extract_rich_text(rich_text: list[dict[str, Any]] | None) -> str:
    return "".join(part.get("plain_text") or "" for part in (rich_text or []))


def map_block(block: dict[str, Any]) -> NoteBlock:
    kind = block.get("type") or "unsupported"
    data = block.get(kind) or {}
    item = NoteBlock(
        id=block.get("id") or "",
        type=kind,
        text=extract_rich_text(data.get("rich_text") or data.get("title") or data.get("caption")),
        checked=bool(data.get("checked")),
        language=data.get("language") or "",
        url=data.get("url") or (data.get("external") or {}).get("url") or (data.get("file") or {}).get("url") or "",
        cells=[extract_rich_text(cell) for cell in data["cells"]] if isinstance(data.get("cells"), list) else [],
    )
    if kind == "child_page":
        item.text = data.get("title") or item.text or "Child page"
    if kind == "child_database":
        item.text = data.get("title") or "Linked database"
    if kind == "equation":
        item.text = data.get("expression") or item.text
    if kind in {"bookmark", "embed", "link_preview"}:
        item.text = item.text or item.url or kind
    if kind == "image" and not item.text:
        item.text = "Image"
    return item


SKIP_CHILDREN = {
    "child_page",
    "child_database",
    "link_to_page",
    "unsupported",
    "image",
    "video",
    "file",
    "pdf",
    "bookmark",
    "embed",
    "link_preview",
}


def blocks_to_editable_text(blocks: list[NoteBlock]) -> str:
    lines: list[str] = []

    def walk(block: NoteBlock) -> None:
        kind = block.type
        text = block.text or ""
        if kind == "table":
            for row in block.children:
                lines.append(" | ".join(row.cells or []))
            return
        if kind == "code":
            lines.append("```")
            if text:
                lines.append(text)
            lines.append("```")
            return
        if kind == "divider":
            lines.append("---")
        elif kind == "heading_1":
            lines.append(f"# {text}")
        elif kind == "heading_2":
            lines.append(f"## {text}")
        elif kind == "heading_3":
            lines.append(f"### {text}")
        elif kind == "bulleted_list_item":
            lines.append(f"- {text}")
        elif kind == "numbered_list_item":
            lines.append(f"1. {text}")
        elif kind == "to_do":
            lines.append(f"- [{'x' if block.checked else ' '}] {text}")
        elif kind in {"quote", "callout"}:
            quote_lines = text.split("\n") if text else [""]
            for line in quote_lines:
                lines.append(f"> {line}")
        elif "\n" in text:
            lines.extend(text.split("\n"))
        else:
            lines.append(text)
        for child in block.children:
            walk(child)

    for block in blocks:
        walk(block)
    return "\n".join(lines)


def to_rich_text(content: str | None) -> list[dict[str, Any]]:
    value = content or ""
    if not value:
        return []
    return [{"type": "text", "text": {"content": value[index : index + 2000]}} for index in range(0, len(value), 2000)]


def make_block(kind: str, text: str = "", extra: dict[str, Any] | None = None) -> dict[str, Any]:
    if kind == "divider":
        return {"type": "divider", "divider": {}}
    if kind == "code":
        return {"type": "code", "code": {"rich_text": to_rich_text(text), "language": "plain text"}}
    payload = {"rich_text": to_rich_text(text), **(extra or {})}
    return {"type": kind, kind: payload}


def text_to_notion_blocks(text: str | None) -> list[dict[str, Any]]:
    lines = str(text or "").replace("\r\n", "\n").split("\n")
    blocks: list[dict[str, Any]] = []
    index = 0
    while index < len(lines):
        line = lines[index]
        if line.strip().startswith("```"):
            code_lines: list[str] = []
            index += 1
            while index < len(lines) and not lines[index].strip().startswith("```"):
                code_lines.append(lines[index])
                index += 1
            blocks.append(make_block("code", "\n".join(code_lines)))
            index += 1
            continue
        if line.strip() == "---":
            blocks.append(make_block("divider"))
        elif line.startswith("### "):
            blocks.append(make_block("heading_3", line[4:]))
        elif line.startswith("## "):
            blocks.append(make_block("heading_2", line[3:]))
        elif line.startswith("# "):
            blocks.append(make_block("heading_1", line[2:]))
        elif re.match(r"^- \[[xX]\](?: |$)", line):
            blocks.append(make_block("to_do", re.sub(r"^- \[[xX]\]\s?", "", line), {"checked": True}))
        elif re.match(r"^- \[ \](?: |$)", line):
            blocks.append(make_block("to_do", re.sub(r"^- \[ \]\s?", "", line), {"checked": False}))
        elif line.startswith("- "):
            blocks.append(make_block("bulleted_list_item", line[2:]))
        elif re.match(r"^\d+\. ", line):
            blocks.append(make_block("numbered_list_item", re.sub(r"^\d+\. ", "", line)))
        elif line.startswith("> "):
            blocks.append(make_block("quote", line[2:]))
        else:
            blocks.append(make_block("paragraph", line))
        index += 1
    return blocks
