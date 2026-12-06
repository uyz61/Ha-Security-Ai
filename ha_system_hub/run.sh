#!/usr/bin/with-contenv bashio
cd /app

cfg_or() {
  local val
  val="$(bashio::config "$1" 2>/dev/null || true)"
  if [ -z "$val" ] || [ "$val" = "null" ]; then
    echo "$2"
  else
    echo "$val"
  fi
}

export NODE_ENV="production"
export PORT="8099"
export HUB_LANGUAGE="$(cfg_or 'language' 'tr')"
export HUB_AUTO_DIAGNOSE="$(cfg_or 'auto_diagnose_on_fault' 'true')"
export GEMINI_API_KEY="$(cfg_or 'gemini_api_key' '')"
export HA_URL="$(cfg_or 'ha_url' '')"
export HA_TOKEN="$(cfg_or 'ha_token' '')"
export HA_NOTIFY_SERVICE="$(cfg_or 'ha_notify_service' 'notify.mobile_app')"
export MARIADB_HOST="$(cfg_or 'mariadb_host' 'core-mariadb')"
export MARIADB_PORT="$(cfg_or 'mariadb_port' '3306')"
export MARIADB_DATABASE="$(cfg_or 'mariadb_database' 'homeassistant')"
export MARIADB_USERNAME="$(cfg_or 'mariadb_username' 'homeassistant')"
export MARIADB_PASSWORD="$(cfg_or 'mariadb_password' '')"

if [ -z "$HA_URL" ] && [ -n "${SUPERVISOR_TOKEN:-}" ]; then
  export HA_INTERNAL_URL="http://supervisor/core"
fi

echo "[HA System Hub AI] Starting Ingress & Web server on 0.0.0.0:8099"
exec node /app/server.mjs
