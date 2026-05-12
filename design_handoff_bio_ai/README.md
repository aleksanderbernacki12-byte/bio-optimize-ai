# Handoff: Bio·AI — Personal Blood Biomarker App

## Overview
Bio·AI is a Swedish-language iOS app that lets users scan their blood test results, get OCR-parsed biomarker values matched to personal reference ranges (age/sex/history-adjusted), and receive AI coaching recommendations. The design covers 11 screens across the core flow (auth → scan → analyze → results → dashboard → trend), AI coaching, activity logging, and profile management.

## About the Design Files
The files in this bundle are **design references created in HTML/React + Babel** — prototypes showing intended look and behavior, not production code to copy directly. The task is to **recreate these designs in the target codebase's existing environment** (likely SwiftUI for iOS, or React Native for cross-platform) using its established patterns, navigation, and component library.

If no codebase exists yet: SwiftUI is the natural choice given the iOS-first design and use of iOS 26 Liquid Glass patterns (status bar, glass pills, grouped lists, dynamic island).

The HTML prototypes are JSX files transpiled in-browser with Babel — they exist for visual review only. Do not lift their DOM/CSS structure into a production app.

## Fidelity
**High-fidelity.** Final colors, typography, spacing, iconography, copy and interactions are decided. Recreate pixel-perfectly using the target environment's components.

## Screens / Views

### 01 · Hem (Home)
- **Purpose**: Daily landing screen — at-a-glance health status, last test summary, quick scan CTA, trend cards, latest AI insight.
- **Layout**: Vertical scroll. Top: greeting row (date + "Hej, [Name]" + avatar). Hero status card (reference range + ScoreRing + index 86/100 + delta vs last test). 3-up stat grid (Totalt / Avvikande / Optimala). Primary CTA "Nytt blodprov". 2-column trend cards (4 biomarkers, sparklines). AI Coach teaser card.
- **Components**: Avatar (44px gradient), BioCard with radial accent glow, ScoreRing (92px, 7px stroke), StatCard, BioButton (lg, primary), Sparkline (56×26), CatIcon.

### 02 · Auth (Login)
- **Purpose**: Sign in / create account.
- **Layout**: Logomark top. Headline "Förstå din biologi." (accent on "biologi"). Two text inputs (email, password). Primary "Logga in" + ghost "Skapa konto". Decorative radial glows top-left + bottom-right.

### 03 · Onboarding
- **Purpose**: 3-step intro carousel (showing step 02/03 — personal reference ranges).
- **Layout**: Top decorative concentric rings with "86" inside (illustration of the score ring). Bottom: step indicator "02 / 03", headline, body copy, dot indicator (active = 22px wide accent), primary CTA + "Hoppa över".

### 04 · Skanna prov (Scanner)
- **Purpose**: Camera viewfinder for capturing a lab document (PDF/foto/manuell mode).
- **Layout**: Full-bleed black. Striped placeholder simulating a lab document with monospace text. Frame brackets in accent color at corners. Top bar (close × / title pill / help ?). Hint pill with pulsing accent dot. Mode selector chips (PDF / Foto / Manuell). Bottom: gallery / capture button (76px white circle with black ring) / aspect-ratio toggle.

### 05 · Analyserar (Analyzing)
- **Purpose**: Loading state during OCR + biomarker parsing.
- **Layout**: Centered. Pulsing radial glow around accent disc with sparkle glyph. "GPT-4o · OCR" eyebrow. "Analyserar provet" headline. 4-step progress list with check/active/pending dots.
- **Animation**: `bioPulse` keyframe (scale 1→1.4, opacity 0.7→0, 2s infinite).

### 06 · Resultat (Results)
- **Purpose**: Per-test detail view of all biomarkers from the latest scan.
- **Layout**: Top bar (back / "Resultat" / share). Meta card (lab name, date, OCR confidence 97%, "Anpassat" star indicator with custom-range count). 2-up summary chips (Optimala / Avvikande, color-coded). Biomarkers grouped by category (Järn, Vitaminer, Hormoner, Inflammation, Metabol, Kardiovaskulärt) — each group has a header with CatIcon and count, then BiomarkerCard list. Bottom: "Spara resultat" + "Dela som PDF".
- **BiomarkerCard**: name + custom-star + ok/bad badge → 30px tabular value + unit → RefBar showing value position vs normal range → min / "Ref X–Y unit" / max footnote.

