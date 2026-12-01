#!/bin/sh
# Double-click to play: serves the built game (dist/) on http://127.0.0.1:8090 and opens it.
# (Opening index.html directly as file:// cannot work — browsers block the game's modules.)
cd "$(dirname "$0")"
if [ ! -f dist/index.html ]; then
  echo "No build found. Run: npm install && npm run build"
  read -r _
  exit 1
fi
PORT=8090
(sleep 1 && open "http://127.0.0.1:$PORT/") &
echo "Willa’s Potion Café is running at http://127.0.0.1:$PORT/  (close this window to stop)"
exec /usr/bin/python3 -m http.server "$PORT" --bind 127.0.0.1 --directory dist
