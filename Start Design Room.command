#!/bin/zsh
cd "${0:A:h}"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then echo "Install Node.js 24 or newer, then reopen this launcher."; read -k1; exit 1; fi
if [[ ! -d node_modules/mongodb ]]; then
  echo "From the Design Room directory, run npm ci --ignore-scripts before starting the app."; read -k1; exit 1
fi
if [[ ! -x ./Interview || Interview.swift -nt Interview ]]; then
  swiftc -parse-as-library Interview.swift -o Interview || echo "On-device Apple model unavailable. Other providers still work."
fi
URL="http://127.0.0.1:${PORT:-4637}"
if curl -sf "$URL/api/status" | grep -q '"speech"'; then open "$URL"; exit 0; fi
(sleep 1.2; open "$URL") &
exec node server.mjs
