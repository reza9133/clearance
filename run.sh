#!/usr/bin/env bash
# Everything you do with this repository, in one place.
#
#   ./run.sh setup       install the toolchain (once)
#   ./run.sh check       lint + load the contract in the real SDK + regenerate abi/clearance.abi.json
#   ./run.sh test        every offline test (about a minute)
#   ./run.sh fuzz [N]    N random walks of 260 calls each (default 100)
#   ./run.sh mutate      plant 48 bugs one by one and require the tests to catch each (about 10 minutes)
#   ./run.sh rehearse    the live script against an in-process chain: seconds, no network
#   ./run.sh keys        create throw-away test accounts in .env
#   ./run.sh deploy      deploy to Studionet
#   ./run.sh e2e [...]   the live end-to-end run on Studionet (see scripts/e2e.py --help)
#   ./run.sh all         check + test + rehearse
set -euo pipefail
cd "$(dirname "$0")"
[ -d .venv ] && . .venv/bin/activate

case "${1:-all}" in
  setup)    bash scripts/setup.sh ;;
  check)    python3 scripts/check.py ;;
  test)     python3 -m pytest ;;
  fuzz)     FUZZ_FIRST=0 FUZZ_LAST="${2:-100}" python3 -m pytest tests/test_fuzz.py ;;
  mutate)   python3 scripts/mutate.py ;;
  rehearse) python3 scripts/e2e.py --rehearse ;;
  keys)     python3 scripts/keys.py ;;
  deploy)   python3 scripts/deploy.py ;;
  e2e)      shift; python3 scripts/e2e.py "$@" ;;
  all)      python3 scripts/check.py && python3 -m pytest && python3 scripts/e2e.py --rehearse ;;
  *)        sed -n '2,16p' "$0"; exit 1 ;;
esac