### 07 · Dashboard
- **Purpose**: Filterable list of all biomarkers across time periods.
- **Layout**: Title block. Period segmented control (30d / 90d / 6 mån / Allt). Horizontally-scrolling category chips. Date group with abnormal-count badge. List card with one row per biomarker: CatIcon · name + ref range · sparkline · value + unit. Tap row → Trend.

### 08 · Trend
- **Purpose**: Single-biomarker history with chart and tabular log.
- **Layout**: Top bar (back / name / spacer). Hero: 56px tabular value + unit + lg ok/bad badge. Chart card: dashed reference band, gradient area fill, line, dotted points (red if outside range), x-axis month labels. "Historik" section with one row per measurement (date, ok/bad badge, value).

### 09 · AI Coach
- **Purpose**: Personalized recommendations grouped by category.
- **Layout**: Title block. Header card with sparkle gradient icon, "X nya insikter" + source line, "Generera ny analys" CTA. Insight list — each card: category pill (Träning/Kost/Återhämtning/Sömn, color-coded — violet/orange/teal/blue) + priority indicator (Hög/Medel/Låg). Bold title, body copy, basis chips ("Vitamin D", "HRV", etc.).

### 10 · Aktivitet (Activity log)
- **Purpose**: Log/view today's HRV, sleep, steps, calories etc.
- **Layout**: Top bar (back / "Logga aktivitet" / spacer). "Idag" + date. Auto-import banner (Apple Health sync status). 2-up grid of metric cards (HRV, Vilopuls, Sömn, Sömnkvalitet, Steg, Aktiva kcal) — each with eyebrow label, large tabular value + unit, accent progress bar. "Spara dagens logg" CTA.

### 11 · Profil
- **Purpose**: User profile and settings.
- **Layout**: Avatar (64px) + name + email row. "Profilinformation" grouped list (Namn, Födelsedatum, Biologiskt kön [Man/Kvinna/Annat segmented], Längd, Vikt). "Inställningar" grouped list (Notifikationer, Apple Health, Språk, Integritet). "Logga ut" ghost button.

## Interactions & Behavior

- **Tab bar**: 4 tabs (Hem / Data / Coach / Profil) + central FAB for Skanna. Floating glass with backdrop-filter blur(20px) saturate(180%). 64px height, 18px from bottom edge.
- **Scan flow**: tap FAB → Scanner (camera) → tap shutter → Analyzing (2.4s simulated) → Results.
- **Pull tap on Dashboard row** → Trend screen with that biomarker.
- **Loading pulse animation**: `@keyframes bioPulse { 0%,100% { transform: scale(1); opacity: 0.7;} 50% { transform: scale(1.4); opacity: 0;} }` — 2s infinite, used on the Analyzing screen.
- **Haptics** (recommend implementing): light tap on segmented control change, success on save, warning on abnormal value first-view.

## State Management

- **Auth state**: signed in / signed out → routes to Auth or Home.
- **Onboarding state**: `hasCompletedOnboarding` flag → routes to Onboarding on first launch.
- **Scan flow state**: `idle | scanning | analyzing | reviewing` — transitions on shutter press, OCR completion, save tap.
- **Biomarker collection**: array of `{ id, cat, name, value, unit, min, max, custom?, abnormal?, history[] }`. Persisted locally; synced to backend.
- **Activity data**: synced from HealthKit (`HKObjectType.quantityType` for HRV, RHR, sleep, steps, active energy).
- **AI insights**: regenerated server-side from biomarker collection + activity trends; cached locally.

## Design Tokens

### Colors — Dark theme (primary)
- `bg`: `#0a0a0f`
- `bgRaised`: `#11121a`
- `card`: `#16171f`
- `cardHi`: `#1d1f2a`
- `border`: `rgba(255,255,255,0.07)`
- `borderStrong`: `rgba(255,255,255,0.12)`
- `text`: `#f4f5f8`
- `muted`: `rgba(244,245,248,0.55)`
- `faint`: `rgba(244,245,248,0.32)`

### Colors — Light theme
- `bg`: `#f6f6f4`
- `bgRaised`: `#fbfbf9`
- `card`: `#ffffff`
- `cardHi`: `#fafaf7`
- `border`: `rgba(15,15,20,0.07)`
- `text`: `#0e0f15`
- `muted`: `rgba(14,15,21,0.58)`
- `faint`: `rgba(14,15,21,0.34)`

### Accent palettes
- `teal` (default): primary `#00E5C7`, on-color `#00211d`, glow `rgba(0,229,199,0.18)`
- `violet`: primary `#A78BFA`, on `#1c103a`, glow `rgba(167,139,250,0.20)`
- `lime`: primary `#C8FF3D`, on `#1a2300`, glow `rgba(200,255,61,0.18)`
- `classic` (biohacker green): primary `#00ff88`, on `#001a0d`, glow `rgba(0,255,136,0.18)`

