"""The small scripts around the contract: deploy, keys, .env, the e2e command line, and the release gate."""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "tests"))

import deploy  # noqa: E402
import envfile  # noqa: E402
import keys  # noqa: E402
from simchain import SimChain  # noqa: E402


def test_deploy_records_the_address(tmp_path):
    net = SimChain()
    try:
        out = tmp_path / "deployment.json"
        deploy.main(net=net, out=out)
        record = json.loads(out.read_text())
        assert record["address"] == net.address and record["chain_id"] == 61999 and record["version"] == "1.0.0"
        assert json.loads(net.read(net.address, "solvency"))["balanced"]
    finally:
        net.close()


def test_keys_are_written_once(tmp_path, monkeypatch):
    monkeypatch.setattr(keys, "ENV", tmp_path / ".env")
    keys.main()
    lines = (tmp_path / ".env").read_text().splitlines()
    names = [line.split("=")[0] for line in lines if line.startswith(("DEPLOYER", "E2E_"))]
    assert names == list(keys.ROLES)
    for line in lines:
        if line.startswith(("DEPLOYER", "E2E_")):
            assert len(line.split("=")[1]) == 64
    with pytest.raises(SystemExit, match="already exists"):
        keys.main()


def test_envfile_does_not_override(tmp_path, monkeypatch):
    path = tmp_path / ".env"
    path.write_text('# comment\nA_TEST=one\nB_TEST="two words"\nC_TEST=\n\nbroken line\nD_TEST=x=y\n')
    monkeypatch.setenv("A_TEST", "kept")
    for name in ("B_TEST", "C_TEST", "D_TEST"):
        monkeypatch.delenv(name, raising=False)
    envfile.load(path)
    assert (os.environ["A_TEST"], os.environ["B_TEST"], os.environ["C_TEST"], os.environ["D_TEST"]) == (
        "kept", "two words", "", "x=y")
    envfile.load(tmp_path / "missing")  # no file is fine


def test_the_e2e_command_line_rehearses_and_reports():
    result = subprocess.run([sys.executable, "scripts/e2e.py", "--rehearse", "--quick"], cwd=ROOT, capture_output=True,
                            text=True)
    assert result.returncode == 0, result.stdout[-800:] + result.stderr[-800:]
    assert "checks passed" in result.stdout and "report:" in result.stdout
    assert "✗" not in result.stdout


def test_the_e2e_command_line_exits_non_zero_when_a_check_fails(tmp_path):
    folder = tmp_path / "scripts"
    folder.mkdir()
    source = (ROOT / "scripts" / "e2e.py").read_text()
    assert source.count("bounty = deposit // 5") == 1
    source = source.replace("bounty = deposit // 5", "bounty = deposit // 4")  # the script now expects the wrong split
    source = source.replace("ROOT = Path(__file__).resolve().parent.parent", f"ROOT = Path({str(ROOT)!r})")
    (folder / "e2e.py").write_text(source)
    result = subprocess.run([sys.executable, str(folder / "e2e.py"), "--rehearse"], cwd=ROOT, capture_output=True,
                            text=True)
    assert result.returncode == 1 and "✗" in result.stdout, result.stdout[-600:]


def test_the_release_gate_passes_and_writes_the_abi():
    result = subprocess.run([sys.executable, "scripts/check.py"], cwd=ROOT, capture_output=True, text=True)
    assert result.returncode == 0, result.stdout + result.stderr
    abi = json.loads((ROOT / "abi" / "clearance.abi.json").read_text())
    assert abi["methods"]["deposit_credit"]["payable"] is True
    assert sum(1 for m in abi["methods"].values() if m.get("payable")) == 1  # the only way in is the one that cannot fail
    assert len(abi["methods"]) == 24
