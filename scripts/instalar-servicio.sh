#!/bin/zsh
# Hace que el dashboard (y su túnel de Cloudflare, si está configurado) arranquen solos
# al iniciar sesión en la Mac y se reinicien si se caen.
#   ./scripts/instalar-servicio.sh          → instala y arranca
#   ./scripts/instalar-servicio.sh quitar   → los desinstala
set -e
DIR="$(cd "$(dirname "$0")/.." && pwd)"
NODE="$(command -v node)"
CLOUDFLARED="$(command -v cloudflared || true)"
TUNNEL_NAME="${TUNNEL_NAME:-finanzas}"   # nombre de tu túnel de Cloudflare
TUNNEL_CONFIG="${TUNNEL_CONFIG:-$HOME/.cloudflared/$TUNNEL_NAME.yml}"
AGENTS="$HOME/Library/LaunchAgents"
SERVER_LABEL="com.finanzas-casa.server"
TUNNEL_LABEL="com.finanzas-casa.tunel"
UIDN="$(id -u)"

quitar() { launchctl bootout "gui/$UIDN/$1" 2>/dev/null || true; rm -f "$AGENTS/$1.plist"; }

if [[ "$1" == "quitar" ]]; then
  quitar "$SERVER_LABEL"; quitar "$TUNNEL_LABEL"
  echo "✓ Servicios quitados."; exit 0
fi

# escribe_plist <label> <log> <argumentos...>
escribe_plist() {
  local label="$1" log="$2"; shift 2
  local args=""
  for a in "$@"; do args+="    <string>$a</string>"$'\n'; done
  cat > "$AGENTS/$label.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array>
$args  </array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$log</string>
  <key>StandardErrorPath</key><string>$log</string>
</dict></plist>
EOF
  launchctl bootout "gui/$UIDN/$label" 2>/dev/null || true
  launchctl bootstrap "gui/$UIDN" "$AGENTS/$label.plist"
}

mkdir -p "$DIR/data" "$AGENTS"
escribe_plist "$SERVER_LABEL" "$DIR/data/server.log" "$NODE" --disable-warning=ExperimentalWarning "$DIR/server.js"
echo "✓ Servidor instalado → http://localhost:4300 (logs en data/server.log)"

if [[ -n "$CLOUDFLARED" && -f "$TUNNEL_CONFIG" ]]; then
  escribe_plist "$TUNNEL_LABEL" "$DIR/data/tunel.log" "$CLOUDFLARED" tunnel --no-autoupdate --config "$TUNNEL_CONFIG" run "$TUNNEL_NAME"
  echo "✓ Túnel \"$TUNNEL_NAME\" instalado (logs en data/tunel.log)"
else
  echo "· Túnel no instalado (falta cloudflared o $TUNNEL_CONFIG)"
fi