### Semantic colors
- `DANGER` (dark): `#ff5d6c` · (light): `#e23a4a`
- `WARN` (dark): `#ffb547` · (light): `#b45309`
- `OK_LIGHT`: `#10b981`
- Coaching category accents: training `#A78BFA`, nutrition `#ffb547`, recovery = accent, sleep `#7DB9FF`

### Spacing scale
4 / 6 / 8 / 10 / 12 / 14 / 16 / 18 / 20 / 24 / 28 / 32 / 48 px — consistent throughout.

### Typography
- **Family**: `-apple-system, "SF Pro", system-ui, sans-serif` (use SF Pro on iOS).
- **Greeting / page title**: 26–28px / weight 700 / letter-spacing -0.6 to -0.7.
- **Hero numbers**: 38–56px / 700 / letter-spacing -1.2 to -2 / `font-variant-numeric: tabular-nums`.
- **Card title**: 14–17px / 600–700.
- **Body**: 13–15px / 400–500 / line-height 1.4–1.5.
- **Eyebrow / section header**: 11px / 600 / letter-spacing 0.4–1.4 / uppercase / muted color.
- **Caption / footnote**: 10–12px / 500–600 / faint color.

### Border radius
- Cards: 18px
- Pills / buttons / badges: 9999 (full)
- Mode chips: 14px
- Small badges: 999 (pill)
- Icons in cards: 7–14px

### Shadows
- Card (light): `0 1px 2px rgba(15,15,20,0.04), 0 1px 0 rgba(255,255,255,0.6) inset`
- Card (dark): `0 1px 0 rgba(255,255,255,0.03) inset`
- Primary button: `0 6px 18px {accentGlow}`
- Tab bar: `0 8px 24px rgba(0,0,0,0.5)` (dark) / `0 8px 24px rgba(15,15,20,0.08)` (light)
- Glass blur: `backdrop-filter: blur(20px) saturate(180%)`

## Assets
No external assets — all icons drawn as inline SVG (24×24 viewBox, 1.6–2px stroke, currentColor). Categories use simple geometric glyphs (drop, sun, dumbbell, flame, line graph, heart). Replace with the codebase's icon set (SF Symbols on iOS — recommended mapping below):

| In design | SF Symbol equivalent |
|-|-|
| Iron (drop) | `drop.fill` |
| Vitamins (sun) | `sun.max` |
| Hormones (circles) | `circle.hexagongrid` |
| Inflammation (flame) | `flame` |
| Metabolic (line) | `chart.xyaxis.line` |
| Cardiovascular (heart) | `heart` |
| Home tab | `house` |
| Data tab | `chart.bar` |
| Coach tab | `sparkles` |
| Profile tab | `person.crop.circle` |
| Scan FAB | `viewfinder` |

## Files in this bundle

- `Bio·AI App.html` — entry point, hosts the design canvas + tweaks panel
- `bio-components.jsx` — design tokens, atomic components (BioCard, BioBadge, RefBar, BigNumber, BioButton, Avatar, TabBar, Sparkline, CatIcon, SectionHeader, ScoreRing)
- `bio-screens-1.jsx` — Home, Scanner, Analyzing screens + sample BIOMARKERS data
- `bio-screens-2.jsx` — Results, Dashboard, Trend, Coaching, Activity, Profile, Auth, Onboarding
- `ios-frame.jsx` — iOS 26 device chrome (status bar, dynamic island, home indicator)
- `design-canvas.jsx` — pan/zoom canvas wrapper for review (not part of the app)
- `tweaks-panel.jsx` — in-design tweak controls (theme/accent toggle, not part of the app)

## Sample data (use as fixtures)

13 biomarkers across 6 categories — see `BIOMARKERS` constant in `bio-screens-1.jsx`. Three flagged as abnormal (Vitamin D 56 nmol/L low, Kortisol AM 612 nmol/L high, LDL 3.4 mmol/L high). Each has a 6-point history array for sparklines and the trend chart.

## How to open the prototype

1. Place all files in the same folder.
2. Open `Bio·AI App.html` in a modern browser (Chrome/Safari).
3. Toggle dark/light, accent color, and iPhone frames via the Tweaks panel (bottom-right, click the wrench-style icon to open if hidden).
4. Click any artboard to zoom into fullscreen; ←/→ to navigate, Esc to exit.
