#!/usr/bin/env python3
"""Deploys Clearance to Studionet and records the address in deployment.json.

    python3 scripts/deploy.py

The deployer key comes from DEPLOYER_KEY in .env (see scripts/keys.py); without one a new account is created and
funded from the faucet.
"""

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import envfile  # noqa: E402

envfile.load(ROOT / ".env")

from chain import Studionet  # noqa: E402

FUND = 20 * 10**18


def main(net=None, out: Path = ROOT / "deployment.json") -> None:
    net = net or Studionet()
    print(f"network: {net.rpc}  fee path: {net.preflight()}")
    deployer = net.account("DEPLOYER_KEY")
    net.fund(deployer.address, FUND)
    print(f"deployer: {deployer.address}")
    code = (ROOT / "contracts" / "clearance.py").read_text()
    address, tx = net.deploy(deployer, code)
    stats = json.loads(net.read(address, "stats"))
    solvency = json.loads(net.read(address, "solvency"))
    assert stats["version"] and solvency["balanced"], (stats, solvency)
    record = {
        "address": address, "transaction": tx, "network": "studionet", "rpc": net.rpc, "chain_id": 61999,
        "version": stats["version"], "genvm": "v0.4 (runner v0.6.0-rc16)", "deployer": deployer.address,
        "deployed_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    out.write_text(json.dumps(record, indent=2) + "\n")
    print(f"deployed: {address}\nrecorded in {out.name}")


if __name__ == "__main__":
    main()
