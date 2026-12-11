// KothaFlow main window: onboarding, stats, history, styles, dictionary, snippets, settings.
import type { KothaApi } from '../preload/preload';
import type { AppState, HistoryItem, Settings, StyleId } from '../shared/types';
import { LANGUAGES } from './languages';
import { aboutPage } from './about';
import { guidePage } from './guide';
import { LOGO_ASPECT, logoPath } from '../shared/logo';

const LOGO_PATH = logoPath();

const api = (window as unknown as { kotha: KothaApi }).kotha;

type Tab = 'home' | 'history' | 'style' | 'dictionary' | 'snippets' | 'settings' | 'about' | 'guide';

let state: AppState;
let tab: Tab = 'home';
let history: HistoryItem[] = [];
let historyQuery = '';
let models: string[] = [];
let mics: MediaDeviceInfo[] = [];
let capturing = false;
let updateMsg = '';

const root = document.getElementById('root')!;
const toastEl = document.getElementById('toast')!;

// ---------------------------------------------------------------- helpers

function esc(s: unknown): string {
  return String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

let toastTimer = 0;
function toast(msg: string, kind: 'ok' | 'err' = 'ok'): void {
  toastEl.textContent = msg;
  toastEl.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.className = 'toast'), 2600);
}

async function save(patch: Partial<Settings>, rerender = true): Promise<void> {
  state = await api.setSettings(patch);
  if (rerender) render();
}

function uid(): string {
  return crypto.randomUUID();
}

const isMac = () => state.platform === 'darwin';

function kbd(label: string): string {
  return `<kbd>${esc(label)}</kbd>`;
}

function toggle(key: keyof Settings, label: string, hint = ''): string {
  const on = !!state.settings[key];
  return `
    <label class="row toggle-row">
      <div><div class="row-title">${esc(label)}</div>${hint ? `<div class="row-hint">${hint}</div>` : ''}</div>
      <span class="toggle"><input type="checkbox" data-setting="${key}" ${on ? 'checked' : ''}/><span></span></span>
    </label>`;
}

