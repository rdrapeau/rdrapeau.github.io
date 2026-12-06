# rdrapeau.github.io Technical Documentation

## Overview
This is a static GitHub Pages site hosting personal project showcases, mapped to the custom domain **[drapeau.dev](https://drapeau.dev)**.

## Architecture

### Main Site (`index.html`)
- Static HTML with inline CSS and vanilla JavaScript
- Automatic dark mode via `prefers-color-scheme: dark` and native root `color-scheme: light dark` with dual adaptive `<meta name="theme-color">` for OS chrome tinting.
- Scroll-triggered fade-in animations with `prefers-reduced-motion` accessibility support
- **Segmented Site Navigation Tabs**: Deep-linkable tabs (`#projects`, `#writing`, `#patents`, `#research`) with sliding active pill state, keyboard shortcuts (`1` for Projects, `2` for Writing & Talks, `3` for Patents, `4` for Research), and hash history synchronization.
- **Native View Transitions API**: Progressive enhancement tab switching using `document.startViewTransition()` with `.tab-content.active-panel` animations and strict `prefers-reduced-motion` compliance.
- **Searchable Hidden Tabs (`hidden="until-found"`)**: Inactive tab sections use native `hidden="until-found"` instead of `display: none;`, making all text across Writing, Patents, and Research searchable via browser Find-in-Page (Ctrl/Cmd+F). Panels listen for the `beforematch` event to automatically switch tabs when matches are found.
- **Speculation Rules API**: Uses `<script type="speculationrules">` to moderately prefetch internal subprojects upon user hover/intent, enabling near-instant subproject navigation.
- **Progressive Web App (PWA) Manifest**: Linked `./manifest.webmanifest` defining standalone display mode, application shortcuts, theme colors, and icons for native installability.
- **Modern Typography & Rendering Performance**: Headings styled with `text-wrap: balance` and body copy with `text-wrap: pretty`. Project cards leverage `content-visibility: auto` with `contain-intrinsic-size: auto 160px` for off-screen rendering optimization and `container-type: inline-size` for responsive card layouts.
- **Core Web Vitals & LCP Optimization**: Hero avatar (`img.headshot`) tagged with `fetchpriority="high"` for prioritized network discovery and paint.
- **Schema.org JSON-LD Structured Data**: Embedded semantic microdata graphs (`Person`, `ProfilePage`, `ScholarlyArticle`, `Patent`) for rich search indexing and entity association.
- **Interactive "Show, Don't Tell" Micro-Visualizers**: Zero-dependency HTML5 Canvas simulation preview widgets embedded on project cards (Monte Carlo fan charts, exposure fusion scrubbers, stroke telemetry, and color quantization) with real-time pointer scrubbing and high-DPI retina scaling.
- **Academic Research, Patent & Writing Catalogs**: Displays 9 projects, 5 writing pieces/talks, 10 Stripe inventions/patents, and 5 peer-reviewed publications with Google Scholar / Google Patents integration, venue pills, status badges, and direct citation links.
- **1-Click BibTeX Citation Modal**: Accessible native `<dialog id="bibtex-dialog">` modal populated dynamically from `BIBTEX_DATA` dictionary with pre-formatted BibTeX citations, 1-click clipboard copy (`#bibtex-copy-btn`) with feedback state, Google Scholar outbound link, keyboard focus trapping, Escape/backdrop dismissal, and focus restoration to the trigger button.
- **Custom 1200×630 OpenGraph Social Preview Card (`og:image`)**: High-fidelity 1200×630 pixel OpenGraph preview card (`og-image.png`) with standard 1.91:1 aspect ratio, custom dark slate aesthetics, portrait avatar glow, brand identity badges (Stripe, French flag Easter egg), 4 catalog pillars (Projects, Writing, Patents, Research), and tech chips. Linked via Open Graph metadata (`og:image`, `og:image:width`, `og:image:height`, `og:image:alt`) and Twitter Card (`twitter:card="summary_large_image"`).
- **Security Hardening (Permissions-Policy & Anti-Clickjacking Frameguard)**:
  - **Permissions-Policy**: Explicitly denies sensitive hardware and tracking browser capabilities via `<meta http-equiv="Permissions-Policy" content="camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=(), browsing-topics=(), interest-cohort=()">`.
  - **Frame-Busting Clickjacking Defense**: Embedded early in `<head>` to detect frame embedding (`window.top !== window.self`). Automatically breaks out of frames by redirecting `window.top.location` or suppresses rendering with `document.documentElement.style.display = 'none'` when sandboxed, preventing clickjacking and UI redressing attacks without requiring server-side HTTP headers.
- **Self-Hosted Typography & Zero-External-Origins CSP**:
  - **Self-Hosted WOFF2 Fonts**: Main site serves vendored variable WOFF2 fonts from `./assets/fonts/` for **Inter** (weights 100–900, Latin & Latin-Ext) and **JetBrains Mono** (weights 100–800, Latin & Latin-Ext, plus Italic). Eliminates external network round-trips to Google Fonts.
  - **Font Preloading**: Preloads primary Latin subsets (`./assets/fonts/inter-latin.woff2` and `./assets/fonts/jetbrains-mono-latin.woff2`) for zero render-blocking FOIT/CLS.
  - **Tightened Content Security Policy**: Eliminates `fonts.googleapis.com` and `fonts.gstatic.com` from `style-src`, `connect-src`, and `font-src`, locking font delivery strictly down to `'self' data:`.
- **Accessibility & Inclusive Design (WCAG 2.1 & 2.2 Level AA)**:
  - **Skip-to-Content Link**: Keyboard focusable `.skip-link` immediately inside `<body>` targeting `<main id="main-content">`.
  - **Landmarks & WAI-ARIA**: Tab navigation enclosed in `<nav class="site-tabs-nav" aria-label="Portfolio Sections">`; portfolio panels enclosed in `<main id="main-content">`; filter bar declares `role="toolbar"` and dynamic `aria-pressed` states.
  - **Roving Tabindex Keyboard Navigation**: Tabs implement roving `tabindex="0"` / `tabindex="-1"` with arrow key cycling, numeric shortcuts (`1`, `2`, `3`, `4`), and `Home` / `End` key boundary jumps.
  - **Heading Hierarchy**: Semantic heading structure without skips: H1 (`header h1`) &rarr; H2 (`section h2`) &rarr; H3 (`h3.project-name` across all 29 portfolio cards).
  - **Canvas Visualizer Semantics**: Interactive preview canvases declare `role="img"` and descriptive `aria-label` attributes.
- **Machine-Readable AI Standards (`llms.txt` & `llms-full.txt`)**:
  - Hosted at root `/llms.txt` adhering to [llmstxt.org](https://llmstxt.org) standard with structured markdown indexing bio, projects, writings, patents, and papers.
  - Companion `/llms-full.txt` provides the complete unabridged dossier for token-efficient LLM context window ingestion without extra requests.
  - Linked in `index.html` head via `<link rel="alternate" type="text/markdown" href="./llms.txt" title="LLM Summary">`.
  - Configured in `robots.txt` with `Disallow: /` and `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">` for privacy preservation, while serving `llms.txt` and `llms-full.txt` directly.
- Displays project cards sorted dynamically by last updated build date
- Uses JavaScript `fetch()` to load `./<project>/build-info.json` from each project directory
- **Path-Relative Design**: All links, images, and fetch requests use relative paths (`./`) so the site functions identically at the root domain (`drapeau.dev/`) or within preview subdirectories (`drapeau.dev/preview/pr-<number>/`).

### Build Date System
Each project generates a `build-info.json` file during its build process containing:
```json
{
  "buildDate": "Jan 2026",
  "timestamp": "2026-01-30T06:11:21.889Z"
}
```

The main `index.html` fetches these files and sorts the project cards dynamically by descending timestamp.

### Projects
- **fi_sim** - Vue 3 + Vite financial projection simulator & scenario modeler (`base: './'`)
- **org_planning** - Vite + React app for Monte Carlo org planning simulations (`base: './'`)
- **connections** - Next.js app (static export to `out/` directory)
- **stitch_by_number** - Vite + React + TypeScript app for needlepoint design (`base: './'`)
- **photo_stacker** - Vite + React + TypeScript app for HDR exposure fusion (`base: './'`)
- **rowing_performance** - Vite + React + Tailwind app for Concept2 rowing analytics (`base: './'`)
- **External GitHub Showcases** - Direct portfolio cards with static timestamp sorting and interactive Canvas visualizers for [Advent of Code](https://github.com/rdrapeau/aoc), [Water Radio](https://github.com/rdrapeau/water_radio), and [1Password OPVault Extension](https://github.com/rdrapeau/1password_extension).

### Deployment & Environments

GitHub Pages is served from the **`gh-pages`** branch.

#### 1. Production Deployment (`master`)
- Workflow: `.github/workflows/static.yml`
- Triggers on: Push to `master` branch.
- Concurrency: Serialized via shared `gh-pages-write` concurrency group with `cancel-in-progress: false` to eliminate push race conditions against preview deletions.
- Action: Uses `peaceiris/actions-gh-pages` with `keep_files: true` to publish `master` to the root of `gh-pages` without wiping out active PR preview subdirectories.

#### 2. Staging & PR Previews
- Workflow: `.github/workflows/preview.yml`
- Triggers on: `pull_request` (`opened`, `synchronize`, `reopened`, `closed`).
- Concurrency: Serialized via shared `gh-pages-write` concurrency group on `deploy-preview` job to prevent simultaneous pushes to `gh-pages`.
- Action: Uses `rossjrw/pr-preview-action` to:
  - Deploy PR builds to `preview/pr-<number>/` on `gh-pages`.
  - Automatically comment on the PR with the live URL: `https://drapeau.dev/preview/pr-<number>/`.
  - Automatically clean up and delete `preview/pr-<number>/` when the PR is merged or closed.

## Directory Structure
```
rdrapeau.github.io/
├── .github/
│   └── workflows/
│       ├── static.yml           # Production deploy workflow
│       ├── preview.yml          # PR preview staging workflow
│       └── test.yml             # Automated CI test suite workflow
├── test/
│   ├── helpers.mjs              # Test utilities & HTML parser
│   ├── paths.test.mjs           # Path & asset relativity tests (Rule #2)
│   ├── subprojects.test.mjs     # Subproject integrity & build-info tests (Rule #3)
│   ├── html-structure.test.mjs  # Document structure & tab sync tests
│   ├── easter-eggs.test.mjs     # Easter egg & interactive hook tests
│   └── ci-workflows.test.mjs    # GitHub Actions workflow & concurrency tests
├── e2e/
│   ├── navigation.spec.mjs      # Tab switching, hash routing, shortcuts
│   ├── filter.spec.mjs          # Live/In-Dev/All project filtering
│   ├── interactive-visualizers.spec.mjs # Canvas rendering & scrubbing
│   ├── drapeau-easter-egg.spec.mjs      # French flag hover interaction
│   └── accessibility-responsive.spec.mjs # 2x2 grid, themes, asset sanity
├── scripts/
│   └── serve.mjs                # Lightweight zero-dependency test server
├── playwright.config.mjs        # Playwright cross-browser configuration
├── package.json                 # Node test scripts (npm test, npm run test:e2e)
├── index.html                   # Main landing page (relative paths)
├── drapeau.jpg                  # Profile headshot
├── manifest.webmanifest         # Progressive Web App manifest
├── CNAME                        # Custom domain configuration (drapeau.dev)
├── README.md                    # Repository documentation
├── TECH.md                      # Technical documentation
├── CHANGELOG.md                 # Project changelog
├── fi_sim/                      # Vite build output
│   ├── build-info.json
│   └── assets/
├── org_planning/                # Vite build output
│   ├── build-info.json
│   └── assets/
├── connections/                 # Next.js static export
│   ├── build-info.json
│   └── _next/
├── stitch_by_number/            # Vite build output
│   ├── build-info.json
│   └── assets/
├── photo_stacker/               # Vite build output
│   ├── build-info.json
│   └── assets/
└── rowing_performance/          # Vite build output
    ├── build-info.json
    └── assets/
```
