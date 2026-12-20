#!/usr/bin/env python3
"""Creates throw-away test accounts and saves their keys in .env (never committed). Safe to re-run: it refuses to
overwrite an existing .env.

    python3 scripts/keys.py
"""

import sys
from pathlib import Path

from eth_account import Account

ENV = Path(__file__).resolve().parent.parent / ".env"
ROLES = {
    "DEPLOYER_KEY": "deploys the contract (also the licensor of the e2e run if E2E_LICENSOR_KEY is not set)",
    "E2E_LICENSOR_KEY": "writes the licences",
    "E2E_APPLICANT_KEY": "asks for clearance and holds the permits",
    "E2E_WATCHER_KEY": "audits other people's pages",
    "E2E_BYSTANDER_KEY": "has no role and tries what he should not",
}


def main() -> None:
    if ENV.exists():
        sys.exit(f"{ENV.name} already exists: delete it first if you really want new accounts")
    lines = ["# Test accounts for Studionet only. Never put a key that holds real value here.", "GENLAYER_RPC=https://studio.genlayer.com/api", ""]
    for name, role in ROLES.items():
        account = Account.create()
        lines += [f"# {role}: {account.address}", f"{name}={account.key.hex()}"]
        print(f"{name:20s} {account.address}")
    ENV.write_text("\n".join(lines) + "\n")
    print(f"\nsaved to {ENV.name}; each account is funded automatically from the Studionet faucet when a script runs")


if __name__ == "__main__":
    main()
