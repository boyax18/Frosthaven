#!/bin/sh
set -e
zig cc --target=wasm32-freestanding -nostdlib -O3 -Wl,--no-entry -Wl,--export-dynamic -Wl,--export=__heap_base -Wl,--export-memory src/raster.c -o public/park.wasm
