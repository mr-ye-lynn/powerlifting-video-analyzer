// Reads the clip's frames in order. Far quicker than making the video element jump to each one.
import * as MB from './lib/mediabunny.min.mjs';
// Null when this browser cannot decode the file this way; the page then falls back to seeking.
export async function openFrames(file) {
  try {
    const track = await new MB.Input({source: new MB.BlobSource(file), formats: MB.ALL_FORMATS}).getPrimaryVideoTrack();
    if (!track || !('VideoDecoder' in window) || !await track.canDecode()) return null; return new MB.VideoSampleSink(track);
  } catch (e) { console.warn(e); return null; }
}
/* Yields {t, draw(ctx, w, h)} from a to b, about fps of them a second. The frame is gone once the loop moves on. */
export async function* readFrames(sink, a, b, fps) {
  let next = a;
  for await (const s of sink.samples(Math.max(0, a), b)) { try { const t = s.timestamp; if (t < a - 1e-3 || t < next - .25 / fps) continue; next = Math.max(next + 1 / fps, t + .5 / fps); yield {t, draw: (c, w, h) => s.draw(c, 0, 0, w, h)}; } finally { s.close(); } }
}
