// Minimal Groq API client (OpenAI-compatible endpoints). Audio and text are sent
// only to api.groq.com with the user's own key; nothing else leaves the machine.
const BASE = 'https://api.groq.com/openai/v1';

export class GroqError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfterSec: number | null = null,
  ) {
    super(message);
  }
}

export interface RateInfo {
  remainingRequests: string | null;
}

let lastRate: RateInfo = { remainingRequests: null };
export function lastRateInfo(): RateInfo {
  return lastRate;
}

async function request(key: string, pathname: string, init: RequestInit, timeoutMs: number): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${pathname}`, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err: any) {
    const msg = err?.name === 'TimeoutError' ? 'Groq took too long to respond' : 'No internet connection to Groq';
    throw new GroqError(msg, 0);
  }

  const remaining = res.headers.get('x-ratelimit-remaining-requests');
  if (remaining) lastRate = { remainingRequests: remaining };

  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.error?.message ?? '';
    } catch {
      /* not JSON */
    }
    const retry = Number(res.headers.get('retry-after'));
    if (res.status === 401) throw new GroqError('Groq rejected the API key. Check it in Settings.', 401);
    if (res.status === 429) {
      throw new GroqError(
        `Groq free limit reached${retry ? `, try again in ${formatWait(retry)}` : ''}.`,
        429,
        retry || null,
      );
    }
    if (res.status === 413) throw new GroqError('Recording is too long for Groq (25 MB max).', 413);
    throw new GroqError(detail || `Groq error ${res.status}`, res.status);
  }
  return res.json();
}

function formatWait(sec: number): string {
  if (sec < 90) return `${Math.ceil(sec)}s`;
  return `${Math.ceil(sec / 60)} min`;
}

export interface TranscribeOptions {
  model: string;
  language: string; // 'auto' or code
  prompt?: string;
}

export async function transcribe(
  key: string,
  audio: Buffer,
  mime: string,
  opts: TranscribeOptions,
): Promise<{ text: string; duration: number | null; language: string | null }> {
  const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
  const fd = new FormData();
  fd.append('file', new Blob([new Uint8Array(audio)], { type: mime }), `speech.${ext}`);
  fd.append('model', opts.model);
  fd.append('response_format', 'verbose_json');
  fd.append('temperature', '0');
  if (opts.language && opts.language !== 'auto') fd.append('language', opts.language);
  if (opts.prompt) fd.append('prompt', opts.prompt.slice(0, 800));
  const body = await request(key, '/audio/transcriptions', { method: 'POST', body: fd }, 90_000);
  return {
    text: String(body?.text ?? '').trim(),
    duration: typeof body?.duration === 'number' ? body.duration : null,
    language: body?.language ?? null,
  };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export async function chat(
  key: string,
  model: string,
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {},
): Promise<string> {
  const payload: Record<string, unknown> = {
    model,
    messages,
    temperature: opts.temperature ?? 0.2,
    max_completion_tokens: opts.maxTokens ?? 4096,
  };
  if (model.startsWith('openai/gpt-oss')) payload.reasoning_effort = 'low';
  const body = await request(
    key,
    '/chat/completions',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
    60_000,
  );
  return String(body?.choices?.[0]?.message?.content ?? '').trim();
}

export async function listModels(key: string): Promise<string[]> {
  const body = await request(key, '/models', { method: 'GET' }, 20_000);
  const ids: string[] = (body?.data ?? []).filter((m: any) => m?.active !== false).map((m: any) => String(m.id));
  return ids.sort();
}