function fmtDuration(sec: number): string {
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function fmtTime(t: number): string {
  const d = new Date(t);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ---------------------------------------------------------------- layout

const NAV: [Tab, string, string][] = [
  ['home', 'Home', '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'],
  ['history', 'History', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
  ['style', 'Style', '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>'],
  ['dictionary', 'Dictionary', '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>'],
  ['snippets', 'Snippets', '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14"/>'],
  [
    'settings',
    'Settings',
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  ],
  ['about', 'About', '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.6" r="0.6" fill="currentColor"/>'],
  [
    'guide',
    'Guide',
    '<path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H10a2 2 0 0 1 2 2v15a2 2 0 0 0-2-2H2z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H14a2 2 0 0 0-2 2v15a2 2 0 0 1 2-2h8z"/>',
  ],
];

function layout(): string {
  const statusText =
    state.status === 'idle'
      ? 'Ready'
      : state.status === 'processing'
        ? 'Processing'
        : state.status === 'locked'
          ? 'Hands-free'
          : 'Listening';
  const FOOT: Tab[] = ['settings', 'about', 'guide'];
  const main = NAV.filter(([id]) => !FOOT.includes(id));
  const navBtn = ([id, name, icon]: [Tab, string, string]) => `
    <button class="rail-btn ${tab === id ? 'active' : ''}" data-tab="${id}" data-tip="${name}" aria-label="${name}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
    </button>`;
  return `
    <div class="app ${isMac() ? 'mac' : ''}">
      <aside class="rail">
        <div class="rail-logo" title="KothaFlow">${logoSvg()}</div>
        <nav>${main.map(navBtn).join('')}</nav>
        <div class="rail-foot">
          <span class="rail-status ${state.status}" data-tip="${statusText}"></span>
          ${FOOT.map((id) => navBtn(NAV.find(([n]) => n === id)!)).join('')}
        </div>
      </aside>
      <main class="content"><div class="page">${page()}</div></main>
    </div>`;
}

function logoSvg(): string {
  const h = 100 / LOGO_ASPECT;
  return `<svg viewBox="0 0 100 ${h.toFixed(2)}" fill="currentColor" aria-hidden="true"><path d="${LOGO_PATH}"/></svg>`;
}

/** Monochrome Siri-style orb (pure CSS layers). */
function orb(cls = ''): string {
  return `<div class="orb ${cls}"><i></i><i></i><i></i><i></i><span></span></div>`;
}

function page(): string {
  switch (tab) {
    case 'home':
      return homePage();
    case 'history':
      return historyPage();
    case 'style':
      return stylePage();
    case 'dictionary':
      return dictionaryPage();
    case 'snippets':
      return snippetsPage();
    case 'settings':
      return settingsPage();
    case 'about':
      return aboutPage({ version: state.version, orb, esc });
    case 'guide':
      return guidePage({
        isMac: isMac(),
        hotkey: state.settings.hotkey.label,
        wakeWord: state.settings.wakeWord,
        kbd,
        esc,
      });
  }
}

// ---------------------------------------------------------------- home

function setupNeeded(): boolean {
  const p = state.permissions;
  return !state.hasKey || (isMac() && (!p.accessibility || p.microphone !== 'granted')) || !p.hookRunning;
}

function setupCard(): string {
  const p = state.permissions;
  const steps: string[] = [];
  steps.push(`
    <div class="step ${state.hasKey ? 'done' : ''}">
      <div class="step-num">${state.hasKey ? '✓' : '1'}</div>
      <div class="step-body">
        <div class="step-title">Paste your free Groq API key</div>
        <div class="row-hint">Get one in a minute at <a href="#" data-link="https://console.groq.com/keys">console.groq.com/keys</a>. It powers transcription and clean-up. The key is stored encrypted on this computer only.</div>
        ${
          state.hasKey
            ? `<div class="muted small">Saved: ${esc(state.keyHint)}</div>`
            : `<div class="inline-form"><input id="setup-key" type="password" placeholder="gsk_..." autocomplete="off" spellcheck="false"/><button class="btn primary" data-action="save-key" data-input="setup-key">Save key</button></div>`
        }
      </div>
    </div>`);
  if (isMac()) {
    const micOk = p.microphone === 'granted';
    steps.push(`
      <div class="step ${micOk ? 'done' : ''}">
        <div class="step-num">${micOk ? '✓' : '2'}</div>
        <div class="step-body">
          <div class="step-title">Allow the microphone</div>
          <div class="row-hint">So KothaFlow can hear you while you hold the key.</div>
          ${micOk ? '' : `<div class="inline-form"><button class="btn" data-action="perm" data-kind="microphone">Allow microphone</button><button class="btn ghost" data-action="perm-settings" data-kind="microphone">Open System Settings</button></div>`}
        </div>
      </div>`);
    steps.push(`
      <div class="step ${p.accessibility ? 'done' : ''}">
        <div class="step-num">${p.accessibility ? '✓' : '3'}</div>
        <div class="step-body">
          <div class="step-title">Allow Accessibility</div>
          <div class="row-hint">Needed to notice your talk key in other apps and to paste text at your cursor. Turn on <b>KothaFlow</b> in System Settings → Privacy &amp; Security → Accessibility.</div>
          ${p.accessibility ? '' : `<div class="inline-form"><button class="btn" data-action="perm" data-kind="accessibility">Allow Accessibility</button><button class="btn ghost" data-action="perm-settings" data-kind="accessibility">Open System Settings</button></div>`}
        </div>
      </div>`);
  } else if (!p.hookRunning) {
    steps.push(`
      <div class="step">
        <div class="step-num">!</div>
        <div class="step-body">
          <div class="step-title">Keyboard listener is not running</div>
          <div class="row-hint">Restart KothaFlow. If it still fails, check that your antivirus isn’t blocking it.</div>
        </div>
      </div>`);
  }
  steps.push(`
    <div class="step done">
      <div class="step-num">✓</div>
      <div class="step-body">
        <div class="step-title">Your talk key is ${kbd(state.settings.hotkey.label)}</div>
        <div class="row-hint">Change it any time in <a href="#" data-goto="settings">Settings</a>. Pick a key you rarely type with.</div>
      </div>
    </div>`);
  return `<section class="card setup"><div class="eyebrow">Setup</div><h2 class="big">Get started in a minute</h2><div class="steps">${steps.join('')}</div></section>`;
}

const BREAKDOWN_LABELS: Record<string, [string, string]> = {
  clean: ['Clean text', '<path d="M4 6h16M4 12h16M4 18h10"/>'],
  email: ['Emails', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'],
  chat: ['Chat messages', '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'],
  prompt: ['AI prompts', '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M3 13v2M21 13v2"/>'],
  notes: ['Notes', '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>'],
  custom: ['Custom style', '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>'],
  command: ['Commands', '<path d="M4 17l6-6-6-6M12 19h8"/>'],
  snippet: ['Snippets', '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4"/>'],
};

function gauge(wpm: number): string {
  const pct = Math.max(0, Math.min(100, (wpm / 200) * 100));
  const arc = 'M 14 86 A 66 66 0 0 1 146 86';
  return `<svg class="gauge" viewBox="0 0 160 96">
      <path d="${arc}" pathLength="100" class="gauge-track"/>
      <path d="${arc}" pathLength="100" class="gauge-fill" stroke-dasharray="${pct} 100"/>
    </svg>`;
}

function wordsStory(words: number): string {
  if (!words) return 'Your first words are waiting. Hold the key and say hello.';
  const books = words / 90_000;
  if (books >= 1) return `You’ve written ${books >= 10 ? Math.floor(books) : books.toFixed(1)} complete books!`;
  const pages = Math.max(1, Math.round(words / 275));
  return `That’s about ${pages.toLocaleString()} page${pages === 1 ? '' : 's'} of writing.`;
}

function heatmap(): string {
  const st = state.stats;
  const days = st.days;
  const max = Math.max(1, ...days.map((d) => d.words));
  const todayKey = days[days.length - 1]?.date;
  // cells that belong to the current streak
  const streak = new Set<string>();
  let i = days.length - 1;
  if (i >= 0 && !days[i].words) i--;
  for (let n = 0; n < st.currentStreak && i >= 0; n++, i--) streak.add(days[i].date);

  const weeks = Math.ceil(days.length / 7);
  const months: string[] = [];
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const d = new Date(`${days[w * 7].date}T12:00:00`);
    const m = d.getMonth();
    months.push(m !== lastMonth && d.getDate() <= 7 ? d.toLocaleString([], { month: 'short' }) : '');
    lastMonth = m;
  }
  const level = (w: number) => (w === 0 ? 0 : w < max * 0.25 ? 1 : w < max * 0.5 ? 2 : w < max * 0.75 ? 3 : 4);
  return `
    <div class="heat">
      <div class="heat-months" style="grid-template-columns:repeat(${weeks},minmax(0,1fr))">${months.map((m) => `<span>${m}</span>`).join('')}</div>
      <div class="heat-body">
        <div class="heat-days"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
        <div class="heat-grid" style="grid-template-columns:repeat(${weeks},minmax(0,1fr))">
          ${days
            .map(
              (d) =>
                `<span class="l${level(d.words)} ${streak.has(d.date) ? 'streak' : ''} ${d.date === todayKey ? 'today' : ''}" title="${d.date}: ${d.words.toLocaleString()} words"></span>`,
            )
            .join('')}
        </div>
      </div>
      <div class="heat-legend">
        <span>Less</span><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>More</span>
        <span class="spacer"></span><i class="streak-key"></i><span>Current streak</span>
      </div>
    </div>`;
}

function breakdownCard(): string {
  const b = state.stats.breakdown;
  const total = b.reduce((a, x) => a + x.words, 0);
  const rows = b.length
    ? b
        .slice(0, 6)
        .map((x, idx) => {
          const pct = total ? Math.round((x.words / total) * 100) : 0;
          const [label, icon] = BREAKDOWN_LABELS[x.key] ?? [x.key, '<circle cx="12" cy="12" r="8"/>'];
          return `
          <div class="bd-row">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
            <div class="bd-bar"><div class="shade${Math.min(idx, 3)}" style="width:${pct * 0.62}%">${pct}%</div><span class="bd-label">${x.count.toLocaleString()} ${esc(label)}</span></div>
          </div>`;
        })
        .join('')
    : '<div class="empty small">Pick a style and start talking. Your mix of emails, chats and prompts shows up here.</div>';
  return `
    <section class="card tall">
      <div class="card-title-row"><h2 class="big">Your word mix</h2><span class="eyebrow">${state.stats.totalDictations.toLocaleString()} dictations</span></div>
      <div class="bd">${rows}</div>
    </section>`;
}

function homePage(): string {
  const s = state.settings;
  const st = state.stats;
  const u = state.usage;
  const hourPct = Math.min(100, (u.hourSec / u.hourLimit) * 100);
  const dayPct = Math.min(100, (u.daySec / u.dayLimit) * 100);
  const now = Date.now();
  const resetText = (at: number) => (at > now ? ` · frees up in ${fmtDuration((at - now) / 1000)}` : '');
  const fixes = st.wordsCorrected + st.dictionaryFixes;
  const speedup = st.wpm ? (st.wpm / 40).toFixed(1) : '0';
  const last14 = st.days.slice(-14);
  const spMax = Math.max(1, ...last14.map((d) => d.words));

  return `
    <section class="hero">
      <div class="hero-text">
        <div class="eyebrow">Insights</div>
        <h1 class="display">Your voice,<br/>on the page.</h1>
        <p class="muted lead">Hold ${kbd(s.hotkey.label)}, speak, let go. Double-tap for hands-free, ${kbd('Esc')} to cancel.</p>
      </div>
      <div class="hero-orb">${orb('idle')}<div class="orb-caption">${state.status === 'idle' ? 'Ready when you are' : 'Listening…'}</div></div>
    </section>

    ${setupNeeded() ? setupCard() : ''}

    <section class="grid3">
      <div class="card stat-card">
        <div class="num">${st.wpm || '—'}</div>
        <div class="eyebrow">Words per minute</div>
        <div class="gauge-wrap">${gauge(st.wpm)}<div class="gauge-label"><span class="muted">vs typing</span><b>${speedup}×</b></div></div>
      </div>
      <div class="card stat-card">
        <div class="num">${fixes.toLocaleString()}</div>
        <div class="eyebrow">Fixes made by KothaFlow</div>
        <div class="rule"></div>
        <div class="kv"><span>${st.wordsCorrected.toLocaleString()} words cleaned</span><span class="info" title="Filler words removed, punctuation and corrections">i</span></div>
        <div class="kv"><span>${st.dictionaryFixes.toLocaleString()} dictionary fixes</span><span class="info" title="Words corrected using your Dictionary">i</span></div>
        <div class="kv"><span>${fmtDuration(st.minutesSaved * 60)} saved</span><span class="info" title="Compared with typing at 40 words per minute">i</span></div>
      </div>
      <div class="card stat-card">
        <div class="num-row"><div class="num">${st.totalWords.toLocaleString()}</div>${st.wordsToday ? `<span class="badge">↗ ${st.wordsToday.toLocaleString()} today</span>` : ''}</div>
        <div class="eyebrow">Total words dictated</div>
        <div class="rule"></div>
        <p class="story">${wordsStory(st.totalWords)}</p>
        <div class="spark" title="Words per day, last 14 days">
          ${last14
            .map((d) => `<div style="height:${Math.max(6, (d.words / spMax) * 100)}%" class="${d.words ? '' : 'zero'}" title="${d.date}: ${d.words.toLocaleString()} words"></div>`)
            .join('')}
        </div>
        <div class="spark-axis"><span>14 days ago</span><span>Today</span></div>
      </div>
    </section>

    <section class="grid2">
      ${breakdownCard()}
      <section class="card tall">
        <div class="card-title-row"><h2 class="big">${st.currentStreak} day streak</h2><span class="eyebrow">Longest streak | ${st.longestStreak} days</span></div>
        ${heatmap()}
      </section>
    </section>

    <section class="grid2">
      <section class="card">
        <h2>Try it here</h2>
        <p class="muted">Click inside, hold ${kbd(s.hotkey.label)}, say something, let go.</p>
        <textarea class="try" placeholder="Your words will appear here…"></textarea>
      </section>
      <section class="card">
        <div class="card-title-row"><h2>Groq free usage</h2><span class="eyebrow">This computer</span></div>
        <div class="usage">
          <div class="usage-row"><span>This hour</span><span>${fmtDuration(u.hourSec)} / ${fmtDuration(u.hourLimit)}</span></div>
          <div class="bar"><div style="width:${hourPct}%" class="${hourPct > 85 ? 'warn' : ''}"></div></div>
          <div class="muted small">Audio seconds${resetText(u.hourResetAt)}</div>
          <div class="usage-row"><span>Today</span><span>${fmtDuration(u.daySec)} / ${fmtDuration(u.dayLimit)}</span></div>
          <div class="bar"><div style="width:${dayPct}%" class="${dayPct > 85 ? 'warn' : ''}"></div></div>
          <div class="muted small">Audio seconds${resetText(u.dayResetAt)}</div>
          ${u.remainingRequests ? `<div class="muted small">Requests left in current window: ${esc(u.remainingRequests)}</div>` : ''}
          ${u.lastError ? `<div class="error-text">${esc(u.lastError)}</div>` : ''}
        </div>
      </section>
    </section>

    <section class="card">
      <h2>Things to say</h2>
      <div class="tip-grid">
        <div><b>Backtrack</b><span>“Coffee at 2, actually 3” → Coffee at 3.</span></div>
        <div><b>Lists</b><span>“One eggs two milk three bread” → a numbered list.</span></div>
        <div><b>Voice commands</b><span>“new line”, “new paragraph”, end with “press enter”.</span></div>
        <div><b>Command Mode</b><span>Select text: “Hey ${esc(s.wakeWord)}, make this more formal”.</span></div>
      </div>
    </section>`;
}

// ---------------------------------------------------------------- history

function historyItems(): HistoryItem[] {
  const q = historyQuery.trim().toLowerCase();
  if (!q) return history;
  return history.filter((h) => h.text.toLowerCase().includes(q) || h.raw.toLowerCase().includes(q));
}

function historyList(): string {
  const items = historyItems();
  if (!items.length) {
    return `<div class="empty">${history.length ? 'No matches.' : 'Your dictations will show up here. They are saved only on this computer.'}</div>`;
  }
  return items
    .map(
      (h) => `
      <div class="hist">
        <div class="hist-meta">
          <span>${fmtTime(h.time)}</span>
          <span class="chip">${h.kind === 'command' ? 'Command' : h.kind === 'snippet' ? 'Snippet' : esc(h.style)}</span>
          <span>${h.words} words · ${h.audioSec}s</span>
          <span class="spacer"></span>
          <button class="icon-btn" title="Copy" data-action="copy-history" data-id="${h.id}">Copy</button>
          <button class="icon-btn danger" title="Delete" data-action="delete-history" data-id="${h.id}">Delete</button>
        </div>
        <div class="hist-text">${esc(h.text)}</div>
        ${h.raw && h.raw !== h.text ? `<details><summary>What you said</summary><div class="hist-raw">${esc(h.raw)}</div></details>` : ''}
      </div>`,
    )
    .join('');
}

function historyPage(): string {
  return `
    <header class="page-head row-between">
      <div><h1>History</h1><p class="muted">${state.settings.historyEnabled ? `Saved on this computer only (last ${state.settings.historyLimit}).` : 'History saving is off.'}</p></div>
      <div class="actions">
        <button class="btn ghost" data-action="toggle-history">${state.settings.historyEnabled ? 'Pause saving' : 'Turn on saving'}</button>
        <button class="btn danger" data-action="clear-history" ${history.length ? '' : 'disabled'}>Clear all</button>
      </div>
    </header>
    <input id="history-search" class="search" type="search" placeholder="Search your dictations…" value="${esc(historyQuery)}"/>
    <div id="history-list">${historyList()}</div>`;
}

// ---------------------------------------------------------------- style

const STYLES: { id: StyleId; name: string; desc: string; example: [string, string] }[] = [
  { id: 'clean', name: 'Clean', desc: 'Neutral, tidy text for anything.', example: ['um so send it tomorrow', 'Send it tomorrow.'] },
  {
    id: 'email',
    name: 'Email',
    desc: 'Paragraphs, greeting and polite tone.',
    example: ['hi sam can we move the call to friday thanks', 'Hi Sam,\n\nCan we move the call to Friday?\n\nThanks'],
  },
  { id: 'chat', name: 'Chat', desc: 'Short and casual for Slack or WhatsApp.', example: ['yeah sounds good see you there', 'Yeah sounds good, see you there'] },
  {
    id: 'prompt',
    name: 'AI prompt',
    desc: 'Clear, structured instructions for ChatGPT, Claude, Cursor…',
    example: ['make me a landing page it should be dark and have a pricing section', 'Build a landing page:\n- Dark theme\n- Include a pricing section'],
  },
  { id: 'notes', name: 'Notes', desc: 'Concise bullet points.', example: ['we decided to ship monday and sara owns docs', '- Ship on Monday\n- Sara owns the docs'] },
  { id: 'custom', name: 'Custom', desc: 'Your own instructions.', example: ['Write your rules below', ''] },
];

const MODEL_FALLBACK = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'];

function textModels(): string[] {
  const list = models.length
    ? models.filter((m) => !/whisper|guard|tts|playai|orpheus|distil|prompt-guard|compound/i.test(m))
    : MODEL_FALLBACK;
  const cur = state.settings.cleanupModel;
  return list.includes(cur) ? list : [cur, ...list];
}

function stylePage(): string {
  const s = state.settings;
  return `
    <header class="page-head"><h1>Style</h1><p class="muted">How KothaFlow polishes what you say.</p></header>
    <section class="style-grid">
      ${STYLES.map(
        (st) => `
        <button class="style-card ${s.style === st.id ? 'active' : ''}" data-action="style" data-style="${st.id}">
          <div class="style-name">${st.name}</div>
          <div class="muted small">${st.desc}</div>
          ${
            st.example[1]
              ? `<div class="example"><div class="ex-in">“${esc(st.example[0])}”</div><div class="ex-out">${esc(st.example[1])}</div></div>`
              : ''
          }
        </button>`,
      ).join('')}
    </section>
    ${
      s.style === 'custom'
        ? `<section class="card"><h2>Custom style</h2>
           <p class="muted">Describe how your text should read. For example: “British spelling, short sentences, no exclamation marks.”</p>
           <textarea id="custom-style" data-setting="customStyle" rows="4" placeholder="Your style rules…">${esc(s.customStyle)}</textarea></section>`
        : ''
    }
    <section class="card">
      <h2>Smart formatting</h2>
      ${toggle('cleanupEnabled', 'AI clean-up', 'Removes ums and false starts, fixes punctuation and applies your style. When off, only basic local clean-up runs.')}
      ${toggle('backtrackEnabled', 'Backtrack', '“Coffee at 2, actually 3” keeps only the correction.')}
      ${toggle('listsEnabled', 'Smart lists', 'Saying “one… two… three…” makes a numbered list.')}
      ${toggle('voiceCommandsEnabled', 'Voice commands', 'Say “new line” or “new paragraph”.')}
      ${toggle('pressEnterEnabled', '“Press enter”', 'End a dictation with “press enter” to hit Enter after pasting — handy for chats.')}
      <div class="row">
        <div><div class="row-title">Clean-up model</div><div class="row-hint">Groq text model. 70B is the most accurate; 8B instant has the highest free limits.</div></div>
        <select data-setting="cleanupModel">${textModels()
          .map((m) => `<option value="${esc(m)}" ${m === s.cleanupModel ? 'selected' : ''}>${esc(m)}</option>`)
          .join('')}</select>
      </div>
    </section>`;
}

// ---------------------------------------------------------------- dictionary

function dictionaryPage(): string {
  const d = state.settings.dictionary;
  return `
    <header class="page-head"><h1>Dictionary</h1><p class="muted">Teach KothaFlow names, brands and jargon so they are always spelled right.</p></header>
    <section class="card">
      <div class="form-grid">
        <label><span>Write it as</span><input id="dict-write" placeholder="n8n" spellcheck="false"/></label>
        <label><span>Often heard as <span class="muted">(optional)</span></span><input id="dict-heard" placeholder="n eight n" spellcheck="false"/></label>
        <button class="btn primary" data-action="add-dict">Add word</button>
      </div>
      <p class="muted small">Words here are also sent to Groq as vocabulary hints so they’re recognised in the first place.</p>
    </section>
    <section class="card list-card">
      ${
        d.length
          ? d
              .map(
                (e) => `
        <div class="list-row">
          <div class="term">${esc(e.write)}</div>
          <div class="muted">${e.heard ? `heard as “${esc(e.heard)}”` : ''}</div>
          <button class="icon-btn danger" data-action="del-dict" data-id="${e.id}">Remove</button>
        </div>`,
              )
              .join('')
          : '<div class="empty">No words yet. Add names of people, products or tools you use.</div>'
      }
    </section>`;
}

// ---------------------------------------------------------------- snippets

function snippetsPage(): string {
  const list = state.settings.snippets;
  return `
    <header class="page-head"><h1>Snippets</h1><p class="muted">Say a short phrase and KothaFlow pastes the full text — links, addresses, intros, sign-offs.</p></header>
    <section class="card">
      <div class="form-grid snippet-form">
        <label><span>When I say</span><input id="snip-trigger" placeholder="my booking link"/></label>
        <label class="wide"><span>Paste this</span><textarea id="snip-text" rows="3" placeholder="https://cal.com/you/30min"></textarea></label>
        <button class="btn primary" data-action="add-snippet">Add snippet</button>
      </div>
    </section>
    <section class="card list-card">
      ${
        list.length
          ? list
              .map(
                (sn) => `
        <div class="list-row snippet-row">
          <div class="term">“${esc(sn.trigger)}”</div>
          <div class="snippet-text">${esc(sn.text)}</div>
          <button class="icon-btn danger" data-action="del-snippet" data-id="${sn.id}">Remove</button>
        </div>`,
              )
              .join('')
          : '<div class="empty">No snippets yet.</div>'
      }
    </section>`;
}

// ---------------------------------------------------------------- settings

function select(key: keyof Settings, options: [string, string][], type: 'string' | 'number' = 'string'): string {
  const cur = String(state.settings[key]);
  return `<select data-setting="${key}" data-type="${type}">${options
    .map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`)
    .join('')}</select>`;
}

function settingsPage(): string {
  const s = state.settings;
  const p = state.permissions;
  const micOptions: [string, string][] = [['default', 'System default']];
  for (const m of mics) if (m.deviceId !== 'default') micOptions.push([m.deviceId, m.label || 'Microphone']);
  if (!micOptions.some(([id]) => id === s.micDeviceId)) micOptions.push([s.micDeviceId, s.micLabel]);
  return `
    <header class="page-head"><h1>Settings</h1></header>

    <section class="card">
      <h2>Groq</h2>
      <div class="row">
        <div><div class="row-title">API key</div><div class="row-hint">${state.hasKey ? `Saved (${esc(state.keyHint)}), encrypted on this computer.` : 'Not set.'} Get a free key at <a href="#" data-link="https://console.groq.com/keys">console.groq.com/keys</a>.</div></div>
        <div class="inline-form">
          <input id="settings-key" type="password" placeholder="${state.hasKey ? 'Replace key…' : 'gsk_...'}" autocomplete="off" spellcheck="false"/>
          <button class="btn primary" data-action="save-key" data-input="settings-key">Save</button>
          ${state.hasKey ? '<button class="btn ghost" data-action="test-key">Test</button><button class="btn ghost danger" data-action="remove-key">Remove</button>' : ''}
        </div>
      </div>
      <div class="row">
        <div><div class="row-title">Speech model</div><div class="row-hint">Turbo is faster with a bigger free allowance; Large v3 is slightly more accurate.</div></div>
        ${select('transcriptionModel', [
          ['whisper-large-v3-turbo', 'Whisper Large v3 Turbo'],
          ['whisper-large-v3', 'Whisper Large v3'],
        ])}
      </div>
    </section>

    <section class="card">
      <h2>Talking</h2>
      <div class="row">
        <div><div class="row-title">Talk key</div><div class="row-hint">Hold to talk, double-tap for hands-free. The key keeps its normal function, so choose one you rarely use (e.g. ${isMac() ? 'Right Option, Right Command or F13' : 'Right Ctrl, Right Alt or F13'}).</div></div>
        <button class="btn ${capturing ? 'primary' : ''}" data-action="capture-key">${capturing ? 'Press any key… (Esc to cancel)' : kbd(s.hotkey.label) + ' Change'}</button>
      </div>
      <div class="row">
        <div><div class="row-title">Language</div><div class="row-hint">Auto-detect works for most people. Pick one if you mix languages or get the wrong one.</div></div>
        ${select('language', LANGUAGES)}
      </div>
      <div class="row">
        <div><div class="row-title">Microphone</div></div>
        <div class="inline-form">${`<select id="mic-select">${micOptions
          .map(([v, l]) => `<option value="${esc(v)}" ${v === s.micDeviceId ? 'selected' : ''}>${esc(l)}</option>`)
          .join('')}</select>`}<button class="btn ghost" data-action="refresh-mics">Refresh</button></div>
      </div>
      ${toggle('sounds', 'Start/stop sounds', 'A soft blip when recording starts and stops.')}
      <div class="row">
        <div><div class="row-title">Recording pill position</div></div>
        ${select('pillPosition', [
          ['bottom', 'Bottom of screen'],
          ['top', 'Top of screen'],
        ])}
      </div>
    </section>

    <section class="card">
      <h2>Command Mode</h2>
      ${toggle('commandModeEnabled', 'Enable Command Mode', 'Select text, hold your key and say “Hey ' + esc(s.wakeWord) + '” plus an instruction to rewrite it. With nothing selected, it writes new text at your cursor.')}
      <div class="row">
        <div><div class="row-title">Wake word</div><div class="row-hint">Said after “Hey”. Pick something easy for the speech engine to hear.</div></div>
        <input class="short" data-setting="wakeWord" value="${esc(s.wakeWord)}"/>
      </div>
    </section>

    <section class="card">
      <h2>Pasting</h2>
      ${toggle('appendSpace', 'Add a space after each dictation', 'So back-to-back dictations don’t run together.')}
      ${toggle('restoreClipboard', 'Restore my clipboard', 'Puts back whatever you had copied after pasting.')}
    </section>

    <section class="card">
      <h2>App</h2>
      ${toggle('launchAtLogin', 'Open at login', 'Starts quietly in the ' + (isMac() ? 'menu bar' : 'system tray') + '.')}
      <div class="row">
        <div><div class="row-title">Theme</div></div>
        ${select('theme', [
          ['system', 'Match system'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ])}
      </div>
      ${toggle('autoUpdate', 'Automatic updates', 'Downloads new versions from GitHub Releases.')}
      <div class="row">
        <div><div class="row-title">Version ${esc(state.version)}</div><div class="row-hint">${esc(updateMsg)}</div></div>
        <button class="btn ghost" data-action="check-update">Check for updates</button>
      </div>
    </section>

    ${
      isMac()
        ? `<section class="card">
      <h2>Permissions</h2>
      <div class="row"><div><div class="row-title">Microphone</div><div class="row-hint">${esc(p.microphone)}</div></div>
        <button class="btn ghost" data-action="perm-settings" data-kind="microphone">Open System Settings</button></div>
      <div class="row"><div><div class="row-title">Accessibility</div><div class="row-hint">${p.accessibility ? 'granted' : 'not granted'} · keyboard listener ${p.hookRunning ? 'running' : 'stopped'}</div></div>
        <button class="btn ghost" data-action="perm-settings" data-kind="accessibility">Open System Settings</button></div>
    </section>`
        : ''
    }

    <section class="card">
      <h2>Your data</h2>
      ${toggle('historyEnabled', 'Save dictation history', 'Stored only on this computer.')}
      <div class="row">
        <div><div class="row-title">Keep at most</div></div>
        ${select(
          'historyLimit',
          [
            ['100', '100 dictations'],
            ['500', '500 dictations'],
            ['2000', '2,000 dictations'],
            ['10000', '10,000 dictations'],
          ],
          'number',
        )}
      </div>
      <div class="row">
        <div><div class="row-title">Free plan limits</div><div class="row-hint">Audio seconds per hour / per day used for the usage bar. Change these if your Groq plan differs.</div></div>
        <div class="inline-form"><input class="num" type="number" min="60" data-setting="hourlyAudioLimit" data-type="number" value="${s.hourlyAudioLimit}"/><input class="num" type="number" min="60" data-setting="dailyAudioLimit" data-type="number" value="${s.dailyAudioLimit}"/></div>
      </div>
      <div class="row">
        <div><div class="row-title">Backup</div><div class="row-hint">Export or import settings, dictionary and snippets (your API key is never exported).</div></div>
        <div class="inline-form">
          <button class="btn ghost" data-action="export">Export</button>
          <button class="btn ghost" data-action="import">Import</button>
          <button class="btn ghost" data-action="open-folder">Open data folder</button>
        </div>
      </div>
      <p class="muted small">Privacy: your audio and text go only to Groq (api.groq.com) using your own key. KothaFlow has no servers, accounts or analytics.</p>
    </section>`;
}

// ---------------------------------------------------------------- events

function render(): void {
  const scroll = root.querySelector('.content')?.scrollTop ?? 0;
  root.innerHTML = layout();
  const content = root.querySelector('.content');
  if (content) content.scrollTop = scroll;
}

root.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement;

  const link = target.closest<HTMLElement>('[data-link]');
  if (link) {
    e.preventDefault();
    api.openExternal(link.dataset.link!);
    return;
  }
  const jump = target.closest<HTMLElement>('[data-scroll]');
  if (jump) {
    document.getElementById(jump.dataset.scroll!)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const go = target.closest<HTMLElement>('[data-goto]');
  if (go) {
    e.preventDefault();
    await switchTab(go.dataset.goto as Tab);
    return;
  }
  const nav = target.closest<HTMLElement>('[data-tab]');
  if (nav) {
    await switchTab(nav.dataset.tab as Tab);
    return;
  }

  const btn = target.closest<HTMLElement>('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action!;
  const s = state.settings;

  switch (action) {
    case 'save-key': {
      const input = document.getElementById(btn.dataset.input!) as HTMLInputElement;
      const key = input.value.trim();
      if (!key) return toast('Paste your key first', 'err');
      btn.textContent = 'Checking…';
      const res = await api.testApiKey(key);
      if (!res.ok) {
        btn.textContent = 'Save';
        return toast(res.error ?? 'That key did not work', 'err');
      }
      models = res.models ?? [];
      state = await api.setApiKey(key);
      if (!state.settings.onboarded) state = await api.setSettings({ onboarded: true });
      toast('Key saved. You’re ready to talk!');
      render();
      break;
    }
    case 'test-key': {
      const res = await api.testApiKey();
      if (res.ok) {
        models = res.models ?? models;
        toast('Key works');
      } else toast(res.error ?? 'Key failed', 'err');
      break;
    }
    case 'remove-key':
      if (confirm('Remove the saved Groq API key from this computer?')) {
        state = await api.setApiKey(null);
        render();
      }
      break;
    case 'perm':
      state = await api.requestPermission(btn.dataset.kind as 'microphone' | 'accessibility');
      render();
      break;
    case 'perm-settings':
      api.openPermissionSettings(btn.dataset.kind as 'microphone' | 'accessibility');
      break;
    case 'capture-key': {
      if (capturing) {
        capturing = false;
        await api.cancelHotkeyCapture();
        render();
        return;
      }
      if (!state.permissions.hookRunning) return toast('Allow Accessibility first so KothaFlow can see keys', 'err');
      capturing = true;
      render();
      const key = await api.captureHotkey();
      capturing = false;
      if (key) {
        await save({ hotkey: key }, false);
        toast(`Talk key set to ${key.label}`);
      }
      render();
      break;
    }
    case 'refresh-mics':
      await loadMics(true);
      render();
      break;
    case 'style':
      await save({ style: btn.dataset.style as StyleId });
      break;
    case 'add-dict': {
      const write = (document.getElementById('dict-write') as HTMLInputElement).value.trim();
      const heard = (document.getElementById('dict-heard') as HTMLInputElement).value.trim();
      if (!write) return toast('Type how the word should be written', 'err');
      await save({ dictionary: [{ id: uid(), write, heard }, ...s.dictionary] });
      (document.getElementById('dict-write') as HTMLInputElement)?.focus();
      break;
    }
    case 'del-dict':
      await save({ dictionary: s.dictionary.filter((d) => d.id !== btn.dataset.id) });
      break;
    case 'add-snippet': {
      const trigger = (document.getElementById('snip-trigger') as HTMLInputElement).value.trim();
      const text = (document.getElementById('snip-text') as HTMLTextAreaElement).value;
      if (!trigger || !text.trim()) return toast('Fill in both the phrase and the text', 'err');
      await save({ snippets: [{ id: uid(), trigger, text }, ...s.snippets] });
      break;
    }
    case 'del-snippet':
      await save({ snippets: s.snippets.filter((x) => x.id !== btn.dataset.id) });
      break;
    case 'copy-history': {
      const h = history.find((x) => x.id === btn.dataset.id);
      if (h) {
        await api.copy(h.text);
        toast('Copied');
      }
      break;
    }
    case 'delete-history':
      await api.deleteHistory(btn.dataset.id!);
      history = history.filter((x) => x.id !== btn.dataset.id);
      render();
      break;
    case 'clear-history':
      if (confirm('Delete all saved dictations from this computer?')) {
        await api.clearHistory();
        history = [];
        render();
      }
      break;
    case 'toggle-history':
      await save({ historyEnabled: !s.historyEnabled });
      break;
    case 'export':
      if (await api.exportData()) toast('Exported');
      break;
    case 'import':
      state = await api.importData();
      render();
      break;
    case 'open-folder':
      api.openDataFolder();
      break;
    case 'check-update':
      updateMsg = 'Checking…';
      render();
      updateMsg = await api.checkForUpdates();
      render();
      break;
  }
});

root.addEventListener('change', async (e) => {
  const el = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  if (el.id === 'mic-select') {
    const opt = (el as HTMLSelectElement).selectedOptions[0];
    await save({ micDeviceId: el.value, micLabel: opt?.textContent ?? '' }, false);
    toast('Microphone saved');
    return;
  }
  const key = el.dataset.setting as keyof Settings | undefined;
  if (!key) return;
  let value: unknown;
  if (el instanceof HTMLInputElement && el.type === 'checkbox') value = el.checked;
  else if (el.dataset.type === 'number') value = Number(el.value);
  else value = el.value;
  if (key === 'wakeWord' && !String(value).trim()) value = 'Kotha';
  await save({ [key]: value } as Partial<Settings>, el instanceof HTMLInputElement && el.type === 'checkbox');
  if (el.tagName !== 'INPUT' || (el as HTMLInputElement).type !== 'checkbox') toast('Saved');
});

root.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === 'history-search') {
    historyQuery = el.value;
    const list = document.getElementById('history-list');
    if (list) list.innerHTML = historyList();
  }
});

async function switchTab(next: Tab): Promise<void> {
  if (capturing) {
    capturing = false;
    await api.cancelHotkeyCapture();
  }
  tab = next;
  if (tab === 'history') history = await api.listHistory();
  if (tab === 'settings') await loadMics(false);
  if (tab === 'style' && state.hasKey && !models.length) models = await api.listModels();
  render();
  root.querySelector('.content')?.scrollTo(0, 0);
}

async function loadMics(ask: boolean): Promise<void> {
  try {
    if (ask) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    }
    mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  } catch {
    mics = [];
  }
}

function userIsTyping(): boolean {
  const a = document.activeElement;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
}

api.onState((s) => {
  state = s;
  if (!userIsTyping() && !capturing) render();
  else {
    const st = root.querySelector('.sidebar-foot');
    if (st) {
      // keep the status indicator live without disturbing the field being edited
      const tmp = document.createElement('div');
      tmp.innerHTML = layout();
      const fresh = tmp.querySelector('.sidebar-foot');
      if (fresh) st.replaceWith(fresh);
    }
  }
});

api.onHistoryChanged(async () => {
  if (tab === 'history') {
    history = await api.listHistory();
    if (!userIsTyping()) render();
    else {
      const list = document.getElementById('history-list');
      if (list) list.innerHTML = historyList();
    }
  }
});

window.addEventListener('focus', async () => {
  state = await api.getState();
  if (!userIsTyping()) render();
});

(async () => {
  state = await api.getState();
  render();
})();
