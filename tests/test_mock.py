from lazynotion.config import Settings, mask_token
from lazynotion.notion.mock import MockNotionClient, build_client


def test_mask_token() -> None:
    assert mask_token("") == "(not set)"
    assert mask_token("secret_abcdefghij") == "secret...ghij"


async def test_mock_create_and_postpone() -> None:
    client = MockNotionClient()
    created = await client.create_task(title="Ship CLI", section_day="10:00 Deep Working", para_relation_id="para-work")
    assert created.title == "Ship CLI"
    original_due = created.do_on
    due, counter = await client.postpone_task(created.id, due_date=original_due, counter=0)
    assert counter == 1
    assert due > original_due


def test_build_client_mock() -> None:
    client = build_client(Settings(mock=True))
    assert isinstance(client, MockNotionClient)
