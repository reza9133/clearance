#!/usr/bin/env python3
"""Release gate: static lint, then load the contract in the exact SDK Studionet runs and write its ABI.

The ABI goes to abi/, not artifacts/: gltest empties artifacts/ at the start of every test run.

`genvm-lint validate` cannot unpack the .zip runners of GenVM v0.4, so the schema is generated with the SDK's own
generator instead. Run it from the repository root: python3 scripts/check.py
"""

import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTRACT = ROOT / "contracts" / "clearance.py"
ABI = ROOT / "abi" / "clearance.abi.json"
GENVM_VERSION = "v0.6.0-rc16"

WRITES = {
    "deposit_credit", "withdraw_credit", "create_work", "add_tier", "add_ban", "open_work", "retire_work",
    "request_clearance", "appeal", "accept", "audit", "true_up", "settle", "release",
}
VIEWS = {
    "get_work", "get_request", "get_permit", "list_works", "works_of", "requests_of", "permits_of", "credit_of",
    "stats", "solvency",
}
PAYABLE = {"deposit_credit"}


def lint() -> None:
    result = subprocess.run(["genvm-lint", "lint", str(CONTRACT)], cwd=ROOT)
    if result.returncode != 0:
        sys.exit("lint failed")


def schema() -> dict:
    """Runs in a child interpreter: the SDK has to be imported with its build-time switches set."""
    env = dict(os.environ, GENERATING_DOCS="true")
    result = subprocess.run(
        [sys.executable, str(Path(__file__).resolve()), "--schema"], cwd=ROOT, env=env, capture_output=True, text=True
    )
    if result.returncode != 0:
        sys.exit("schema generation failed:\n" + result.stderr)
    return json.loads(result.stdout.strip().splitlines()[-1])


def print_schema() -> None:
    from unittest.mock import MagicMock

    from gltest.direct.sdk_loader import setup_sdk_paths

    setup_sdk_paths(CONTRACT, GENVM_VERSION)
    sys.modules["_genlayer_wasi"] = MagicMock()  # there is no virtual machine here, only the schema is wanted
    from genlayer._internal.get_schema import get_schema

    spec = importlib.util.spec_from_file_location("clearance_contract", CONTRACT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    print(json.dumps(get_schema(module.Clearance)))


def main() -> None:
    lint()
    abi = schema()
    methods = abi["methods"]
    writes = {name for name, m in methods.items() if not m.get("readonly")}
    views = {name for name, m in methods.items() if m.get("readonly")}
    payable = {name for name, m in methods.items() if m.get("payable")}
    problems = []
    if writes != WRITES:
        problems.append(f"write methods differ: {sorted(writes ^ WRITES)}")
    if views != VIEWS:
        problems.append(f"view methods differ: {sorted(views ^ VIEWS)}")
    if payable != PAYABLE:
        problems.append(f"payable methods differ: {sorted(payable ^ PAYABLE)}")
    if problems:
        sys.exit("\n".join(problems))
    ABI.parent.mkdir(exist_ok=True)
    ABI.write_text(json.dumps(abi, indent=2) + "\n")
    print(f"✓ SDK {GENVM_VERSION} accepts the contract: {len(writes)} write, {len(views)} view methods")
    print(f"✓ ABI written to {ABI.relative_to(ROOT)}")


if __name__ == "__main__":
    if "--schema" in sys.argv:
        print_schema()
    else:
        main()
