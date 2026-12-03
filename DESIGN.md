# DESIGN.md — VPSKnow Stock (`stock.vpsknow.com`)

> Visual design system & operational UI baseline for `apps/web`.
> All design skills in `.agents/skills/` MUST honor this document unless the user explicitly asks for a standalone marketing page or presentation.

---

## 1. Product Positioning & Visual Philosophy

- **Category**: Operational Stock Monitoring & Offer Aggregation Dashboard (**Operate**, not Market).
- **Primary User Goal**: Scan 30+ VPS providers, filter specs/locations/prices rapidly, spot restocks immediately, and click through to order or subscribe via Telegram.
- **Aesthetic Principle**: Crisp, restraint-first, high-information-density operational interface.
  - **Do**: Clear borders, clean surfaces, immediate semantic status contrast (emerald = in stock, red = sold out, amber = unknown), tabular numerals for prices/specs/counts.
  - **Never**: Neon blue/purple gradients, glowing borders, glassmorphism cards, decorative background blobs, oversized marketing hero sections, or emoji clutter in UI chrome.

---

## 2. Color System (Tailwind CSS 4 Semantic Tokens)

Defined in `apps/web/src/app/globals.css` (`:root` light mode, `.dark` dark mode):

| Token | Light | Dark | Role |
|-------|-------|------|------|
| `--background` | `#f4f6fb` | `#0a0a0f` | Page canvas |
| `--card` | `#ffffff` | `#12121a` | Primary elevated surface (cards, tables, inputs) |
| `--muted` | `#e8edf7` | `#1a1a24` | Secondary surface (table headers, progress tracks, chips) |
| `--foreground` | `#0f172a` | `#ffffff` | Primary text |
| `--muted-foreground` | `#64748b` | `#9ca3af` | Secondary text, metadata, timestamps |
| `--border` | `#d7dee9` | `#1f2937` | Structural dividers, card borders, table gridlines |
| `--accent` / `--stock` | `#059669` | `#10b981` / `#34d399` | Primary CTA, in-stock signal, active links |
| `--stock-strong` | `#047857` | `#059669` | Hover state for primary emerald CTA / links |
| `--danger` | `#dc2626` | `#f87171` | Sold-out / error state |
| `--warning` | `#d97706` | `#fbbf24` | Unknown stock / limited alert |
| `--ring` | `#10b981` | `#34d399` | Keyboard focus ring (`focus-visible:ring-2`) |

### Status Badges (`StockBadge`)
- **In Stock**: `bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300` (optional `motion-safe:animate-pulse` on live restock events)
- **Sold Out**: `bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300`
- **Unknown**: `bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300`
- Always `whitespace-nowrap` to prevent awkward multi-line badge splits.

---

## 3. Typography

Loaded in `apps/web/src/app/layout.tsx`:
- **Sans**: `Inter` (`--font-geist-sans`) + `"PingFang SC", "Microsoft YaHei", "Noto Sans SC", ui-sans-serif, system-ui, sans-serif`
- **Mono**: `JetBrains Mono` (`--font-geist-mono`) + `ui-monospace, monospace`
- **Root Smoothing**: `antialiased` applied once on `body` (never duplicated per component).

### Rules (`better-typography`)
- **Tabular numbers**: Apply `tabular-nums` to all prices, stock counts, timestamps, and numeric spec/table columns so digits align vertically and never jitter.
- **Heading hierarchy**:
  - Page `h1`: `text-2xl sm:text-3xl` (home hero `text-3xl sm:text-4xl`), `font-semibold tracking-tight text-balance`
  - Section `h2`: `text-xl font-semibold tracking-tight`
  - Card `h3`: `text-base` or `text-lg font-semibold`
- **Mobile form inputs**: Search/filter `<input>` and `<select>` use `text-base sm:text-sm` (or `>=16px` on mobile) to prevent iOS Safari auto-zoom.
- **Wrapping**: `text-balance` on headings/short taglines, `text-pretty` on descriptive paragraphs, `whitespace-nowrap` on badges/chips/table prices.

---

## 4. Layout, Spacing & Surfaces

- **Container**:
  - Standard pages (`/`, `/offers`, `/provider/[slug]`): `mx-auto w-full max-w-[1440px] px-3 sm:px-5 lg:px-6`
  - High-density inventory table (`/providers`): full-width fluid container `w-full px-3 sm:px-4 lg:px-5`
- **Header**: Sticky top bar (`z-40`), hairline bottom border (`border-border/80`), clean surface (`bg-background/90 backdrop-blur-md`).
- **Cards**: `rounded-lg border border-border bg-card p-4`, subtle hover border shift (`hover:border-muted-foreground/40`) on interactive cards; no heavy drop shadows.
- **Focus & Accessibility**:
  - Every interactive link/button uses `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`.
  - Respect `prefers-reduced-motion` (`motion-safe:` for pulse/animations).
  - Hover transitions rely on Tailwind 4's `@media (hover: hover)` default behavior.

---

## 5. Skill Usage Alignment

- Routine polish on existing pages: `better-ui` + `better-typography` + `better-layout`
- Full-page UI/UX review: `interface-review` or `ui-ux-pro-max`
- System/architecture diagrams: `diagram-design` or `archify`
- Never override this design system with marketing-landing templates unless explicitly requested.
