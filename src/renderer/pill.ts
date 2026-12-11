// Floating pill: records the microphone while the talk key is held and draws live waves.
import type { KothaApi } from '../preload/preload';
import type { PillState, RecStartOptions } from '../shared/types';

const api = (window as unknown as { kotha: KothaApi }).kotha;

const pill = document.getElementById('pill')!;
const label = document.getElementById('label')!;
const canvas = document.getElementById('waves') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;

interface Session {
  id: number;
  stream: MediaStream | null;
  recorder: MediaRecorder | null;
  chunks: Blob[];
  ctx: AudioContext | null;
  analyser: AnalyserNode | null;
  startedAt: number;
  peak: number;
  ready: Promise<void>;
  cancelled: boolean;
  sounds: boolean;
  error?: string;
}

let current: Session | null = null;
let raf = 0;
const levels: number[] = new Array(20).fill(0);

// ---------------- pill UI ----------------

function setPill(state: PillState): void {
  pill.className = 'pill';
  if (state.kind === 'hidden') {
    pill.classList.add('hidden');
    return;
  }
  pill.classList.add(state.kind);
  if (state.kind === 'recording') {
    if (state.locked) pill.classList.add('locked');
    label.textContent = state.locked ? 'Hands-free · tap to stop' : '';
  } else if (state.kind === 'processing') {
    label.textContent = `${state.label ?? 'Working'}…`;
  } else if (state.kind === 'error') {
    label.textContent = state.message;
  } else if (state.kind === 'done') {
    label.textContent = state.message ?? 'Done';
  }
}

api.onPillState(setPill);

let smooth = 0;

function draw(): void {
  const s = current;
  let level = 0;
  if (s?.analyser) {
    const buf = new Float32Array(s.analyser.fftSize);
    s.analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    s.peak = Math.max(s.peak, rms);
    level = Math.min(1, rms * 9);
  }
  levels.push(level);
  levels.shift();
  // the orb breathes with your voice
  smooth += (level - smooth) * 0.25;
  pill.style.setProperty('--lvl', smooth.toFixed(3));

  const w = canvas.width;
  const h = canvas.height;
  g.clearRect(0, 0, w, h);
  const n = levels.length;
  const barW = w / n;
  for (let i = 0; i < n; i++) {
    const v = Math.max(0.1, levels[i]);
    const bh = v * (h - 6);
    const x = i * barW + barW * 0.25;
    const y = (h - bh) / 2;
    // fade older bars to grey, newest in white
    const a = 0.35 + 0.65 * (i / (n - 1));
    g.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    g.beginPath();
    g.roundRect(x, y, barW * 0.5, bh, barW * 0.25);
    g.fill();
  }
  raf = requestAnimationFrame(draw);
}

// ---------------- sounds ----------------

let soundCtx: AudioContext | null = null;
function blip(up: boolean): void {
  try {
    soundCtx ??= new AudioContext();
    const t = soundCtx.currentTime;
    const osc = soundCtx.createOscillator();
    const gain = soundCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(up ? 660 : 880, t);
    osc.frequency.exponentialRampToValueAtTime(up ? 990 : 520, t + 0.08);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(gain).connect(soundCtx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  } catch {
    /* ignore */
  }
}

// ---------------- recording ----------------

async function openMic(deviceId: string, deviceLabel: string): Promise<MediaStream> {
  const base: MediaTrackConstraints = {
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };
  if (deviceId && deviceId !== 'default') {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: deviceId } } });
    } catch {
      // Device ids can change; fall back to matching the device name.
      const devices = await navigator.mediaDevices.enumerateDevices();
      const match = devices.find((d) => d.kind === 'audioinput' && d.label === deviceLabel);
      if (match) {
        return navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: match.deviceId } } });
      }
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: base });
}

function pickMime(): string {
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

function teardown(s: Session): void {
  s.stream?.getTracks().forEach((t) => t.stop());
  s.ctx?.close().catch(() => undefined);
  s.ctx = null;
  s.analyser = null;
  if (current === s) {
    current = null;
    cancelAnimationFrame(raf);
    levels.fill(0);
    smooth = 0;
    pill.style.setProperty('--lvl', '0');
  }
}

api.onRecStart((o: RecStartOptions) => {
  if (current) teardown(current);
  const s: Session = {
    id: o.id,
    stream: null,
    recorder: null,
    chunks: [],
    ctx: null,
    analyser: null,
    startedAt: performance.now(),
    peak: 0,
    cancelled: false,
    sounds: o.sounds,
    ready: Promise.resolve(),
  };
  current = s;
  if (o.sounds) blip(true);
  s.ready = (async () => {
    try {
      const stream = await openMic(o.deviceId, o.label);
      if (s.cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      s.stream = stream;
      s.ctx = new AudioContext();
      const src = s.ctx.createMediaStreamSource(stream);
      s.analyser = s.ctx.createAnalyser();
      s.analyser.fftSize = 1024;
      src.connect(s.analyser);
      const mime = pickMime();
      s.recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
      s.recorder.ondataavailable = (e) => {
        if (e.data.size) s.chunks.push(e.data);
      };
      s.recorder.start(250);
      s.startedAt = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    } catch (err) {
      const name = (err as DOMException)?.name;
      s.error =
        name === 'NotAllowedError'
          ? 'Microphone access is blocked'
          : name === 'NotFoundError'
            ? 'No microphone found'
            : `Microphone error: ${(err as Error)?.message ?? err}`;
      api.recordingFailed(s.id, s.error);
      teardown(s);
    }
  })();
  if (!raf) raf = requestAnimationFrame(draw);
});

api.onRecStop(async ({ id }) => {
  const s = current;
  if (!s || s.id !== id) {
    api.sendRecording({ id, data: null, mime: '', durationMs: 0, peak: 0, error: 'Recording was not running' });
    return;
  }
  await s.ready;
  const durationMs = performance.now() - s.startedAt;
  const rec = s.recorder;
  if (!rec || s.error) {
    teardown(s);
    api.sendRecording({ id, data: null, mime: '', durationMs: 0, peak: 0, error: s.error ?? 'Microphone error' });
    return;
  }
  await new Promise<void>((resolve) => {
    rec.onstop = () => resolve();
    rec.stop();
  });
  if (s.sounds) blip(false);
  const blob = new Blob(s.chunks, { type: rec.mimeType || 'audio/webm' });
  const peak = s.peak;
  teardown(s);
  const data = await blob.arrayBuffer();
  api.sendRecording({ id, data, mime: blob.type || 'audio/webm', durationMs, peak });
});

api.onRecCancel(async ({ id }) => {
  const s = current;
  if (!s || s.id !== id) return;
  s.cancelled = true;
  await s.ready;
  try {
    s.recorder?.stop();
  } catch {
    /* ignore */
  }
  teardown(s);
});
