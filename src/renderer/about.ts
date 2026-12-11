// "About" page: who made KothaFlow and why.

/** Creator details. Add or change social links here; entries with an empty url are hidden. */
export const CREATOR = {
  name: 'Sahan Islam',
  initials: 'SI',
  role: 'Creator of KothaFlow',
  socials: [
    {
      label: 'Instagram',
      handle: '@sahan_islaam',
      url: 'https://instagram.com/sahan_islaam',
      icon: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/>',
    },
    {
      label: 'Facebook',
      handle: '',
      url: '', // e.g. 'https://facebook.com/your.handle'
      icon: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>',
    },
  ],
};

export interface AboutContext {
  version: string;
  orb: (cls?: string) => string;
  esc: (s: unknown) => string;
}

const VALUES: [string, string, string][] = [
  [
    'Free, for real',
    'No subscription and no paywall. KothaFlow runs on Groq’s free plan with your own key, so dictation that usually costs a monthly fee costs nothing.',
    '<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  ],
  [
    'Easy for everyone',
    'Hold one key, speak, let go. No training, no complicated setup, and it works in every app you already use.',
    '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  ],
  [
    'Private by design',
    'No accounts, no servers of ours, no tracking. Your settings, words and history stay on your computer.',
    '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  ],
  [
    'Made for many voices',
    'Works on macOS and Windows and understands 40+ languages, including Bengali, Hindi and Urdu.',
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  ],
];

export function aboutPage(ctx: AboutContext): string {
  const { esc } = ctx;
  const socials = CREATOR.socials.filter((s) => s.url);
  return `
    <section class="hero">
      <div class="hero-text">
        <div class="eyebrow">About</div>
        <h1 class="display">Typing should<br/>be free.</h1>
        <p class="muted lead">KothaFlow turns your voice into clean text in any app, without the monthly bill.
        <i>Kotha</i> (কথা) means “words” or “speech” in Bengali.</p>
      </div>
      <div class="hero-orb">${ctx.orb('idle')}<div class="orb-caption">Your voice, your words</div></div>
    </section>

    <section class="grid-about">
      <div class="card creator">
        <div class="avatar">${ctx.orb()}<span>${esc(CREATOR.initials)}</span></div>
        <div class="eyebrow">${esc(CREATOR.role)}</div>
        <h2 class="big">${esc(CREATOR.name)}</h2>
        <div class="socials">
          ${socials
            .map(
              (s) => `
            <button class="btn social" data-link="${esc(s.url)}" title="${esc(s.label)}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${s.icon}</svg>
              ${esc(s.handle || s.label)}
            </button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="card mission">
        <div class="eyebrow">Why KothaFlow exists</div>
        <p class="mission-lead">Voice typing shouldn’t be a luxury.</p>
        <p>Good dictation tools save hours every week, but the best ones charge a lot of money every month.
        I built KothaFlow so that anyone can speak instead of type, easily and accessibly, without paying for it.</p>
        <p>It uses free speech technology from Groq with your own key, and everything else stays on your own computer.
        Hold a key, say what you mean, and clean text appears wherever you’re typing.</p>
        <p class="signature">— ${esc(CREATOR.name)}</p>
      </div>
    </section>

    <section class="values">
      ${VALUES.map(
        ([title, body, icon]) => `
        <div class="card value">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
          <div class="value-title">${title}</div>
          <p class="muted">${body}</p>
        </div>`,
      ).join('')}
    </section>

    <section class="card about-foot">
      <div>
        <div class="row-title">KothaFlow ${esc(ctx.version)}</div>
        <div class="row-hint">Free to use · MIT license · Speech by Groq · Made by ${esc(CREATOR.name)}.</div>
      </div>
      <button class="btn ghost" data-goto="guide">Read the guide</button>
    </section>`;
}
