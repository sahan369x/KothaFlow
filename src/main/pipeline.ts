// What happens after you let go of the key:
// audio → Groq Whisper → (command mode | snippet | AI clean-up) → dictionary → paste.
import type { HistoryItem, RecResult, Settings } from '../shared/types';
import * as groq from './groq';
import { GroqError } from './groq';
import * as prompts from './prompts';
import * as text from './text';
import { copySelection, pasteText, restoreClipboard, type ClipboardSnapshot } from './paste';
import * as store from './store';

export interface PipelineHooks {
  /** Update the floating pill label. */
  status(label: string): void;
  /** Resolves once the talk key is physically released (so Cmd+V isn't mixed with it). */
  keyReleased(): Promise<void>;
}

export type PipelineOutcome =
  | { ok: true; item: HistoryItem }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped: false; error: string };

const MIN_PEAK = 0.012; // below this the recording is effectively silence
const MIN_MS = 350;

export async function runPipeline(rec: RecResult, s: Settings, hooks: PipelineHooks): Promise<PipelineOutcome> {
  if (rec.error) return { ok: false, skipped: false, error: rec.error };
  if (!rec.data || rec.data.byteLength < 1000 || rec.durationMs < MIN_MS) {
    return { ok: false, skipped: true, reason: 'Too short' };
  }
  if (rec.peak < MIN_PEAK) return { ok: false, skipped: true, reason: 'No speech heard' };

  const key = store.getApiKey();
  if (!key) return { ok: false, skipped: false, error: 'Add your free Groq API key in Settings' };

  try {
    // 1. Speech → text
    hooks.status('Transcribing');
    const vocab = prompts.vocabulary(s);
    const tr = await groq.transcribe(key, Buffer.from(rec.data), rec.mime, {
      model: s.transcriptionModel,
      language: s.language,
      prompt: vocab.length ? `Vocabulary: ${vocab.join(', ')}.` : undefined,
    });
    const audioSec = tr.duration ?? rec.durationMs / 1000;
    store.recordAudio(audioSec);
    store.setRateInfo(groq.lastRateInfo().remainingRequests, null);

    let raw = tr.text;
    if (text.looksLikeHallucination(raw, audioSec, rec.peak)) {
      return { ok: false, skipped: true, reason: 'No speech heard' };
    }

    // 2. Command Mode: "Hey Kotha, make this more formal"
    if (s.commandModeEnabled) {
      const instruction = text.extractCommand(raw, s.wakeWord);
      if (instruction) return await runCommand(key, raw, instruction, audioSec, s, hooks);
    }

    // 3. "… press enter"
    let pressEnter = false;
    if (s.pressEnterEnabled) {
      const r = text.extractPressEnter(raw);
      raw = r.text;
      pressEnter = r.pressEnter;
    }

    // 4. Whole dictation is a snippet trigger → paste the snippet as-is.
    const snip = text.matchSnippet(raw, s.snippets);
    if (snip) {
      await hooks.keyReleased();
      await pasteText(snip.text, { pressEnter, restore: s.restoreClipboard });
      return finish(raw, snip.text, 'snippet', audioSec, s);
    }

    // 5. Clean-up (AI via Groq, with a local fallback)
    let out = raw;
    if (s.cleanupEnabled && raw.trim()) {
      hooks.status('Polishing');
      try {
        const cleaned = await groq.chat(key, s.cleanupModel, [
          { role: 'system', content: prompts.cleanupSystemPrompt(s) },
          { role: 'user', content: prompts.cleanupUserMessage(raw) },
        ]);
        out = text.stripModelWrapping(cleaned) || text.localCleanup(raw);
      } catch (err) {
        // Clean-up is a bonus: if the text model is rate-limited, still paste the transcript.
        console.warn('[pipeline] clean-up failed, using local clean-up', err);
        out = text.localCleanup(raw);
        if (s.voiceCommandsEnabled) out = text.applyVoiceCommands(out);
      }
    } else {
      out = text.localCleanup(raw);
      if (s.voiceCommandsEnabled) out = text.applyVoiceCommands(out);
    }

    // 6. Dictionary + inline snippets
    const dict = { fixes: 0 };
    out = text.applyDictionary(out, s.dictionary, dict);
    out = text.expandSnippets(out, s.snippets);
    if (!out.trim()) return { ok: false, skipped: true, reason: 'Nothing to paste' };

    if (s.appendSpace && !pressEnter && !/\s$/.test(out) && !out.includes('\n')) out += ' ';

    await hooks.keyReleased();
    await pasteText(out, { pressEnter, restore: s.restoreClipboard });
    return finish(raw, out.trimEnd(), 'dictation', audioSec, s, dict.fixes);
  } catch (err) {
    const msg = err instanceof GroqError ? err.message : `Something went wrong: ${(err as Error)?.message ?? err}`;
    store.setRateInfo(null, msg);
    return { ok: false, skipped: false, error: msg };
  }
}

async function runCommand(
  key: string,
  raw: string,
  instruction: string,
  audioSec: number,
  s: Settings,
  hooks: PipelineHooks,
): Promise<PipelineOutcome> {
  if (!instruction) return { ok: false, skipped: true, reason: 'Say an instruction after the wake word' };
  await hooks.keyReleased();
  hooks.status('Reading selection');
  const { text: selection, snapshot } = await copySelection();
  hooks.status(selection ? 'Rewriting' : 'Writing');
  let result: string;
  try {
    result = await groq.chat(
      key,
      s.cleanupModel,
      [
        { role: 'system', content: prompts.commandSystemPrompt(!!selection) },
        { role: 'user', content: prompts.commandUserMessage(instruction, selection) },
      ],
      { temperature: 0.4 },
    );
  } catch (err) {
    restore(snapshot, s);
    throw err;
  }
  const dict = { fixes: 0 };
  result = text.applyDictionary(text.stripModelWrapping(result), s.dictionary, dict);
  if (!result) {
    restore(snapshot, s);
    return { ok: false, skipped: true, reason: 'No result' };
  }
  await pasteText(result, { restore: s.restoreClipboard, snapshot });
  return finish(raw, result, 'command', audioSec, s, dict.fixes);
}

function restore(snapshot: ClipboardSnapshot, s: Settings) {
  if (s.restoreClipboard) void restoreClipboard(snapshot);
}

function finish(
  raw: string,
  out: string,
  kind: HistoryItem['kind'],
  audioSec: number,
  s: Settings,
  dictFixes = 0,
): PipelineOutcome {
  const words = text.countWords(out);
  store.recordWords(words, {
    audioSec,
    corrected: kind === 'dictation' ? text.wordChanges(raw, out) : 0,
    dictFixes,
    key: kind === 'dictation' ? s.style : kind,
  });
  const item: HistoryItem = {
    id: store.newId(),
    time: Date.now(),
    raw,
    text: out,
    kind,
    style: s.style,
    audioSec: Math.round(audioSec * 10) / 10,
    words,
  };
  store.addHistory(item);
  return { ok: true, item };
}
