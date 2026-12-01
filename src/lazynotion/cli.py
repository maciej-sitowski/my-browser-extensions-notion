from __future__ import annotations

from typing import Annotated, Optional

import typer
from rich.console import Console
from rich.table import Table

from lazynotion.config import load_settings, mask_token
from lazynotion.filters import para_name
from lazynotion.notion import NotionApiError, build_client
from lazynotion.tui.tabs import TabsApp

app = typer.Typer(
    add_completion=False,
    no_args_is_help=False,
    help="Terminal UI for Notion tasks and journal notes.",
)

MockFlag = Annotated[
    Optional[bool],
    typer.Option("--mock/--live", help="Demo data, or live Notion API."),
]


def _run_tui(mock: bool | None) -> None:
    settings = load_settings(mock_flag=mock)
    TabsApp(build_client(settings), settings).run()


@app.callback(invoke_without_command=True)
def main(ctx: typer.Context, mock: MockFlag = None) -> None:
    """Open the tabbed TUI."""
    if ctx.invoked_subcommand:
        return
    _run_tui(mock)


@app.command()
def tabs(mock: MockFlag = None) -> None:
    """Tabbed command center."""
    _run_tui(mock)


@app.command()
def tasks(mock: MockFlag = None) -> None:
    """List tasks in the terminal (no TUI)."""
    import asyncio

    asyncio.run(_list_tasks(mock))


async def _list_tasks(mock: bool | None) -> None:
    console = Console()
    settings = load_settings(mock_flag=mock)
    client = build_client(settings)
    try:
        para = {item.id: item for item in await client.fetch_para_instances()}
        items, _ = await client.fetch_all_tasks()
    except NotionApiError as exc:
        console.print(f"[red]{exc}[/red]")
        raise typer.Exit(1) from exc
    finally:
        await client.aclose()
    table = Table(title="lazynotion tasks" + (" · demo" if settings.mock else ""))
    table.add_column("Section")
    table.add_column("Title")
    table.add_column("PARA")
    table.add_column("Status")
    table.add_column("Do on")
    for item in items:
        table.add_row(
            item.section_day,
            item.title,
            para_name(para, item.para_relation_ids),
            item.status,
            (item.do_on or "")[:10],
        )
    console.print(table)
    console.print(f"{len(items)} item(s)  token={mask_token(settings.token)}")
