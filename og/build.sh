#!/bin/sh
# Rebuilds assets/img/og-card.jpg (link-preview image) from og/index.html using headless Chrome.
cd "$(dirname "$0")/.." || exit 1
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --window-size=1200,630 --screenshot="$PWD/assets/img/og-card.png" "file://$PWD/og/index.html"
python3 -c "from PIL import Image; Image.open(\"assets/img/og-card.png\").convert(\"RGB\").save(\"assets/img/og-card.jpg\", quality=88)" && rm assets/img/og-card.png
