#!/usr/bin/env bash
# Fills site/lib with the model runtimes, body and people models and video writer (about 110 MB, not kept in git).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p site/lib
src=node_modules/@mediapipe/tasks-vision
cp "$src/vision_bundle.mjs" "$src/wasm/vision_wasm_internal.js" "$src/wasm/vision_wasm_internal.wasm" site/lib/
cp node_modules/onnxruntime-web/dist/{ort.wasm.bundle.min.mjs,ort-wasm-simd-threaded.wasm} site/lib/
cp node_modules/mediabunny/dist/bundles/mediabunny.min.mjs site/lib/
for m in full heavy; do
  [ -s "site/lib/pose_$m.task" ] && continue
  curl -fsSL -o "site/lib/pose_$m.task.part" "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_$m/float16/1/pose_landmarker_$m.task"
  mv "site/lib/pose_$m.task.part" "site/lib/pose_$m.task"
done
# The people model, RTMO-s. tools/shrink.py can halve its size.
if [ ! -s site/lib/people.onnx ]; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  curl -fsSL -o "$tmp/people.zip" https://download.openmmlab.com/mmpose/v1/projects/rtmo/onnx_sdk/rtmo-s_8xb32-600e_body7-640x640-dac2bf74_20231211.zip
  python3 -c 'import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); open(sys.argv[2], "wb").write(z.read(next(n for n in z.namelist() if n.endswith("end2end.onnx"))))' "$tmp/people.zip" site/lib/people.onnx.part
  mv site/lib/people.onnx.part site/lib/people.onnx
fi
