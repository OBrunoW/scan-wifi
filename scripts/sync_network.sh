#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/.env}"
EXAMPLE_FILE="$ROOT/.env.example"

die() { echo "sync_network: $*" >&2; exit 1; }

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "comando obrigatório ausente: $1"
}

require_cmd nmcli
require_cmd ip

wifi_device() {
  local dev state
  while IFS=: read -r dev _type state _; do
    if [[ "$state" == "conectado" || "$state" == "connected" ]]; then
      printf '%s\n' "$dev"
      return 0
    fi
  done < <(nmcli -t -f DEVICE,TYPE,STATE device status | awk -F: '$2 == "wifi" {print}')
  return 1
}

lan_ipv4() {
  local dev="$1"
  nmcli -g IP4.ADDRESS device show "$dev" 2>/dev/null | head -1 | cut -d/ -f1
}

lan_gateway() {
  local dev="$1" gw
  gw="$(nmcli -g IP4.GATEWAY device show "$dev" 2>/dev/null | head -1 || true)"
  if [[ -n "$gw" ]]; then
    printf '%s\n' "$gw"
    return 0
  fi
  ip -4 route show default dev "$dev" 2>/dev/null | awk '{print $3; exit}'
}

upsert_env() {
  local key="$1" val="$2" tmp
  tmp="$(mktemp)"
  if [[ -f "$ENV_FILE" ]]; then
    awk -v k="$key" -v v="$val" '
      BEGIN { done = 0 }
      index($0, k "=") == 1 {
        print k "=" v
        done = 1
        next
      }
      { print }
      END {
        if (!done) print k "=" v
      }
    ' "$ENV_FILE" >"$tmp"
  else
    if [[ -f "$EXAMPLE_FILE" ]]; then
      cp "$EXAMPLE_FILE" "$tmp"
    else
      : >"$tmp"
    fi
    printf '%s=%s\n' "$key" "$val" >>"$tmp"
  fi
  cat "$tmp" >"$ENV_FILE"
  rm -f "$tmp"
}

DEV="$(wifi_device)" || die "nenhuma interface Wi-Fi conectada"
CONN="$(nmcli -g GENERAL.CONNECTION device show "$DEV" 2>/dev/null || true)"
[[ -n "$CONN" && "$CONN" != "--" ]] || die "conexão NetworkManager não encontrada em $DEV"

SSID="$(nmcli -g 802-11-wireless.ssid connection show "$CONN" 2>/dev/null || true)"
if [[ -z "$SSID" ]]; then
  SSID="$CONN"
fi

IP="$(lan_ipv4 "$DEV")"
[[ -n "$IP" ]] || die "IP IPv4 não encontrado em $DEV"
[[ "$IP" != 127.* ]] || die "IP inválido para CSI_UDP_HOST: $IP"

GW="$(lan_gateway "$DEV")"
[[ -n "$GW" ]] || die "gateway não encontrado em $DEV"

PSK="$(nmcli -s -g 802-11-wireless-security.psk connection show "$CONN" 2>/dev/null || true)"
[[ -n "$PSK" ]] || die "senha Wi-Fi não disponível via nmcli para '$CONN' (rede aberta ou sem PSK salvo)"

upsert_env CSI_UDP_HOST "$IP"
upsert_env ROUTER "$GW"

export CSI_WIFI_SSID="$SSID"
export CSI_WIFI_PASSWORD="$PSK"
export CSI_UDP_HOST="$IP"
export ROUTER="$GW"

echo "rede sincronizada:"
echo "  device = $DEV"
echo "  ssid   = $SSID"
echo "  ip     = $IP   (-> CSI_UDP_HOST)"
echo "  gw     = $GW   (-> ROUTER)"
echo "  env    = $ENV_FILE"
