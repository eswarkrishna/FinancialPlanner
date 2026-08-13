# Changelog

All notable changes to **FinancialPlanner** are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).  
Versioning is [Semantic Versioning](https://semver.org/spec/v2.0.0.html) at the **product** level (not necessarily `package.json`).

## How to update

1. Add user-facing bullets under **`[Unreleased]`** while work is in progress.
2. On merge to `main` (or when cutting a release), move those bullets into a dated version section and clear `[Unreleased]` (or leave a placeholder).
3. Group by **Added**, **Changed**, **Fixed**, **Removed**, **Security** — omit empty sections.
4. Link PR numbers where helpful: `(#36)`.
5. Ship checklist: `docs/TASKS.md` Phase 6 · skill `sdd-commit-and-review`.

---

## [Unreleased]

### Changed

- **Canonical / `og:url` self-reference custom domain (§8)** — `VITE_SITE_URL` / `DEFAULT_SITE_URL` now point at `https://financialplanner.eswarakrishna.com`; every page's `<link rel="canonical">`, `og:url`, sitemap `<loc>`, robots `Sitemap:`, and JSON-LD URLs reference the custom domain instead of `eswarkrishna.github.io`. DNS + HTTPS verified live before the switch (per the 2026-08 ops-gate learning).

### Fixed

- **Production site URL** — restore `VITE_SITE_URL` / `DEFAULT_SITE_URL` to `https://eswarkrishna.github.io/FinancialPlanner` after `#88` pointed canonicals and the README live demo at `eswarakrishna.com` before DNS existed (NXDOMAIN). Re-point to the custom domain only after Pages custom-domain + DNS are verified live.

### Added

- **Annual bonus sweep (§4.4.5)** — yearly recurring lump prepay rules on the loan tab (bonus month 1–12, repeats every 12 months); merges with one-off staged prepays in the staged-prepay scenario; persisted in form state, scenario slots, and JSON export/import.

### Fixed

- **Goal-seek + bonus sweep (§4.4.4 / §4.4.5)** — payoff goal-seek includes expanded annual bonus events in its simulation; lump Apply no longer clears bonus sweep rules.
- **Loan-tab trust trio (§4.3.2 / §4.4.1 / §4.9.2)** — India RBI foreclosure-fee educational note (+ conditional hint when floating + fee), principal-overtakes-interest crossover KPI on the active schedule, and one-click floating rate-reset presets (+50 bps m13, −25 bps yearly ×3, illustrative repo-cycle shape).
- **Payoff goal-seek (§4.4.4)** — loan-tab inverse solver: enter a target payoff month and get the required monthly extra principal or month-1 lump (keep-EMI). Apply writes the amount into monthly cash-to-loan or a staged prepay.
- **Current EMI basis for keep-EMI schedules (§4.4.3)** — optional “Use my current EMI” on the loan tab so keep-EMI / fixed-EMI scenarios hold your contractual payment after earlier prepays instead of always using `computeEmi(principal, rate, tenure)`. Warns when the entered EMI cannot cover interest. Default remains formula EMI (goldens unchanged).
- **Loan scenario save/compare slots (§4.9.1)** — save up to 5 named scenarios per locale in browser localStorage on the loan tab, load or delete them, and compare current inputs against saved slots side by side (EMI, payoff month, total interest, total paid — each recomputed with the slot's own saved scenario view).

- **Budget chart view toggle + savings-rate bands (§4.16.5)** — Monthly/Yearly toggle on the budget tab charts (yearly = monthly × 12, display-only) and a three-band savings-rate KPI indicator (red < 10%, amber 10–20%, green ≥ 20%).
- **Retirement inflation toggle (§4.11.3)** — nominal vs real (today's value) display on the retirement tab for charts, scenario comparison, and drawdown closing balances.
- **Retirement drawdown phase (§4.11.2)** — post-retirement monthly withdrawal simulation on the retirement tab: depletion year or 50+ year sustainability, drawdown chart/table, and CSV export.
- **Lumpsum calculator (§4.21)** — one-time investment tab at `/lumpsum` with annual compounding, yearly timeline, CSV/JSON export, and reference golden (₹1L, 12%, 10 years → ₹3,10,584.83).

### Added (prior)

- **Gratuity calculator (§4.20)** — statutory gratuity tab at `/gratuity` with Payment of Gratuity Act formula, ₹20 lakh cap, and reference golden (₹50k × 10 years → ₹2,88,461.54).
- **Loan schedule PDF export (§4.9, §10.80)** — Export PDF button on amortisation schedule (landscape A4 via jsPDF).
- **INR KPI lakh/crore suffix (§10.79)** — headline KPIs ≥ ₹1 lakh show compact suffix (e.g. `₹50,00,000 · 50 lakh`).

### Changed

- **Methodology trust notes (§5.2.2)** — uniform one-liner on debt, retirement, budget, strategies, strategic, and gratuity tabs.
- **Home tagline** — “suite of 11 tools” including lumpsum.
- **README** — bank-validated EMI parity documented in `docs/VALIDATION.md` (Phase 5.5).
- **Phase 5 roadmap** — all §5.1–§5.5 sign-off items complete.

### Added (prior)

- **SSY calculator (§4.19)** — Sukanya Samriddhi Yojana maturity tab at `/ssy`: girl child age, annual deposits (15-year cap), interest until age 21, yearly timeline, CSV/JSON export, and reference golden (girl age 5, ₹1.5L/year, 8.2% → ₹48,43,020.48).

### Removed

- **Release notifications (former §4.15)** — browser notification consent strip, in-app “new version” banner, service worker (`sw.js`), `version.json` polling, and related CI verify scripts.
- **Google Fonts CDN** — Inter is self-hosted via `@fontsource/inter`; CSP no longer allows `fonts.googleapis.com`.

### Fixed

- **Canonical URL double-composition (§10.59)** — built-shell `<link rel="canonical">` and `og:url` no longer duplicate the deploy base (`…/FinancialPlanner/FinancialPlanner/…`); sitemap `<loc>` values match `tabPageUrl()` for every tab.
- **User-facing copy** — removed spec references and internal scenario IDs from loan, retirement, and game UI; comparison table shows “Baseline” instead of “BASE”; prepay strategy cards use plain-language labels.

### Changed

- **Phase 5 wedge (slice 1)** — deterministic floating-rate resets on loan baseline (§4.3.1); `docs/VALIDATION.md` bank parity methodology; loan-tab privacy and methodology notes.
- **Information architecture (Phase 4)** — tab labels “Payoff strategies” and “What-if games”; canonical paths `/payoff-strategies` and `/what-if-games`; legacy `/strategies` and `/strategic` redirect client-side and via static build shells; home “suite of 6 tools” tagline above the fold.
- **Mobile UX (Phase 3)** — single-column form grid below 480px; explainer and feedback moved below calculator; INR lakh/crore echo on currency inputs; headline KPIs round to whole currency units; baseline prepay hint card; darker secondary-button text for contrast on mint background.
- **`dist/404.html`** — `robots` `noindex` so error pages are not indexed with the home canonical.
- **README (Phase 2)** — screenshot lead, value prop, GA detail in [`docs/ANALYTICS.md`](docs/ANALYTICS.md); Android maintenance-only.
- **KPI strip** — bolder teal headline numbers (`.kpi-card dd`).
- **§10 numbering** — E2E 29–39, Android 40–41 (removed duplicate collision with retired release-notification tests).
- **FEATURE-ROADMAP** — game Tier P1 frozen; US/UK maintenance mode; Android deprioritized.
- **README** — removed “Connect to GitHub” boilerplate; analytics section documents the web consent strip before GA4 loads (§5.1.2).
- **Loan & game UI copy** — baseline wording, removed internal codes from game payoff matrix, hide comparison KPI on baseline view.
- **Analytics** — virtual page views fire only after consent accept (`App.tsx`).

### Added

- **SIP calculator (§4.18, Phase 5)** — new SIP tab with monthly compounding projection, invested vs gains KPIs, yearly timeline, CSV/JSON export, and `/sip` SEO route; home tagline updated to “suite of 8 tools”.
- **PPF calculator (§4.17, Phase 5)** — new PPF tab with annual compounding maturity projection, yearly timeline, CSV/JSON export, methodology trust note, and `/ppf` SEO route; home tagline updated to “suite of 7 tools”.
- **SEO verification (`npm run verify:seo`)** — post-build check of per-route HTML shells (title, noscript, JSON-LD); browser smoke in `e2e/specs/seo-signoff.spec.ts`; ship checklist [`docs/SEO-SIGNOFF.md`](docs/SEO-SIGNOFF.md).
- **SEO path routes (SPEC v2.6 §8 / §10.52–55)** — per-calculator path URLs (`/debt`, `/retirement`, …), legacy `/?tab=` redirect, build-time HTML shells with `<noscript>` fallback, and updated sitemap canonicals.
- **SEO spec extension (SPEC v2.6, §8 / §10.52–58)** — path-slug canonical URLs, per-route HTML build shells, `<noscript>` fallback, per-tab `<h1>`, internal calculator links, and 100–200 word explainer copy per tab; research in [`docs/research/2026-07-seo-routes-noscript.md`](docs/research/2026-07-seo-routes-noscript.md).
- **Gap-fill backlog** — [`docs/research/2026-07-gap-fill-competitors.md`](docs/research/2026-07-gap-fill-competitors.md) competitor parity list; SPEC v2.5 ships first slice.
- **Prepayment fee modeling (§4.4.1)** — loan-tab fee type (`none` / flat / % of prepaid principal) with **gross interest saved** and **net savings after fee** on comparison + KPIs.
- **Reduce EMI vs Reduce Tenure panel (§4.4.2)** — side-by-side prepay strategy cards; selecting a card updates the amortisation schedule.
- **Share on Facebook (§5.1.1 / §8)** — footer control opens Facebook’s sharer for the active tab URL (`utm_source=facebook`, `utm_medium=social`) and fires `share_link_facebook`; no Meta Pixel or Facebook SDK.
- **Feature roadmap checklist** — [`docs/FEATURE-ROADMAP.md`](docs/FEATURE-ROADMAP.md) backlog (game P1, UK completion, loan polish, locales, platform); linked from [`docs/OVERVIEW.md`](docs/OVERVIEW.md).
- **Personal budget & investment tracker (§4.16)** — new Budget tab with monthly income/expense categories, 50/30/20 bucket analysis, emergency fund runway KPIs, manual investment holdings with portfolio projection, CSV/JSON export, and locale-specific reference budgets (IN/US/UK).
- Research spike: [`docs/research/2026-07-personal-budgeting-app.md`](docs/research/2026-07-personal-budgeting-app.md).
- E2E smoke for budget tab (`e2e/specs/budget-planner.spec.ts`).
- **Browser automation suite** — Puppeteer E2E smoke tests (`npm run test:e2e`, `npm run test:automation`) covering tab navigation, loan reference scenario, locale switching, persistence, and export controls (SPEC §10 #34–41).
- **Android app (Capacitor)** — native shell wrapping the SPA (`android/`, `npm run cap:sync`, `npm run android:assemble`); §5.2 spec + §10.34–36 acceptance checks.
- Platform helper (`src/lib/platform.ts`) disables web-only release notifications in the native shell.

### Security

- **Pen-test remediations** — Content-Security-Policy (meta tag on production build + CloudFront header); CSV formula-prefix neutralization on export; 5 MB cap on JSON imports; full Zod validation for strategy imports; analytics consent banner before GA4 loads (web only); `localStorage` sensitivity documented in footer terms; upgraded `vite` / `vitest` dev dependencies.

### Changed

- **SEO accessibility (SPEC §8 / §10)** — WCAG AA colour contrast fixes (active tabs, locale segment, links, heatmap cells, muted text); `a11y-audit.ts` audits all six planner tabs via `PLANNER_TABS`; `twitter:image:alt` meta alongside `og:image:alt`.
- **SEO sign-off (SPEC v2.6 §8 / §10.52–58)** — `npm run verify:seo` for per-route HTML shells; `e2e/specs/seo-signoff.spec.ts` for path/title/h1/JSON-LD/noscript smoke; ship checklist in [`docs/SEO-SIGNOFF.md`](docs/SEO-SIGNOFF.md).
- **SEO performance (Phase 10)** — lazy-loaded non-loan calculator sections (`TabCalculatorSection`); `npm run audit:lighthouse` guards LCP/CLS budgets; baseline in [`docs/research/2026-07-core-web-vitals-baseline.md`](docs/research/2026-07-core-web-vitals-baseline.md).
- **SEO per-tab `<h1>` (SPEC v2.6 §8 / §10.56)** — calculator keyword heading per tab via `TabPageHeading`; site brand is styled text in the header, not `<h1>`.
- **SEO on-page content (§10.57–58)** — `TabExplainer` (100–200 words per tab) and `RelatedCalculators` with crawlable path links.
- **Analytics (§5.1.2)** — web app shows accept/decline consent strip before loading GA4; choice persisted in `localStorage`. Native shell still auto-inits when GA is enabled.

### Fixed

- Android CI: install JDK 21 before `assembleDebug` (Capacitor 8 requires Java 21; fixes `invalid source release: 21`).

---

## [0.2.0] - 2026-07-09

### Added

- **Calm planner UI redesign** — teal tokens, Inter font, desktop sidebar nav, locale segmented control (IN / US / UK) ([#36](https://github.com/eswarkrishna/FinancialPlanner/pull/36)).
- Loan tab **KPI strip**, collapsible input groups, and **scenario cards** for schedule drill-down.
- Strategies tab KPI strip and strategy comparison summary cards.
- Strategic tab **payoff matrix heatmap** alongside the existing table.
- UI redesign research spike and Figma direction doc (PR [#14](https://github.com/eswarkrishna/FinancialPlanner/pull/14)).
- Release notification **production smoke checks** (`npm run verify:production`) ([#33](https://github.com/eswarkrishna/FinancialPlanner/pull/33)).
- **Tier 2 UK strategy engine** with goldens and P1 game fixtures ([#35](https://github.com/eswarkrishna/FinancialPlanner/pull/35)).

### Changed

- `docs/SPEC.md` §8 — visual design (Calm planner) requirements documented.

---

## [0.1.0] - 2026-07-01

### Added

- **UK locale** (GBP): ERC, job-loss bridge (redundancy / JSA / SMI), ISA/GIA sleeves ([#28](https://github.com/eswarkrishna/FinancialPlanner/pull/28)).
- **US locale v1.1/v1.2**: 401(k) job-loss modelling, PMI, HSA bridge, employment presets, Rule of 55, vesting.
- **Tier 1 backlog**: analytics consent, P1 game profiles, session summary ([#34](https://github.com/eswarkrishna/FinancialPlanner/pull/34)).
- **Browser release notifications** when a new deploy is available (§4.15) ([#32](https://github.com/eswarkrishna/FinancialPlanner/pull/32)).
- **WCAG 2.1 AA** accessibility fixes across tabs ([#30](https://github.com/eswarkrishna/FinancialPlanner/pull/30)).
- **Analytics** Tier 1–2: named GA4 events, consent banner, copy-tab link, helpful feedback (§5.1) ([#29](https://github.com/eswarkrishna/FinancialPlanner/pull/29), [#22](https://github.com/eswarkrishna/FinancialPlanner/pull/22)).
- **CSV/JSON export** for debt, retirement, and strategy tabs ([#23](https://github.com/eswarkrishna/FinancialPlanner/pull/23)).
- **Loan persistence** and scenario JSON import/export (§4.9) ([#24](https://github.com/eswarkrishna/FinancialPlanner/pull/24)).
- Schedule **charts**, dark mode, tab keyboard navigation.
- **SEO**: meta tags, sitemap, tab URLs, dynamic page titles.
- **GitHub Pages** continuous deploy on push to `main`.
- **Google Analytics 4** (optional, `VITE_GA_MEASUREMENT_ID`).
- Footer **“Latest push”** git commit metadata.
- **Strategic tab** legend and plain-English payoff labels.

### Fixed

- Loan persistence, import guards, cashflow runaway, scenario labels ([#27](https://github.com/eswarkrishna/FinancialPlanner/pull/27)).
- UK cashflow funding and model parity.
- US 401(k) simulation bugs across loan and strategy paths.
- Cashflow shortfall, game BN oracle, SWR default, BASE salary sweep ([#21](https://github.com/eswarkrishna/FinancialPlanner/pull/21)).

### Changed

- SPEC bumped through v1.9–v2.0; parallel **SPEC-US** and **SPEC-UK** locale specs added.
