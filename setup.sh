#!/usr/bin/env bash
# Fills site/lib with the MediaPipe runtime, pose models and video writer (about 55 MB, not kept in git).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p site/lib
src=node_modules/@mediapipe/tasks-vision
cp "$src/vision_bundle.mjs" "$src/wasm/vision_wasm_internal.js" "$src/wasm/vision_wasm_internal.wasm" site/lib/
cp node_modules/mediabunny/dist/bundles/mediabunny.min.mjs site/lib/
for m in full heavy; do
  [ -s "site/lib/pose_$m.task" ] && continue
  curl -fsSL -o "site/lib/pose_$m.task.part" "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_$m/float16/1/pose_landmarker_$m.task"
  mv "site/lib/pose_$m.task.part" "site/lib/pose_$m.task"
done
