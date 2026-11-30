#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
command -v emcmake >/dev/null || { echo 'Emscripten SDK must be activated'; exit 1; }
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
git clone --depth 1 --branch v1.7.6 https://github.com/ggml-org/whisper.cpp.git "$WORK/whisper"
emcmake cmake -S "$HERE" -B "$WORK/build" -DCMAKE_BUILD_TYPE=Release -DWHISPER_SOURCE="$WORK/whisper"
cmake --build "$WORK/build" --target ahoj-whisper -j2
test -s "$WORK/build/out/ahoj-whisper.mjs"
test -s "$WORK/build/out/ahoj-whisper.wasm"
DEST="$ROOT/public/cesky-reading-uiux/whisper-runtime"; mkdir -p "$DEST"
cp "$WORK/build/out/"* "$DEST/"
cp "$WORK/whisper/LICENSE" "$DEST/LICENSE.whisper.cpp"
git -C "$WORK/whisper" rev-parse HEAD > "$DEST/UPSTREAM_COMMIT"
(cd "$DEST" && sha256sum ahoj-whisper* > SHA256SUMS)
