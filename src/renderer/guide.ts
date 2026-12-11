// "Guide" page: free setup walkthrough and documentation for every feature.

export interface GuideContext {
  isMac: boolean;
  hotkey: string;
  wakeWord: string;
  kbd: (label: string) => string;
  esc: (s: unknown) => string;
}

interface Section {
  id: string;
  title: string;
  body: string;
}

function steps(items: [string, string][]): string {
  return `<ol class="g-steps">${items
    .map(([t, d], i) => `<li><span class="g-num">${i + 1}</span><div><div class="step-title">${t}</div><div class="g-text">${d}</div></div></li>`)
    .join('')}</ol>`;
}

function table(head: [string, string], rows: [string, string][]): string {
  return `<table class="g-table"><thead><tr><th>${head[0]}</th><th>${head[1]}</th></tr></thead><tbody>${rows
    .map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`)
    .join('')}</tbody></table>`;
}

function faq(items: [string, string][]): string {
  return items.map(([q, a]) => `<details class="g-faq"><summary>${q}</summary><div class="g-text">${a}</div></details>`).join('');
}

function tip(text: string): string {
  return `<div class="g-tip">${text}</div>`;
}

function link(url: string, label: string): string {
  return `<a href="#" data-link="${url}">${label}</a>`;
}

export function guideSections(ctx: GuideContext): Section[] {
  const { kbd, isMac } = ctx;
  const key = kbd(ctx.hotkey);
  const wake = ctx.esc(ctx.wakeWord);
  const paste = isMac ? kbd('⌘') + ' ' + kbd('V') : kbd('Ctrl') + ' ' + kbd('V');

  return [
    {
      id: 'free-setup',
      title: 'Free setup in 5 minutes',
      body: `
        <p>KothaFlow is free. It uses <b>Groq</b>, which offers fast speech-to-text on a free plan.
        You create your own free key once, and KothaFlow does the rest.</p>
        ${steps([
          [
            'Install KothaFlow',
            isMac
              ? 'Open the <b>.dmg</b> and drag KothaFlow into Applications. If macOS says it can’t verify the developer, open System Settings → Privacy &amp; Security and click <b>Open Anyway</b>.'
              : 'Run the <b>KothaFlow Setup .exe</b>. If Windows shows “Windows protected your PC”, click <b>More info → Run anyway</b>. This appears because the app isn’t code-signed yet.',
          ],
          [
            'Create a free Groq account',
            `Go to ${link('https://console.groq.com', 'console.groq.com')} and sign up with Google, GitHub or email. No credit card is needed for the free plan.`,
          ],
          [
            'Create your API key',
            `Open ${link('https://console.groq.com/keys', 'console.groq.com/keys')}, click <b>Create API Key</b>, give it any name (for example “KothaFlow”) and copy it. It starts with <code>gsk_</code>. Groq only shows it once, so paste it right away.`,
          ],
          [
            'Paste the key into KothaFlow',
            'On the Home screen (or Settings → Groq), paste the key and click <b>Save key</b>. KothaFlow checks it with Groq before saving and stores it encrypted on your computer.',
          ],
          [
            isMac ? 'Allow Microphone and Accessibility' : 'Allow the microphone',
            isMac
              ? 'Click <b>Allow microphone</b> and <b>Allow Accessibility</b> on the Home screen, then switch KothaFlow on in System Settings → Privacy &amp; Security → Accessibility. Accessibility lets KothaFlow notice your talk key in other apps and paste for you.'
              : 'If nothing is recorded, open Settings → Privacy &amp; security → Microphone and make sure desktop apps may use the microphone.',
          ],
          ['Start talking', `Click where you want to type, hold ${key}, speak, and let go. Your words appear at the cursor.`],
        ])}
        ${tip('Your key is only used between your computer and Groq. Never share it. If it leaks, delete it at console.groq.com/keys and create a new one.')}`,
    },
    {
      id: 'free-limits',
      title: 'Free plan limits',
      body: `
        <p>Groq’s free plan has hourly and daily limits. For speech, it is roughly <b>2 hours of audio per hour</b> and
        <b>8 hours of audio per day</b>, which is far more than most people dictate. Each recording counts as at least 10 seconds.</p>
        <p>The <b>Groq free usage</b> card on Home shows how much you’ve used this hour and today, and when it frees up.
        Limits can change; see ${link('https://console.groq.com/settings/limits', 'your limits on Groq')}.</p>
        ${table(
          ['If this happens…', 'KothaFlow does this'],
          [
            ['The speech limit is reached', 'The pill shows “Groq free limit reached” with how long to wait. Nothing is pasted.'],
            ['The text clean-up limit is reached', 'Your words are still pasted, with basic on-device clean-up instead of AI polish.'],
            ['You want more room', 'Switch the clean-up model to <b>llama-3.1-8b-instant</b> in Style. It has the highest free limits.'],
          ],
        )}`,
    },
    {
      id: 'talking',
      title: 'Talking',
      body: `
        ${table(
          ['Action', 'How'],
          [
            ['Dictate', `Hold ${key}, speak, release.`],
            ['Hands-free (long dictation)', `Double-tap ${key} quickly. Talk as long as you like, then tap ${key} once to finish.`],
            ['Cancel', `Press ${kbd('Esc')} while recording. Nothing is sent or pasted.`],
            ['Where text goes', 'Wherever your blinking cursor is: any app, browser, chat or editor.'],
            ['Paste the last result again', `Use the menu-bar/tray icon → <b>Copy last dictation</b>, then ${paste}.`],
          ],
        )}
        <p>While you talk, a small black <b>pill</b> appears at the bottom of the screen. Its orb grows with your voice.
        When you let go it shows “Transcribing…” and “Polishing…”, then disappears as the text is pasted.</p>
        ${tip('Pick a talk key you rarely type with. It keeps its normal job, so a letter key would also type that letter. Change it in Settings → Talking.')}`,
    },
    {
      id: 'formatting',
      title: 'Smart formatting',
      body: `
        <p>With <b>AI clean-up</b> on, KothaFlow removes “um”s, stutters and false starts, adds punctuation and capitals, and
        writes numbers, emails and dates properly. You can switch each feature on or off in <b>Style</b>.</p>
        ${table(
          ['You say', 'You get'],
          [
            ['“um so send it tomorrow”', 'Send it tomorrow.'],
            ['“coffee at 2, actually 3”', 'Coffee at 3. <span class="muted">(backtrack)</span>'],
            ['“one eggs two milk three bread”', '1. Eggs<br/>2. Milk<br/>3. Bread'],
            ['“sounds good new line thanks”', 'Sounds good<br/>Thanks'],
            ['“…new paragraph…”', 'Starts a new paragraph'],
            ['“see you soon press enter”', 'Pastes “See you soon” and presses Enter. Great for chats.'],
          ],
        )}`,
    },
    {
      id: 'command-mode',
      title: 'Command Mode',
      body: `
        <p>Ask KothaFlow to rewrite or write text for you, by voice.</p>
        ${steps([
          ['Select some text', 'Highlight a sentence, paragraph or email in any app.'],
          ['Hold your talk key and say the wake phrase', `Start with “Hey ${wake}”, then your instruction.`],
          ['Let go', 'The selection is replaced with the rewritten version.'],
        ])}
        ${table(
          ['Try saying', 'Result'],
          [
            [`“Hey ${wake}, make this more formal”`, 'A polished, professional version'],
            [`“Hey ${wake}, translate this to Bengali”`, 'The text in Bengali'],
            [`“Hey ${wake}, make it shorter”`, 'A concise version'],
            [`“Hey ${wake}, fix the grammar”`, 'Corrected text'],
            [`“Hey ${wake}, write a polite reply saying I’ll join at 5”`, 'With nothing selected, it writes new text at your cursor'],
          ],
        )}
        ${tip(`You can change the wake word in Settings → Command Mode. Choose a word the speech engine hears easily.`)}`,
    },
    {
      id: 'styles',
      title: 'Styles',
      body: `
        <p>A style decides how your words are polished. Pick one in <b>Style</b>; it applies to every dictation.</p>
        ${table(
          ['Style', 'Best for'],
          [
            ['Clean', 'Anything: neutral, tidy text'],
            ['Email', 'Paragraphs, greeting and a polite tone'],
            ['Chat', 'Short, casual messages for WhatsApp, Messenger or Slack'],
            ['AI prompt', 'Clear, structured instructions for ChatGPT, Claude or Gemini'],
            ['Notes', 'Bullet points'],
            ['Custom', 'Your own rules, e.g. “British spelling, no exclamation marks”'],
          ],
        )}`,
    },
    {
      id: 'dictionary',
      title: 'Dictionary & Snippets',
      body: `
        <p><b>Dictionary</b> teaches KothaFlow names, brands and jargon. Add how a word should be written, and optionally how it tends
        to be heard. For example, “n eight n” is written as <b>n8n</b>. Dictionary words are also sent to Groq as hints so they’re recognised correctly.</p>
        <p><b>Snippets</b> paste longer text from a short phrase. Add “my booking link” → your full link, and saying “my booking link”
        pastes it. Snippets also work inside a longer sentence.</p>`,
    },
    {
      id: 'language-mic',
      title: 'Language & microphone',
      body: `
        <p>In <b>Settings → Talking</b>, choose <b>Auto-detect</b> or a specific language (40+ supported, including Bengali, Hindi and Urdu).
        Picking a language helps when you speak with an accent or when auto-detect guesses wrong.</p>
        <p>Choose which <b>microphone</b> to use. Click <b>Refresh</b> after plugging in a new headset.
        You can also switch the speech model: <b>Turbo</b> is faster, <b>Large v3</b> is slightly more accurate.</p>`,
    },
    {
      id: 'insights',
      title: 'Insights & history',
      body: `
        <p><b>Home</b> shows your speaking speed, fixes made, total words, your word mix by style, a 14-day chart and your daily streak.</p>
        <p><b>History</b> keeps your past dictations so you can search, copy or delete them. You can pause saving, clear everything,
        or limit how many are kept in Settings → Your data.</p>`,
    },
    {
      id: 'privacy',
      title: 'Privacy & your data',
      body: `
        <p>Your audio and text go <b>only to Groq</b>, using your own key, at the moment you dictate. KothaFlow has no servers, accounts,
        analytics or tracking.</p>
        <p>Everything else stays on your computer in
        <code>${isMac ? '~/Library/Application Support/KothaFlow' : '%APPDATA%\\KothaFlow'}</code>.
        You can open that folder, or export and import your settings, dictionary and snippets, from Settings → Your data.
        Your API key is never exported.</p>`,
    },
    {
      id: 'troubleshooting',
      title: 'Troubleshooting',
      body: faq([
        [
          'Nothing happens when I hold the key',
          isMac
            ? 'Check Accessibility: System Settings → Privacy &amp; Security → Accessibility → KothaFlow must be on. After an update, remove KothaFlow there with “−” and add it again.'
            : 'Make sure KothaFlow is running (look for its icon in the system tray). Some antivirus tools block keyboard listeners; allow KothaFlow if asked.',
        ],
        [
          'The pill appears but no text is pasted',
          `Click inside a text box first so there’s a blinking cursor.${isMac ? ' Accessibility permission is also needed for pasting.' : ' Windows can’t paste into apps running as Administrator unless KothaFlow also runs as Administrator.'}`,
        ],
        ['It says “No speech heard”', 'Check the microphone in Settings → Talking, speak a little louder, or hold the key a moment longer.'],
        ['The wrong language comes out', 'Choose your language instead of Auto-detect in Settings → Talking.'],
        ['“Groq rejected the API key”', 'The key was deleted or mistyped. Create a new one at console.groq.com/keys and save it in Settings.'],
        ['“Groq free limit reached”', 'Wait for the time shown, or check the usage card on Home. Limits reset every hour and every day.'],
        ['My talk key types a character', 'That key still does its normal job. Choose a modifier like Right Option/Alt or Right Ctrl, or a spare key like F13.'],
      ]),
    },
    {
      id: 'shortcuts',
      title: 'Quick reference',
      body: table(
        ['Shortcut', 'What it does'],
        [
          [`Hold ${key}`, 'Talk, release to paste'],
          [`Double-tap ${key}`, 'Hands-free recording; tap again to stop'],
          [kbd('Esc'), 'Cancel recording'],
          [`Select text + “Hey ${wake}, …”`, 'Command Mode'],
          ['“new line” / “new paragraph”', 'Line breaks'],
          ['“… press enter”', 'Paste and press Enter'],
        ],
      ),
    },
  ];
}

export function guidePage(ctx: GuideContext): string {
  const sections = guideSections(ctx);
  return `
    <section class="hero guide-hero">
      <div class="hero-text">
        <div class="eyebrow">Guide</div>
        <h1 class="display">Everything you need,<br/>for free.</h1>
        <p class="muted lead">Set up KothaFlow with a free Groq key, then learn every feature in a few minutes.</p>
      </div>
    </section>
    <div class="guide">
      <nav class="g-toc">
        <div class="eyebrow">On this page</div>
        ${sections.map((s, i) => `<button data-scroll="g-${s.id}"><span>${String(i + 1).padStart(2, '0')}</span>${s.title}</button>`).join('')}
      </nav>
      <div class="g-body">
        ${sections
          .map(
            (s, i) => `
          <section class="card g-section" id="g-${s.id}">
            <div class="eyebrow">${String(i + 1).padStart(2, '0')}</div>
            <h2 class="big">${s.title}</h2>
            ${s.body}
          </section>`,
          )
          .join('')}
      </div>
    </div>`;
}
