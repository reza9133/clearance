#!/usr/bin/env bash
# One-time setup: a virtualenv with the pinned toolchain, and the GenVM v0.4 SDK that Studionet runs.
set -euo pipefail
cd "$(dirname "$0")/.."

python3 -m venv .venv
. .venv/bin/activate
pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt

echo "fetching the GenVM SDK (runner v0.6.0-rc16) and checking the contract against it ..."
python3 scripts/check.py
echo "setup done. Next: ./run.sh test"
