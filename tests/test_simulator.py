"""Tests for the Python mirror of the workflow logic (test_webhook_simulator.py)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from test_webhook_simulator import simulate_pipeline_logic  # noqa: E402

LEAD = {"name": "Клієнт 1", "email": "Lead@TestOrg.example", "phone": "+380 00 000 0000", "company": "ООО_Пример"}


def test_valid_lead_gets_signature():
    res = simulate_pipeline_logic(LEAD, seen={})
    assert res["http_status"] == 200
    assert res["lead_id"] == "lead@testorg.example_380000000000"


def test_numeric_phone_is_accepted():
    assert simulate_pipeline_logic({**LEAD, "phone": 380000000000}, seen={})["http_status"] == 200


def test_validation_messages_match_workflow():
    assert simulate_pipeline_logic({**LEAD, "name": "A"})["message"] == "Name missing or too short"
    assert simulate_pipeline_logic({**LEAD, "email": "bad"})["message"] == "Invalid email format"
    assert simulate_pipeline_logic({**LEAD, "phone": "123"})["message"] == "Phone number incomplete"


def test_dedup_window():
    seen = {}
    assert "is_repeat" not in simulate_pipeline_logic(LEAD, seen=seen, now=1000.0)
    assert simulate_pipeline_logic(LEAD, seen=seen, now=2000.0)["is_repeat"] is True
    assert "is_repeat" not in simulate_pipeline_logic(LEAD, seen=seen, now=1000.0 + 25 * 3600)


def test_test_duplicate_flag():
    assert simulate_pipeline_logic({**LEAD, "is_test_duplicate": True}, seen={})["is_repeat"] is True
