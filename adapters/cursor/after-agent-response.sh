#!/bin/bash
# ContextBridge Cursor afterAgentResponse adapter.
# Not installed. Does not modify Cursor configuration.
#
# Captures a completed assistant message as a ContextBridge draft only when
# all of these are set by an authorized session:
#   CONTEXTBRIDGE_CAPTURE=1
#   CONTEXTBRIDGE_PROJECT_ID
#   CONTEXTBRIDGE_CLIENT_ID
#   CONTEXTBRIDGE_TOKEN_FILE
#   CONTEXTBRIDGE_CORE_URL (optional, default http://127.0.0.1:47321)
#
# Without that authorization the hook writes nothing and returns {}.

set -euo pipefail

payload=$(cat || true)

if [ "${CONTEXTBRIDGE_CAPTURE:-}" != "1" ]; then
  printf '%s\n' '{}'
  exit 0
fi

if [ -z "${CONTEXTBRIDGE_PROJECT_ID:-}" ] || [ -z "${CONTEXTBRIDGE_CLIENT_ID:-}" ] || [ -z "${CONTEXTBRIDGE_TOKEN_FILE:-}" ]; then
  printf '%s\n' '{}'
  exit 0
fi

if [ ! -f "$CONTEXTBRIDGE_TOKEN_FILE" ]; then
  printf '%s\n' '{}'
  exit 0
fi

core_url="${CONTEXTBRIDGE_CORE_URL:-http://127.0.0.1:47321}"

CONTEXTBRIDGE_PAYLOAD="$payload" CONTEXTBRIDGE_CORE_URL="$core_url" /usr/bin/python3 - <<'PY'
import json, os, urllib.request

payload = os.environ.get("CONTEXTBRIDGE_PAYLOAD", "")
try:
    data = json.loads(payload) if payload else {}
except Exception:
    data = {}
text = data.get("text") if isinstance(data, dict) else None
if not isinstance(text, str) or not text.strip():
    print("{}")
    raise SystemExit(0)

token_path = os.environ["CONTEXTBRIDGE_TOKEN_FILE"]
with open(token_path, "r", encoding="utf-8") as handle:
    token = handle.read().strip()
if not token:
    print("{}")
    raise SystemExit(0)

body = json.dumps({
    "clientId": os.environ["CONTEXTBRIDGE_CLIENT_ID"],
    "role": "assistant",
    "text": text,
}).encode("utf-8")
url = os.environ["CONTEXTBRIDGE_CORE_URL"].rstrip("/") + "/api/v1/projects/" + os.environ["CONTEXTBRIDGE_PROJECT_ID"] + "/remember"
request = urllib.request.Request(
    url,
    data=body,
    method="POST",
    headers={
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token,
    },
)
try:
    urllib.request.urlopen(request, timeout=3).read()
except Exception:
    pass
print("{}")
PY
