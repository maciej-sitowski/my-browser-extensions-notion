# Notion Connector

Two ways to talk to the same Notion task and notes databases:

1. **Browser extension** (unchanged on `master`)
2. **`lazynotion` CLI / TUI** on this branch (Python, Textual, same stack as lazydo)

---

# Browser extension

Current version supports:
- task-first popup UI with one main screen and a Settings drawer,
- automatic dark mode via system preference,
- connection test with `users/me`,
- task creation in Notion database using `POST /v1/pages`,
- PARA instance loading from a second database into the task dropdown (stored/sent as relation page ID),
- wider tasks table view with `Today`/`All` filter.

## Files
- `manifest.json`: MV3 extension manifest.
- `popup.html`, `popup.css`, `popup.js`: extension UI logic.
- `background.js`: background service worker message handler.
- `notionClient.js`: Notion API requests and mapping.
- `storage.js`: token/database storage helpers.

## 1. Prepare Notion Integration
- In Notion, create an internal integration.
- Copy the integration token (`secret_...` or `ntn_...`).
- Copy the target database ID.
- Share that database with the integration.

## 2. Load Extension in Edge
- Open Edge and go to: `edge://extensions`.
- Enable Developer mode.
- Click "Load unpacked".
- Select this folder.

## 3. Configure Extension
- Open extension popup.
- Click `Settings` in the header.
- Paste token, Task Database ID, and PARA Database ID.
- Click "Save settings".
- Click "Test connection".

## 4. Create Task
- Enter task title in main popup.
- Optional: choose `Section Day` dropdown.
- Optional: choose `PARA` dropdown (loaded from PARA database).
- Optional: set `Do on` date.
- Click "Save Task".

## 5. View Tasks
- The main screen shows a wider tasks table.
- Data source: all tasks from your task database.
- Use filter:
  - `Today` to show rows where `Do on` equals today's date.
  - `All` to show every fetched task.
- Click `Refresh` to reload tasks from Notion.

## 6. Common Issues
- Unauthorized token: ensure token is correct and not expired/revoked.
- Database not found: verify both database IDs and ensure integration has access.
- PARA dropdown not populated: verify PARA database ID and title values.
- Schema mismatch (400): tasks expect `Name`, `Do on`, `Sekcja dnia`, `PARA`, `Status`.

---

# lazynotion (terminal)

Needs [uv](https://docs.astral.sh/uv/) and Python 3.11+. The extension files stay in place; this is an extra client.

```bash
uv sync
cp config.example.toml lazynotion.toml   # set database IDs
export NOTION_TOKEN="secret_..."         # or save from the Settings tab
uv run lazynotion --mock                 # demo data, no token
uv run lazynotion                        # live Notion
uv run lazynotion tasks                  # Rich table, no TUI
uv run pytest
```

Config is `lazynotion.toml` next to this repo (or `~/.config/lazynotion/config.toml`). Token is **not** written to that file: use `NOTION_TOKEN` / `LAZYNOTION_TOKEN`, or the Settings tab (writes `~/.config/lazynotion/secrets.toml`).

## Keys

| Key | Action |
|---|---|
| `1` `2` `3` | Tasks / Notes / Settings |
| `n` | New task or note |
| `Enter` | Edit task, or open note content |
| `e` | Edit selected row fields |
| `p` | Postpone task by 1 day (increments Counter) |
| `o` | Open row in the browser |
| `d` | Cycle date filter (today / yesterday / week / all) |
| `c` `s` `a` `g` | Section / status / PARA / sort pickers |
| `/` `Esc` | Title filter / close filter |
| `r` `q` | Refresh / quit |

Notes use the same markdown-ish syntax as the extension (`#`, `-`, `- [ ]`). Postpone highlighting matches the popup (yellow after 3, red after 5).
