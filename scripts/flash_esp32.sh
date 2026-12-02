#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SERIAL="${SERIAL:-/dev/ttyUSB0}"
IDF_EXPORT="${IDF_EXPORT:-$HOME/.espressif/v6.1/esp-idf/export.sh}"
CSI_NODE_ID="${CSI_NODE_ID:-ESP_NODE_01}"
CSI_UDP_HOST="${CSI_UDP_HOST:-}"
CSI_UDP_PORT="${CSI_UDP_PORT:-9001}"
CSI_WIFI_SSID="${CSI_WIFI_SSID:-}"
CSI_WIFI_PASSWORD="${CSI_WIFI_PASSWORD:-}"
SYNC_NETWORK="${SYNC_NETWORK:-1}"

if [[ "$SYNC_NETWORK" == "1" ]]; then
  source "$ROOT/scripts/sync_network.sh"
fi

if [[ ! -f "$IDF_EXPORT" ]]; then
  echo "ESP-IDF export não encontrado: $IDF_EXPORT" >&2
  exit 1
fi

SDK="$ROOT/firmware/sdkconfig"
if [[ ! -f "$SDK" ]]; then
  COMMON="$(git -C "$ROOT" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
  PRINCIPAL="${COMMON:+$(dirname "$COMMON")}"
  if [[ -n "$PRINCIPAL" && -f "$PRINCIPAL/firmware/sdkconfig" ]]; then
    cp "$PRINCIPAL/firmware/sdkconfig" "$SDK"
  else
    echo "sdkconfig ausente: $SDK" >&2
    exit 1
  fi
fi

if [[ -z "$CSI_UDP_HOST" || -z "$CSI_WIFI_SSID" || -z "$CSI_WIFI_PASSWORD" ]]; then
  echo "CSI_UDP_HOST / CSI_WIFI_SSID / CSI_WIFI_PASSWORD vazios; rode ./scripts/sync_network.sh ou exporte as vars" >&2
  exit 1
fi

set_cfg() {
  local key="$1" val="$2"
  if grep -q "^${key}=" "$SDK"; then
    sed -i "s|^${key}=.*|${key}=${val}|" "$SDK"
  else
    echo "${key}=${val}" >>"$SDK"
  fi
}

set_string_cfg() {
  local key="$1" val="$2" escaped
  escaped="${val//\\/\\\\}"
  escaped="${escaped//\"/\\\"}"
  set_cfg "$key" "\"${escaped}\""
}

set_cfg CONFIG_CSI_NODE_ID "\"${CSI_NODE_ID}\""
set_cfg CONFIG_CSI_UDP_PORT "${CSI_UDP_PORT}"
set_string_cfg CONFIG_CSI_UDP_HOST "$CSI_UDP_HOST"
set_string_cfg CONFIG_CSI_WIFI_SSID "$CSI_WIFI_SSID"
set_string_cfg CONFIG_CSI_WIFI_PASSWORD "$CSI_WIFI_PASSWORD"

echo "flash ${CSI_NODE_ID} ssid=${CSI_WIFI_SSID} -> ${CSI_UDP_HOST}:${CSI_UDP_PORT} serial=${SERIAL}"

# shellcheck disable=SC1090
sg dialout -c ". \"$IDF_EXPORT\" && cd \"$ROOT/firmware\" && idf.py build && idf.py -p \"$SERIAL\" flash"
