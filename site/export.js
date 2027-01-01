// Writes the analyzed clip to a new video file on the device, keeping its sound.
import * as MB from './lib/mediabunny.min.mjs';

/* file: the clip, or null for the sample. size: output size. draw(ctx, drawFrame, t) paints one finished frame.
   from/to trim the clip, in its own seconds. Returns {blob, ext, sound: 'kept'|'none'|'lost'}. */
export async function makeVideo({file, width, height, from, to, draw, onProgress, signal, quality: q = 'high'}) {
  if (!('VideoEncoder' in window)) throw Error('This browser can’t make videos. Use a current version of Chrome, Edge or Safari.');
  const codec = await MB.getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'vp8'], {width, height});
  if (!codec) throw Error('This browser can’t write a video of this size. Try another browser.');
  const mp4 = codec === 'avc' || codec === 'hevc', target = new MB.BufferTarget(), quality = new MB.Quality(q);
  const output = new MB.Output({target, format: mp4 ? new MB.Mp4OutputFormat({fastStart: 'in-memory'}) : new MB.WebMOutputFormat()});
  const cv = document.createElement('canvas'); cv.width = width; cv.height = height; const ctx = cv.getContext('2d', {alpha: false});
  const stop = () => signal.aborted && (() => { throw Error('stopped'); })();
  let sound = 'none';
  if (!file) {
    const src = new MB.CanvasSource(cv, {codec, quality}), fps = 30, n = Math.floor((to - from) * fps); output.addVideoTrack(src, {frameRate: fps}); await output.start();
    for (let i = 0; i < n; i++) { stop(); draw(ctx, null, from + i / fps); await src.add(i / fps, 1 / fps); if (i % 10 === 0) { onProgress(i / n); await new Promise(r => setTimeout(r)); } }
    await output.finalize();
  } else {
    const input = new MB.Input({source: new MB.BlobSource(file), formats: MB.ALL_FORMATS});
    const conv = await MB.Conversion.init({input, output, tracks: 'primary', trim: from == null ? undefined : {start: from, end: to}, showWarnings: false,
      video: {codec, quality, forceTranscode: true, allowTransformationMetadata: false, processedWidth: width, processedHeight: height,
        process: s => { draw(ctx, (c, w, h) => s.draw(c, 0, 0, w, h), s.timestamp); return cv; }}});
    if (!conv.utilizedTracks.some(t => t.type === 'video')) throw Error('This browser can’t decode that video for saving. iPhone clips work best in Safari, or record with Camera, Formats set to “Most Compatible”.');
    sound = conv.utilizedTracks.some(t => t.type === 'audio') ? 'kept' : conv.discardedTracks.some(d => d.track.type === 'audio') ? 'lost' : 'none';
    conv.onProgress = onProgress; signal.addEventListener('abort', () => conv.cancel()); stop();
    await conv.execute();
  }
  return {blob: new Blob([target.buffer], {type: mp4 ? 'video/mp4' : 'video/webm'}), ext: mp4 ? 'mp4' : 'webm', sound};
}
