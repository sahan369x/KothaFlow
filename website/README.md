# KothaFlow website

A static site (plain HTML, CSS and JavaScript, no build step) that matches the desktop app's design.

| File | What it is |
|---|---|
| `index.html` | Landing page: hero, styles, features, Command Mode, Insights, savings calculator, setup, privacy, about, FAQ, downloads |
| `guide.html` | Full guide with a macOS / Windows switch |
| `config.js` | **Edit this:** GitHub repo for downloads, version, social links |
| `styles.css`, `orb.css` | Design (same colours and orb as the app) |
| `site.js` | Interactions and animations |

## Preview locally

```bash
python3 -m http.server 4173 --directory website
```

Then open http://localhost:4173.

## Deploy free on Vercel

**Option A, from GitHub (auto-deploys on every push):**
1. Push this project to GitHub.
2. On vercel.com, click **Add New → Project** and import the repository.
3. Set **Root Directory** to `website` and **Framework Preset** to **Other**. Leave the build command empty.
4. Click **Deploy**. You get a free `*.vercel.app` address.

**Option B, from the terminal:**

```bash
cd website && npx vercel --prod
```

**Alternative with no account setup:** drag the `website` folder onto https://app.netlify.com/drop.

## Download buttons

Installers are linked from GitHub Releases, which is free and has no file-size limits that would affect you. Set `repo` in `config.js` to `your-username/KothaFlow`. The buttons point to:

- `https://github.com/<repo>/releases/latest/download/KothaFlow-mac-arm64.dmg`
- `https://github.com/<repo>/releases/latest/download/KothaFlow-mac-x64.dmg`
- `https://github.com/<repo>/releases/latest/download/KothaFlow-Setup-x64.exe`

These names match `build.*.artifactName` in the app's `package.json`, so the links always serve the newest release.
