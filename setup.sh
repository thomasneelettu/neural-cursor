#!/bin/bash
# Downloads the real recording, trains the decoders, tests them and opens the demo.
set -e
cd "$(dirname "$0")"
command -v npm >/dev/null || { echo "Install Node.js 22 or newer first: https://nodejs.org"; exit 1; }
PY=.venv/bin/python
if [ ! -x $PY ]; then
  if command -v uv >/dev/null; then uv venv --seed --python 3.12 .venv; else python3 -m venv .venv; fi
fi
$PY -m pip install -q --upgrade pip
$PY -m pip install -q -r pipeline/requirements.txt
mkdir -p data
find data -name '*train*.nwb' | grep -q . || .venv/bin/dandi download -o data DANDI:000129
FILE=$(find data -name '*train*.nwb' | head -1)
[ -n "$FILE" ] || { echo "No training file found in data/"; exit 1; }
echo "Training on $FILE (a few minutes)"
$PY pipeline/train.py "$FILE"
cd web
npm install
npm test
echo "Opening http://localhost:3000 (Ctrl+C to stop)"
(sleep 5; open http://localhost:3000 2>/dev/null || true) &
npm run dev
