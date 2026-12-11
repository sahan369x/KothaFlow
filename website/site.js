// KothaFlow website interactions (no dependencies).
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cfg = window.KOTHA || {};
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------- theme ----------------
  $('#themeBtn')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('kf-theme', next);
  });

  // ---------------- nav ----------------
  const nav = $('#nav');
  const onScroll = () => nav?.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  $('#menuBtn')?.addEventListener('click', () => $('#navLinks').classList.toggle('open'));
  $$('#navLinks a').forEach((a) => a.addEventListener('click', () => $('#navLinks').classList.remove('open')));

  // ---------------- reveal on scroll ----------------
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
  );
  $$('.reveal').forEach((el) => io.observe(el));

  // ---------------- hero orb follows the cursor ----------------
  const heroOrb = $('#heroOrb');
  const heroVisual = $('#heroVisual');
  if (heroOrb && heroVisual && !reduce) {
    addEventListener('pointermove', (e) => {
      const r = heroVisual.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth;
      const dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
      heroOrb.style.transform = `translate(${dx * 30}px, ${dy * 30}px) rotate(${dx * 20}deg)`;
    });
  }

  // ---------------- apps marquee ----------------
  const apps = ['Gmail', 'Slack', 'WhatsApp', 'ChatGPT', 'Claude', 'Notion', 'Google Docs', 'Word', 'VS Code', 'Cursor', 'Messenger', 'Outlook', 'Telegram', 'Discord', 'Figma', 'Linear', 'Excel', 'Any text box'];
  const mq = $('#marquee');
  if (mq) mq.innerHTML = [...apps, ...apps].map((a) => `<span>${a}</span>`).join('');

  // ---------------- downloads (OS aware) ----------------
  const repo = cfg.repo || '';
  const releaseUrl = (file) => `https://github.com/${repo}/releases/latest/download/${file}`;
  const releasesPage = `https://github.com/${repo}/releases/latest`;
  // Which computer is the visitor on? (?os=win / ?os=mac / ?os=mobile overrides, for testing)
  const os = (() => {
    const forced = new URLSearchParams(location.search).get('os');
    if (['mac', 'win', 'mobile', 'other'].includes(forced)) return forced;
    const ua = navigator.userAgent;
    const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    // phones and tablets (iPadOS reports itself as a Mac, so check for touch too)
    if (/Android|iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(platform) && navigator.maxTouchPoints > 1)) return 'mobile';
    if (/Win/i.test(platform) || /Windows/i.test(ua)) return 'win';
    if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return 'mac';
    return 'other';
  })();
  const appleIcon =
    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9zM14 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>';
  const winIcon =
    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.5l7.5-1v7H3zM11.5 4.4L21 3v8.5h-9.5zM3 12.5h7.5v7L3 18.5zM11.5 12.5H21V21l-9.5-1.3z"/></svg>';
  const dl = [
    { os: 'mac', label: 'Download for Mac', sub: 'Apple Silicon', file: cfg.files?.macArm, icon: appleIcon },
    { os: 'mac', label: 'Mac (Intel)', sub: '', file: cfg.files?.macIntel, icon: appleIcon },
    { os: 'win', label: 'Download for Windows', sub: '10 / 11', file: cfg.files?.win, icon: winIcon },
  ];
  const downloads = $('#downloads');
  if (downloads) {
    const primary = os === 'win' ? 2 : 0;
    const order = os === 'win' ? [2, 0, 1] : [0, 2, 1];
    downloads.innerHTML = order
      .map((i) => {
        const d = dl[i];
        return `<a class="btn ${i === primary ? 'primary' : ''}" href="${releaseUrl(d.file)}">${d.icon}${d.label}${d.sub ? ` <span class="sub">${d.sub}</span>` : ''}</a>`;
      })
      .join('');
  }
  const hd = $('#heroDownloadText');
  if (hd) {
    hd.textContent =
      os === 'win' ? 'Download for Windows' : os === 'mac' ? 'Download for Mac' : 'Download for Mac & Windows';
    $('#heroOsIcon').innerHTML = os === 'win' ? winIcon : os === 'mac' ? appleIcon : '';
    // On Mac/Windows the hero button downloads directly; elsewhere it scrolls to all options.
    if (os === 'win') $('#heroDownload').href = releaseUrl(cfg.files.win);
    if (os === 'mac') {
      $('#heroDownload').href = releaseUrl(cfg.files.macArm);
      // Chrome/Edge can tell Intel from Apple Silicon; Safari can't, so Apple Silicon stays the default.
      navigator.userAgentData?.getHighEntropyValues?.(['architecture']).then((v) => {
        if (v.architecture === 'x86') $('#heroDownload').href = releaseUrl(cfg.files.macIntel);
      }).catch(() => {});
    }
  }
  if (os === 'mobile') {
    const note = document.createElement('p');
    note.className = 'hero-note';
    note.innerHTML = '📱 KothaFlow is a desktop app. Open this page on your <b>Mac or Windows computer</b> to install it.';
    downloads?.after(note);
  }
  const ver = $('#ver');
  if (ver) ver.textContent = cfg.version || '';
  const all = $('#allReleases');
  if (all) all.href = releasesPage;

  // ---------------- socials ----------------
  const socials = $('#socials');
  if (socials) {
    const items = [
      cfg.instagram && {
        url: cfg.instagram,
        label: '@' + cfg.instagram.replace(/\/$/, '').split('/').pop(),
        icon: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/>',
      },
      cfg.facebook && {
        url: cfg.facebook,
        label: 'Facebook',
        icon: '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>',
      },
    ].filter(Boolean);
    socials.innerHTML = items
      .map(
        (s) =>
          `<a class="btn" href="${s.url}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${s.icon}</svg>${s.label}</a>`,
      )
      .join('');
  }

  // ---------------- style switcher with typewriter ----------------
  const STYLES = [
    ['Clean', 'um so I think we should uh push the launch to next week because the the docs aren\'t ready', 'I think we should push the launch to next week because the docs aren’t ready.'],
    ['Email', 'hi sam thanks for the update can we move the call to friday at 3 instead let me know thanks', 'Hi Sam,\n\nThanks for the update. Can we move the call to Friday at 3 instead?\n\nLet me know. Thanks!'],
    ['Chat', 'yeah that sounds good see you there around 7 i guess', 'Yeah that sounds good, see you there around 7'],
    ['AI prompt', 'make me a landing page it should be dark mode and have like a pricing section with three plans and a faq', 'Build a landing page with:\n- Dark mode design\n- A pricing section with three plans\n- An FAQ section'],
    ['Notes', 'so in the meeting we decided to ship on monday sara owns the docs and we need to fix the login bug first', '- Ship on Monday\n- Sara owns the docs\n- Fix the login bug first'],
  ];
  const tabs = $('#styleTabs');
  const baIn = $('#baIn');
  const baOut = $('#baOut');
  let typeTimer = 0;
  let styleIdx = 0;
  let autoTimer = 0;
  function showStyle(i, user) {
    styleIdx = i;
    $$('#styleTabs button').forEach((b, j) => b.classList.toggle('active', j === i));
    const [, said, wrote] = STYLES[i];
    baIn.textContent = '“' + said + '”';
    clearInterval(typeTimer);
    if (reduce) {
      baOut.textContent = wrote;
      return;
    }
    let n = 0;
    baOut.innerHTML = '<span class="caret"></span>';
    typeTimer = setInterval(() => {
      n += 2;
      baOut.textContent = wrote.slice(0, n);
      baOut.insertAdjacentHTML('beforeend', '<span class="caret"></span>');
      if (n >= wrote.length) clearInterval(typeTimer);
    }, 22);
    if (user) {
      clearInterval(autoTimer);
      autoTimer = 0;
    }
  }
  if (tabs) {
    tabs.innerHTML = STYLES.map((s) => `<button>${s[0]}</button>`).join('');
    $$('#styleTabs button').forEach((b, i) => b.addEventListener('click', () => showStyle(i, true)));
    showStyle(0);
    autoTimer = setInterval(() => showStyle((styleIdx + 1) % STYLES.length), 6000);
  }

  // ---------------- features ----------------
  const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const FEATURES = [
    ['Hold to talk', 'Hold your key, speak, let go. Text lands at your cursor in any app.', '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', 'Hold ⌥ → speak → release', 'wide'],
    ['Hands-free', 'Double-tap to lock recording on. Tap again to stop.', '<path d="M7 11V6a5 5 0 0 1 10 0v5"/><rect x="4" y="11" width="16" height="10" rx="2"/>'],
    ['Auto clean-up', 'Removes ums and false starts, adds punctuation and capitals.', '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>'],
    ['Backtrack', 'Change your mind mid-sentence. KothaFlow keeps only the correction.', '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', '“at 2, actually 3” → at 3'],
    ['Smart lists', 'Say “one… two… three…” and get a tidy numbered list.', '<path d="M10 6h10M10 12h10M10 18h10M4 6h1M4 12h1M4 18h1"/>'],
    ['Voice commands', '“new line”, “new paragraph”, and “press enter” to send.', '<path d="M4 17l6-6-6-6M12 19h8"/>'],
    ['Command Mode', 'Select text and say “Hey Kotha, make this formal”.', '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>', '', 'wide'],
    ['Styles', 'Clean, Email, Chat, AI prompt, Notes, or your own.', '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.4-.7-.4-1.2 0-.9.8-1.7 1.7-1.7H16a6 6 0 0 0 6-6c0-4.4-4.5-8.2-10-8.2z"/>'],
    ['Dictionary', 'Teach names, brands and jargon so they’re always right.', '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>', '“n eight n” → n8n'],
    ['Snippets', 'Say a short phrase, paste a full link, address or intro.', '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4"/>'],
    ['40+ languages', 'Auto-detect, or pick Bengali, Hindi, Urdu, Spanish…', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'],
    ['Insights', 'Words per minute, streaks, word mix and time saved.', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
    ['Searchable history', 'Every dictation saved locally. Copy, search, delete.', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
    ['Pick your mic', 'Choose any microphone or headset.', '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>'],
    ['Usage bar', 'See your free Groq audio limit and when it resets.', '<path d="M3 12h4l3-8 4 16 3-8h4"/>'],
    ['Private & local', 'No account, no servers, no tracking.', '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'],
  ];
  const fg = $('#featureGrid');
  if (fg) {
    fg.innerHTML = FEATURES.map(
      ([t, d, icon, ex, cls], i) => `
      <div class="card feature reveal ${cls || ''} d${i % 4}">
        ${I(icon)}
        <div class="t">${t}</div>
        <p>${d}</p>
        ${ex ? `<div class="ex">${ex}</div>` : ''}
      </div>`,
    ).join('');
    $$('#featureGrid .reveal').forEach((el) => io.observe(el));
  }

  // ---------------- command mode animation ----------------
  const ORIGINAL = 'hey so i cant make it tmrw, something came up. can we do thursday instead?';
  const COMMANDS = [
    ['make this more formal', 'Hello, unfortunately I won’t be able to make it tomorrow as something has come up. Would Thursday work for you instead?'],
    ['make it shorter', 'Can’t make tomorrow — could we do Thursday?'],
    ['translate this to Bengali', 'আমি কাল আসতে পারব না, একটা কাজ পড়ে গেছে। বৃহস্পতিবার করা যায়?'],
    ['add a friendly apology', 'Hey! So sorry, I can’t make it tomorrow — something came up. Could we do Thursday instead? Thanks for understanding!'],
  ];
  const cmdList = $('#cmdList');
  const cmdDoc = $('#cmdDoc');
  const cmdPill = $('#cmdPill');
  const cmdLabel = $('#cmdLabel');
  let cmdBusy = false;
  let cmdIdx = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function runCommand(i) {
    if (cmdBusy) return;
    cmdBusy = true;
    cmdIdx = i;
    $$('#cmdList button').forEach((b, j) => b.classList.toggle('active', j === i));
    cmdDoc.innerHTML = `<mark>${ORIGINAL}</mark>`;
    await wait(500);
    cmdPill.style.opacity = 1;
    cmdPill.classList.remove('processing');
    cmdLabel.textContent = `“Hey Kotha, ${COMMANDS[i][0]}”`;
    await wait(1600);
    cmdPill.classList.add('processing');
    cmdLabel.textContent = 'Rewriting…';
    await wait(900);
    cmdPill.style.opacity = 0;
    cmdDoc.innerHTML = `<mark style="background:transparent">${COMMANDS[i][1]}</mark>`;
    await wait(300);
    cmdBusy = false;
  }
  if (cmdList) {
    cmdList.innerHTML = COMMANDS.map((c) => `<button>“Hey Kotha, ${c[0]}”</button>`).join('');
    $$('#cmdList button').forEach((b, i) => b.addEventListener('click', () => runCommand(i)));
    cmdDoc.innerHTML = `<mark>${ORIGINAL}</mark>`;
    let started = false;
    new IntersectionObserver((es) => {
      if (es[0].isIntersecting && !started) {
        started = true;
        runCommand(0);
        setInterval(() => {
          if (!cmdBusy && document.visibilityState === 'visible') runCommand((cmdIdx + 1) % COMMANDS.length);
        }, 7000);
      }
    }).observe(cmdDoc);
  }

  // ---------------- insights animation ----------------
  const grid = $('#insightsGrid');
  if (grid) {
    // build static elements
    const spark = $('#spark');
    const sparkVals = [40, 12, 55, 98, 70, 4, 18, 22, 35, 86, 72, 20, 58, 44];
    spark.innerHTML = sparkVals.map(() => '<i></i>').join('');
    const BD = [
      ['AI prompts', 46, '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/>', 'var(--t1)'],
      ['Emails', 31, '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', 'var(--t2)'],
      ['Chat messages', 13, '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>', 'var(--t3)'],
      ['Notes', 7, '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>', 'var(--t3)'],
      ['Commands', 3, '<path d="M4 17l6-6-6-6M12 19h8"/>', 'var(--t3)'],
    ];
    $('#bd').innerHTML = BD.map(
      ([label, pct, icon, color]) =>
        `<div class="bd-row">${I(icon)}<div class="bd-bar" data-w="${Math.max(pct * 0.62, 10)}" style="background:${color}">${pct}%</div><span class="bd-label">${label}</span></div>`,
    ).join('');
    const heat = $('#heat');
    const cells = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 16 * 7; i++) {
      const recent = i > 16 * 7 - 24;
      const v = recent ? 1 + Math.floor(rnd() * 4) : rnd() < 0.3 ? 0 : 1 + Math.floor(rnd() * 4);
      cells.push(`<i class="${v ? 'l' + v : ''}" style="transition-delay:${(i * 6) % 900}ms"></i>`);
    }
    heat.innerHTML = cells.join('');

    let done = false;
    new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting || done) return;
        done = true;
        $('#streakCard').classList.add('in');
        $('#gaugeFill').style.strokeDasharray = '79 100';
        $$('#spark i').forEach((b, i) => setTimeout(() => (b.style.height = sparkVals[i] + '%'), i * 40));
        $$('#bd .bd-bar').forEach((b, i) => setTimeout(() => (b.style.width = b.dataset.w + '%'), 200 + i * 120));
        $$('[data-count]', grid).forEach((el) => {
          const target = +el.dataset.count;
          const t0 = performance.now();
          const step = (t) => {
            const p = Math.min(1, (t - t0) / 1600);
            const e = 1 - Math.pow(1 - p, 3);
            el.textContent = Math.round(target * e).toLocaleString();
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      },
      { threshold: 0.25 },
    ).observe(grid);
  }

  // ---------------- savings calculator ----------------
  const wr = $('#wordsRange'),
    wp = $('#wpmRange'),
    sp = $('#speakRange');
  function calc() {
    const words = +wr.value,
      wpm = +wp.value,
      speak = +sp.value;
    [wr, wp, sp].forEach((r) => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%'));
    $('#wordsVal').textContent = words.toLocaleString() + ' words';
    $('#wpmVal').textContent = wpm + ' wpm';
    $('#speakVal').textContent = speak + ' wpm';
    // working days per year ≈ 230
    const minutesSavedPerDay = Math.max(0, words / wpm - words / speak);
    const hours = (minutesSavedPerDay * 230) / 60;
    $('#hoursSaved').textContent = Math.round(hours).toLocaleString() + 'h';
    $('#daysSaved').textContent = Math.round(hours / 8).toLocaleString();
  }
  if (wr) {
    [wr, wp, sp].forEach((r) => r.addEventListener('input', calc));
    calc();
  }

  // ---------------- active nav link on scroll ----------------
  const sections = $$('section[id], header[id]');
  const links = $$('#navLinks a[href^="#"]');
  addEventListener(
    'scroll',
    () => {
      let cur = '';
      for (const s of sections) if (s.getBoundingClientRect().top < 120) cur = s.id;
      links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
    },
    { passive: true },
  );
})();
