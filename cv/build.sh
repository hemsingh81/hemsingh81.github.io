#!/bin/sh
# Rebuilds assets/Hem_Singh_CV.pdf from cv/index.html using headless Chrome.
cd "$(dirname "$0")/.." || exit 1
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --no-pdf-header-footer --print-to-pdf="$PWD/assets/Hem_Singh_CV.pdf" "file://$PWD/cv/index.html"
