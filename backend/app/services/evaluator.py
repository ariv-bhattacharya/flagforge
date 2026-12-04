from typing import Any

import mmh3


def compute_bucket(flag_key: str, user_id: str) -> int:
    """Deterministic 0-99 bucket using unsigned 32-bit MurmurHash3."""
    return mmh3.hash(f"{flag_key}:{user_id}", signed=False) % 100


def _matches_rule(rule: dict[str, Any], user_id: str, attributes: dict[str, Any]) -> bool:
    attr = rule.get("attribute")
    op = rule.get("operator")
    target = rule.get("value")

    actual = user_id if attr == "user_id" else attributes.get(attr)
    if actual is None:
        return False

    if op == "eq":
        return actual == target
    if op == "neq":
        return actual != target
    if op == "in" and isinstance(target, list):
        return actual in target
    return False


def _pick_variant(flag_data: dict[str, Any], bucket: int) -> Any:
    variants = flag_data.get("variants_json") or []
    if flag_data.get("type") != "multivariate" or not variants:
        return True

    # Weighted variant selection across the 0-99 bucket space
    cumulative = 0
    for v in variants:
        cumulative += int(v.get("weight", 0))
        if bucket < cumulative:
            return v.get("value", v.get("key"))
    return variants[-1].get("value", variants[-1].get("key"))


def evaluate_flag(
    flag_data: dict[str, Any],
    user_id: str,
    attributes: dict[str, Any],
) -> dict[str, Any]:
    flag_key = flag_data["key"]

    # 1. Global kill-switch for this environment
    if not flag_data.get("enabled", False):
        return {
            "flag_key": flag_key,
            "enabled": False,
            "variant": False,
            "reason": "kill_switch",
            "bucket": None,
        }

    # 2. Explicit targeting rules (e.g., user_id allowlist or country == "IN")
    for rule in flag_data.get("targeting_rules_json") or []:
        if _matches_rule(rule, user_id, attributes):
            served = rule.get("serve", True)
            return {
                "flag_key": flag_key,
                "enabled": bool(served),
                "variant": served,
                "reason": "targeting_rule",
                "bucket": None,
            }

    # 3. Deterministic percentage rollout
    bucket = compute_bucket(flag_key, user_id)
    rollout_pct = int(flag_data.get("rollout_percentage", 0))

    if bucket < rollout_pct:
        return {
            "flag_key": flag_key,
            "enabled": True,
            "variant": _pick_variant(flag_data, bucket),
            "reason": "rollout_included",
            "bucket": bucket,
        }

    return {
        "flag_key": flag_key,
        "enabled": False,
        "variant": False,
        "reason": "rollout_excluded",
        "bucket": bucket,
    }