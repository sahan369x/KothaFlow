// Local, deterministic text processing (runs on-device, no API calls).
import type { DictEntry, Snippet } from '../shared/types';

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(s: string): number {
  const m = s.trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Regex matching a phrase with flexible spacing/punctuation between its words. */
function phraseRe(phrase: string, flags = 'giu'): RegExp | null {
  const words = normalize(phrase).split(' ').filter(Boolean);
  if (!words.length) return null;
  const body = words.map(escapeRe).join('[\\s,.\\-]+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, flags);
}

/** "…and press enter." at the end of a dictation → strip it and report true. */
export function extractPressEnter(text: string): { text: string; pressEnter: boolean } {
  const re = /[\s,.;:!-]*(?:and\s+)?(?:press|hit|send)\s+(?:the\s+)?(?:enter|return)(?:\s+key)?[\s.!]*$/i;
  if (re.test(text)) return { text: text.replace(re, '').trim(), pressEnter: true };
  return { text, pressEnter: false };
}

/** Wake phrase for Command Mode: "Hey Kotha, make this more formal". */
export function extractCommand(text: string, wakeWord: string): string | null {
  const custom = normalize(wakeWord)
    .split(' ')
    .filter(Boolean)
    .map(escapeRe)
    .join('[\\s,.-]*');
  // Speech engines often mishear a made-up name, so accept common variants.
  const variants = [custom, 'kotha', 'kota', 'kotta', 'cotta', 'cota', 'coda', 'kodak?', 'kata', 'gotha']
    .filter(Boolean)
    .join('|');
  const re = new RegExp(
    `^[\\s"'“]*(?:hey|hi|hay|heh|okay|ok|a)[\\s,.!]+(?:${variants})(?:[\\s-]*flow)?\\b[\\s,.:;!?-]*([\\s\\S]*)$`,
    'i',
  );
  const m = text.match(re);
  if (!m) return null;
  return m[1].trim();
}

/** Whole dictation equals a snippet trigger → return that snippet. */
export function matchSnippet(text: string, snippets: Snippet[]): Snippet | null {
  const n = normalize(text);
  if (!n) return null;
  for (const s of snippets) {
    const t = normalize(s.trigger);
    if (t && (n === t || n === `insert ${t}` || n === `paste ${t}`)) return s;
  }
  return null;
}

/** Replace snippet triggers that appear inside a longer dictation. */
export function expandSnippets(text: string, snippets: Snippet[]): string {
  let out = text;
  for (const s of snippets) {
    const re = phraseRe(s.trigger);
    if (re) out = out.replace(re, () => s.text);
  }
  return out;
}

/** Apply dictionary "heard as → write as" replacements and fix casing of known terms. */
export function applyDictionary(text: string, dict: DictEntry[], counter?: { fixes: number }): string {
  let out = text;
  for (const d of dict) {
    const write = d.write.trim();
    if (!write) continue;
    for (const source of [d.heard, write]) {
      if (!source?.trim()) continue;
      const re = phraseRe(source);
      if (re)
        out = out.replace(re, (m) => {
          if (counter && m !== write) counter.fixes += 1;
          return write;
        });
    }
  }
  return out;
}

/** Number of words added, removed or changed between what was said and what was pasted. */
export function wordChanges(before: string, after: string): number {
  const a = before.trim().split(/\s+/).filter(Boolean).slice(0, 1500);
  const b = after.trim().split(/\s+/).filter(Boolean).slice(0, 1500);
  if (!a.length || !b.length) return Math.max(a.length, b.length);
  // LCS over exact tokens (so punctuation/capitalization fixes count as changes)
  let prev = new Uint16Array(b.length + 1);
  let cur = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    [prev, cur] = [cur, prev];
  }
  return Math.max(a.length, b.length) - prev[b.length];
}

/** Turn spoken "new line" / "new paragraph" into real breaks (used when AI clean-up is off). */
export function applyVoiceCommands(text: string): string {
  return text
    .replace(/[\s,.;]*\bnew paragraph\b[\s,.;]*/gi, '\n\n')
    .replace(/[\s,.;]*\bnew ?line\b[\s,.;]*/gi, '\n')
    .replace(/\n([a-z])/g, (_, c: string) => `\n${c.toUpperCase()}`);
}

const FILLERS = /(^|[\s,])(?:u+m+|u+h+m*|e+r+m*|a+h+|h+m+|m+h*m+)(?=[\s,.!?]|$)[,]?/gi;

/** Basic clean-up without AI: drop fillers, tidy spaces, capitalize. */
export function localCleanup(text: string): string {
  let out = text.replace(FILLERS, '$1');
  out = out
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/([,.!?;:])(?=[^\s\d"')\]])/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[\s,]+/, '')
    .trim();
  if (out) out = out[0].toUpperCase() + out.slice(1);
  return out;
}

/** Remove quotes / prefaces a model sometimes adds despite instructions. */
export function stripModelWrapping(text: string): string {
  let out = text.trim();
  out = out.replace(/^<\/?transcript>\s*|\s*<\/?transcript>$/g, '').trim();
  out = out.replace(/^(?:here(?:'s| is) (?:the )?(?:cleaned[- ]up |polished |corrected )?(?:text|version)[^:\n]*:\s*)/i, '');
  if (/^["“].*["”]$/s.test(out) && !/["“”]/.test(out.slice(1, -1))) out = out.slice(1, -1);
  return out.trim();
}

/** Typical Whisper hallucinations on silence or noise. */
const HALLUCINATIONS = new Set(
  [
    'thank you',
    'thank you for watching',
    'thanks for watching',
    'thank you so much for watching',
    'please subscribe',
    'subscribe',
    'bye',
    'you',
    'so',
    'okay',
    'the end',
  ].map(normalize),
);

export function looksLikeHallucination(text: string, audioSec: number, peak: number): boolean {
  const n = normalize(text);
  if (!n) return true;
  return HALLUCINATIONS.has(n) && (audioSec < 2.5 || peak < 0.05);
}
