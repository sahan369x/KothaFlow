# KothaFlow social kit

HTML/CSS post templates, rendered to exact-size PNGs with the Electron that's already in `node_modules`.

```bash
node marketing/social/render.mjs marketing/social/posts/2026-12-11-free-vs-paid.html
node marketing/social/render.mjs marketing/social/posts/*.html --scale 1     # 1x instead of 2x
node marketing/social/render.mjs some.html --out /tmp/check                  # other output folder
```

- Every `.post` element in a file becomes one PNG in `out/`. One post → `out/<file>.png`; several (carousels, multi-size) → `out/<file>-<id>.png`, so give slides `id="1"`, `id="2"`, ….
- 2× by default (1080×1080 → 2160×2160). Animations are frozen at a fixed frame, and fonts and images are awaited before capture.
- Open any HTML file in a browser to preview it. The grey page background isn't part of the export.

## Folder

| Path | What |
|---|---|
| `brand.css` | tokens, light and dark (`.post.dark`), sizes and components. Every post links `../brand.css`. |
| `assets/` | copies of `orb.css`, `logo.svg`, `logo-white.svg` and `icon.png`. Never edit the originals in `src/`, `website/` or `assets/`. |
| `templates/` | reusable layouts (below) |
| `posts/<YYYY-MM-DD>-<slug>.html` | real posts: copy a template here and edit it |
| `out/` | exported PNGs |
| `render.mjs`, `lib/electron-capture.cjs` | the exporter |

## Sizes (class on `.post`)

| Class | Size | Use |
|---|---|---|
| `sq` | 1080×1080 | Instagram/Facebook square, carousels |
| `pt` | 1080×1350 | portrait 4:5 feed |
| `st` | 1080×1920 | story or reel cover; put content in `.safe`, which keeps the top and bottom 250px clear |
| `og` | 1200×630 | link preview |

## Templates

| File | Layout |
|---|---|
| `statement.html` | big statement with the orb, in all four sizes |
| `price-compare.html` | Wispr Flow vs KothaFlow, with the required fine print (pt) |
| `bangla-first.html` | Bangla headline, recording pill and pasted Bangla text (sq) |
| `feature-spotlight.html` | Command Mode with an app window mock (pt) |
| `before-after.html` | messy speech → clean text, showing backtrack (sq) |
| `setup-carousel.html` | 5 slides: cover, 3 steps, end card (sq) |
| `quote-mission.html` | the creator's mission quote, dark (pt) |
| `posts/2026-12-11-officially-live.html` | launch post: laptop on a pedestal with a gradient CTA (pt) |

Components in `brand.css`: `.display` (`.xl .l .m .s`, `.soft`, `.teal`), `.eyebrow`, `.lede`, `.fine`, `.bn` (Bangla), `.badge`, `.btn`, `kbd`, `.card` (`.white`, `.ink`), `.lockup` (logo and wordmark), `.foot`, `.orb.big`, `.rec` (recording pill), `.win` (app window), `.ticks`, `.caret`, `.strike`, `.um`, `.dots`, `.counter`.

## Brand rules

- **Message:** every post says it's free (৳0, no subscription, no card, no bKash or Nagad), says it supports Bangla, or both. Lead with Bangla and put English second.
- **Look:** calm, premium and minimal, with one idea per post and lots of white space. Headlines are weight 500 with about -0.045em tracking. Eyebrows are uppercase and muted. Teal is for data and accents, ink black is for actions, and the monochrome orb is the signature.
- **Accent:** a blue→purple gradient (`#3d63ff → #8b45f0`) is allowed only as a small accent (a CTA, an edge line or a sparkle). Everything else stays black, white or grey.
- **Bangla:** use the `.bn` class. Never set `lang="bn"` on `<html>`, or English text falls back to the Bangla font's Latin letters. The font is Kohinoor Bangla, built into macOS, with Hind Siliguri and Noto Sans Bengali used first if they're installed. Bangla text gets no negative tracking and more line-height.
- **Honesty:** use only the facts in the product brief. Don't invent stats, user counts, reviews, testimonials or website URLs. KothaFlow has no website URL yet, so use "Mac · Windows" or `@sahan_islaam`. Never claim Wispr Flow lacks Bangla, or that KothaFlow runs on phones.
- **Price posts** must carry this fine print: "Wispr Flow prices from public third-party sources, December 2026, converted at about ৳123 per USD … Not affiliated with Wispr Flow."
- **Checks:** always look at the exported PNG for clipping, overlaps and fallback fonts before sending it.
