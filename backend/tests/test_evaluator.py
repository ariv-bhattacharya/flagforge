from app.services.evaluator import compute_bucket, evaluate_flag


def test_bucketing_is_deterministic():
    first = compute_bucket("new_checkout_flow", "user_12345")
    for _ in range(50):
        assert compute_bucket("new_checkout_flow", "user_12345") == first


def test_kill_switch_overrides_everything():
    flag = {
        "key": "new_checkout_flow",
        "type": "boolean",
        "enabled": False,
        "rollout_percentage": 100,
        "targeting_rules_json": [
            {"attribute": "user_id", "operator": "eq", "value": "vip_1", "serve": True}
        ],
    }
    res = evaluate_flag(flag, "vip_1", {})
    assert res["enabled"] is False
    assert res["reason"] == "kill_switch"


def test_targeting_rule_matches_before_rollout():
    flag = {
        "key": "beta_ui",
        "type": "boolean",
        "enabled": True,
        "rollout_percentage": 0,
        "targeting_rules_json": [
            {"attribute": "country", "operator": "eq", "value": "IN", "serve": True}
        ],
    }
    res = evaluate_flag(flag, "user_99", {"country": "IN"})
    assert res["enabled"] is True
    assert res["reason"] == "targeting_rule"


def test_rollout_distribution_is_roughly_uniform():
    flag = {
        "key": "ab_pricing",
        "type": "boolean",
        "enabled": True,
        "rollout_percentage": 50,
        "targeting_rules_json": [],
    }
    enabled_count = sum(
        1 for i in range(1000) if evaluate_flag(flag, f"user_{i}", {})["enabled"]
    )
    assert 440 <= enabled_count <= 560