#!/usr/bin/env sh
# Render hands the static site the game server's address at build time. The page
# needs it as wss:// because the site itself is served over https, and it needs
# an absolute address because the two services are separate hosts.
set -eu
: "${GAME_SERVER_URL:?GAME_SERVER_URL is not set}"

host=${GAME_SERVER_URL#https://}
host=${host#http://}
host=${host%/}

case "$GAME_SERVER_URL" in
  https://*) scheme=wss ;;
  http://*)  scheme=ws ;;
  *)         scheme=wss ;;  # a bare host is a hosted service, which is https
esac

printf "window.FATEBINDER_CONFIG = { WS_URL: '%s://%s' };\n" "$scheme" "$host" > client/config.js
