# AGENTS.md — VPSKnow Stock

> AI coding agent instructions for this repository.
> Read this file completely before making any changes.

---

## Project Overview

**VPSKnow Stock** is a real-time VPS restock monitoring platform with Telegram push notifications and a public website. It monitors VPS provider inventory, detects state transitions (out-of-stock → in-stock), and pushes structured alerts to Telegram channels.

- **Website**: `stock.vpsknow.com`
- **Alerts Channel**: `@vpsknow_offers`
- **Subscription Bot**: `@vpsknow_stock_bot`
- **Affiliate**: Order links use the built-in `stock.vpsknow.com/go/{slug}` short link. The redirect target is the provider affiliate URL.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Monorepo | Turborepo + pnpm 11 |
| Language | TypeScript 5.8+ (strict, no `any`, no `@ts-ignore`) |
| Frontend | Next.js 15 (App Router), React 19, Tailwind CSS 4 |
| Database | PostgreSQL 17, Prisma ORM 6 |
| Queue | Redis 7 + BullMQ 5 |
| Telegram | grammy 1.x |
| Scraping | cheerio (HTML parsing), Playwright (CF-protected only) |
| Logging | pino |
| Testing | vitest |
| Deployment | VPS Docker Compose (Caddy/web/worker/bot/DB/Redis) |
| Node.js | >=22 |

---

## Repository Structure

```
vpsknow-stock/
├── apps/
│   ├── web/                  # Next.js website (stock.vpsknow.com)
│   ├── worker/               # Stock check scheduler + LET scraping (BullMQ)
│   └── bot/                  # Telegram subscription bot (@vpsknow_stock_bot)
├── packages/
│   ├── config/               # Shared TSConfig, ESLint, Prettier configs
│   ├── database/             # Prisma schema, client, migrations, seed
│   ├── providers/            # Per-provider stock adapters (one file each)
│   ├── parsers/              # LET post parser, product page extractors
│   ├── telegram/             # Message templates, send utilities
│   └── shared/               # Types, constants, utilities
├── docs/
│   ├── TASKS.md              # Complete development document (phase roadmap)
│   └── SPEC.md               # Detailed technical specification
├── docker-compose.yml        # Local dev: PostgreSQL + Redis
├── turbo.json                # Turborepo task config
├── pnpm-workspace.yaml       # Workspace definition
├── .env.example              # Required environment variables
└── AGENTS.md                 # This file
```

---

## Development Commands

```bash
pnpm install                    # Install all dependencies
pnpm build                      # Build all packages and apps
pnpm dev                        # Start all apps in dev mode
pnpm --filter web dev           # Start only website
pnpm --filter worker dev        # Start only worker
pnpm --filter bot dev           # Start only bot
pnpm lint                       # Lint all packages
pnpm typecheck                  # TypeScript strict check
pnpm format                     # Format all files with Prettier
pnpm test                       # Run all tests (vitest)
pnpm --filter providers test    # Test adapters only

# Database
pnpm --filter database db:generate  # Generate Prisma client
pnpm --filter database db:push      # Apply schema to DB
pnpm --filter database db:deploy    # Apply versioned migrations in production
pnpm --filter database db:seed      # Seed initial data
pnpm --filter database studio       # Open Prisma Studio

# Docker (local infrastructure)
docker compose up -d            # Start PostgreSQL + Redis
docker compose down             # Stop all services

# Production operations (on VPS)
docker compose -f docker-compose.production.yml up -d --build
docker compose -f docker-compose.production.yml logs -f worker
./scripts/backup-postgres.sh
./scripts/restore-postgres.sh backups/postgres-*.dump
./scripts/verify-production.sh
```

---

## Core Data Flow & Stock Lifecycle

1. **Stock Monitoring**: Worker schedules provider checks via BullMQ → Provider adapters fetch stock → Stock engine (`apps/worker/src/stock-engine.ts`) updates `Product.consecutiveConfirm` (increments on in-stock, resets on OOS) → fires restock only when `consecutiveConfirm >= CONSECUTIVE_CONFIRMS_REQUIRED` (2) and outside `RESTOCK_COOLDOWN_MS` (60 min, gated by `Product.lastStockChangeAt`) → notifies Telegram channel + matching subscribers.
2. **Offer Discovery**: Worker schedules LET scraping → LET parser extracts offers → Offers engine scores and filters → pushes to `@vpsknow_offers`.
3. **Subscriptions**: Users interact with `@vpsknow_stock_bot` (`/start`, `/subscribe`, `/unsubscribe`, `/settings`) → Bot stores preferences in DB → Worker notifies matching subscribers on restock events.

---

## Architecture Principles

1. **Separate concerns**: Website, worker, and bot are independent services. A worker crash must NOT affect the website or bot.
2. **State-transition driven**: Only push notifications on state changes (OOS → IN_STOCK), never on every check cycle.
3. **False positive prevention**: Require ≥2 consecutive `inStock` confirmations before firing a restock event.
4. **Deduplication**: Same product not re-notified within 60 minutes.
5. **Jitter**: All check intervals include ±20% random offset.
6. **Rate limiting**: Max 1 concurrent request per provider domain.
7. **Resilience**: Circuit breaker per provider (open after 5 failures, half-open after 5 min).

---

## Key Domain Concepts

| Term | Definition |
|------|-----------|
| **Restock** | Product transitions from out-of-stock to in-stock |
| **Adapter** | Module that checks a specific provider's stock status |
| **StockResult** | Return type from adapter: provider, plan, location, specs, price, inStock |
| **Stock Event** | Recorded state change (restock or sold-out) |
| **Offer** | A new LET deal/promotion (distinct from restock) |
| **Confidence Score** | 0–1 metric for LET post parse quality |
| **Provider Slug** | URL-safe identifier (e.g., `bandwagonhost`, `dmit`, `buyvm`) |

---

## Current Status

**Phase 1 — MVP (acceptance) + Phase 4 polish (in progress)**

Monitoring allowlist: **33 active** providers (shared `MONITORED_PROVIDERS` drives seed + worker + bot; includes VMRack `/pricing` Nuxt JSON parser and Yinnet 荫云 15-category WHMCS).
VMISS is website-inactive; restocks are ingested from a public TG preview into `@vpsknow_offers` with our aff links.
Recent polish on `main`: T0 WHMCS expansion (+6 live providers: HostDare, AkkoCloud, Juhost, DigitalVirt, Tudcloud, OrangeVPS), VMRack restored, Next.js `15.5.29` + security overrides (`parse5` / `cron-parser` patched; `domutils@3.2.2` held pending upstream `cheerio` / `cheerio-select` v4 support), GitHub Actions CI, `/offers` pagination & body truncation, single-pass responsive `/providers` (`PAGE_SIZE = 30`, explicit Prisma `select`, sticky Action column), BullMQ retention caps (`7a4abfc`) + startup/maintenance history pruning, per-provider proxy env wiring (`HOSTDARE_PROXY_URL`, `AKKOCLOUD_PROXY_URL`, `JUHOST_PROXY_URL`, `ALPHAVPS_PROXY_URL`, `KUROIT_PROXY_URL`, `YINNET_PROXY_URL`), mobile header & locale price fixes, and Caddy/container/offbox security hardening.

### Remaining
- [ ] 24h stability test run
- [ ] Live end-to-end integration / false-positive rate check
- [x] VMISS TG-preview restock ingest (site hidden; push via our restock template + aff)
- [ ] CF/WAF-blocked or IP-restricted adapters (need proxy egress in prod `.env`): HostDare (`HOSTDARE_PROXY_URL`), RfcHost (`RFCHOST_PROXY_URL`), AkkoCloud (`AKKOCLOUD_PROXY_URL`), Juhost (`JUHOST_PROXY_URL`), HighEndNetwork, AlphaVPS (`ALPHAVPS_PROXY_URL`, aff=756 active), Kuroit (`KUROIT_PROXY_URL`, aff=397 active), Haruka Network (`HARUKA_PROXY_URL`, adapter ready, aff=51 active)
- [ ] Deferred providers re-onboarding plan (see `docs/TASKS.md`): Alwyzon (HostBill + real affId), Clouvider (new console/API), Onidel (custom cloud portal), HNCloud (dynamic promo page discovery)
- [ ] Future provider expansion backlog (next reminder, see `docs/TASKS.md`): Batch 2 T1 (`RareCloud`, `HostSlick`, `Layer.ae`, `Ethernet Servers`, `DesiVPS`, `Wap.ac`, `Lite.moe`, `Wawo`, `FxTransit`, `NNC.sh`, `DogYun`, `GigsGigsCloud`, `HostHatch`), Batch 3 Dual-ISP (`SixtyNet`, `NovixLink`, `WePC`, `AaITR`), Batch 4 External AFF (`JustHost.asia/JustG`, `Time4VPS`, `Aeza`, `HostUS`, `HostEONS`, `Linveo`, `Namecrane`, `Shock Hosting`)

### Known Issues & Operational Lessons (2026-12 Audit)
- **Disk exhaustion (2026-12-08 P0)**: Root `/` on the 40 GB VPS hit 100% due to accumulated unused Docker images (11.44 GB reclaimable), local `backups/` + repo (`/opt/vpsknow/vpsknow-stock` 8.6 GB), and 30-day `stock_checks` retention (4.52 GB volumes), causing PostgreSQL `unhealthy` and site-wide 500/503. Mitigated in code (`STOCK_CHECK_RETENTION_DAYS = 14`, `./scripts/cleanup-disk.sh`); ensure weekly cron is enabled on VPS.
- **Redis BullMQ OOM prevention (2026-12-25/27)**: BullMQ queues now bound `removeOnComplete` (500 / 24h), `removeOnFail` (500 / 7d), and event stream length (`1000`), and prune expired historical jobs on worker startup and daily maintenance.
- **Production deploy sync**: Ensure live production containers are rebuilt from latest `main` so zero-vuln deps, BullMQ retention/pruning, `/providers` query & HTML slimming, and per-provider proxy env wiring are active online.

---

## Phase 1 Provider Priority

| # | Provider | Focus | Check Interval |
|---|----------|-------|---------------|
| 1 | **BandwagonHost** | Limited plans, DC6/DC9/HK, restocks | 1–2 min |
| 2 | **DMIT** | PVM, Premium, Eyeball, by location | 2–3 min |
| 3 | **BuyVM** | KVM Slice, Storage Slice, location stock | 1–2 min |

Phase 2 adds: GreenCloudVPS, SpartanHost, VMISS, V.PS, SaltyFish

---

## Coding Rules

### TypeScript
- **Strict mode**: No `any`, no `@ts-ignore`, no `as unknown as X` hacks.
- **Node16 module resolution** for all non-Next.js packages.
- **Explicit return types** for exported functions.
- **Use `.js` extension** in relative imports (ESM compat): `import { foo } from './bar.js'`

### Provider Adapters
- One file per provider in `packages/providers/src/adapters/`.
- Must implement the `ProviderAdapter` interface (slug, name, check()).
- Must return `StockResult[]` — even if empty.
- Must handle HTTP errors gracefully (throw with descriptive message).
- Must include `User-Agent: VPSKnow-Stock/1.0` header.
- Must use `AbortSignal.timeout(15_000)` for HTTP requests.
- Must be registered in `packages/providers/src/registry.ts`.
- Each adapter should have unit tests with mocked HTML fixtures.

### Telegram Messages
- Restock and LET Offers → `@vpsknow_offers` channel
- Keep Restock and Offer as distinct event types for formatting and Bot subscriptions.
- Format: structured text with emoji, not raw data dumps.
- Order links use `stock.vpsknow.com/go/{slug}` (`buildStockGoUrl`). Do not publish `go.uukk.de` short links.
- Rate limit: avoid more than ~20 messages/minute to channels.

### Database
- Schema lives in `packages/database/prisma/schema.prisma`.
- Always use `prisma` client exported from `@vpsknow/database`.
- Migrations via `prisma migrate dev`.
- Seed script in `packages/database/prisma/seed.ts`.

### Testing
- Use vitest for unit tests.
- Mock HTML fixtures for adapter tests (don't hit real URLs in tests).
- Test file location: alongside source or in `__tests__/` directory.

---

## Anti-Patterns — NEVER Do These

- ❌ Push "in stock" every check cycle — only on state transitions
- ❌ Monitor always-in-stock cloud providers (Vultr, DO, Hetzner Cloud)
- ❌ Put monitoring logic in Next.js / Vercel Cron
- ❌ Run all services in single process
- ❌ Use "last reply time" for LET newness (use Discussion ID dedup)
- ❌ Conflate Restock and Offer event types because they share one public channel
- ❌ Fabricate stock events or push stale data as new
- ❌ Hard-code API keys or secrets in source files
- ❌ Use `any` type or disable TypeScript checks
- ❌ Make breaking changes to adapter interface without updating all adapters

---

## Environment Variables

Required env vars (see `.env.example`):

```
DATABASE_URL          # PostgreSQL connection string
REDIS_URL             # Redis connection string
TELEGRAM_BOT_TOKEN    # Bot token from @BotFather
TELEGRAM_OFFERS_CHANNEL_ID  # @vpsknow_offers
AFFILIATE_BASE_URL          # https://go.uukk.de
NODE_ENV              # development | production
LOG_LEVEL             # info | debug | warn | error
```

Optional provider proxies (Cloudflare-blocked scrapes; never commit credentials):

```
DMIT_PROXY_URL        # Preferred egress for DMIT HTTP/curl/Playwright
VMISS_PROXY_URL       # Preferred egress for VMISS HTTP/curl fetches
VPS_PROXY_URL         # Preferred egress for V.PS
PROVIDER_PROXY_URL    # Shared fallback for providers that honor resolveProviderProxyUrl()
```

---

## Key Interfaces

### StockResult (packages/providers/src/types.ts)

```typescript
interface StockResult {
  provider: string;
  productId: string;
  planName: string;
  location: string;
  category: ProductCategory;
  cpu: string;
  ramMb: number;
  storageGb: number;
  storageType: string;
  bandwidthTb: number;
  ipv4: boolean;
  ipv6: boolean;
  price: number;          // cents
  currency: string;
  billingCycle: BillingCycle;
  inStock: boolean;
  orderUrl: string;
  raw?: unknown;
}
```

### ProviderAdapter (packages/providers/src/types.ts)

```typescript
interface ProviderAdapter {
  slug: string;
  name: string;
  check(): Promise<StockResult[]>;
}
```

---

## Design Skills Router & Visual Standards

> Single source of truth for all agents (Antigravity, Cursor, Claude Code, Codex). Cursor-specific glob router also lives in `.cursor/rules/design-skills-router.mdc`.

- **Visual baseline**: Read `DESIGN.md` before changing `apps/web` UI. `stock.vpsknow.com` is an **operational stock-monitoring site (Operate)**, not a marketing landing page. Preserve its clean light/dark palette, tabular data density, and Tailwind CSS 4 token architecture.
- **Local skill pack**: 10 design skill sources (47 skill folders) live in `.agents/skills/` (git-ignored; install/refresh via `pwsh ./scripts/install-design-skills.ps1`). **Never load all skills at once** — pick 1 primary skill + at most 1 polish skill per task:

| Task | Primary Skill | Optional Companion |
|------|--------------|--------------------|
| Polish existing UI (type/spacing/color/micro-interactions) | `better-ui` or matching `better-*` | `interface-review` |
| UI/UX audit & anti-template system | `ui-ux-pro-max` | `ui-styling` |
| **Explicitly requested** anti-AI new marketing page | `hallmark` (only when user names it) | — |
| **Explicitly requested** company-grade landing art direction | `design-taste-frontend` | — |
| 3D scroll cinematic landing page | `scroll-world` (paid Higgsfield; disabled by default) | — |
| HTML presentations / pitch decks | `frontend-slides` or `slides` | — |
| Publication-grade architecture / flow diagrams | `diagram-design` | `archify` |
| Interactive code/system explainer diagrams | `archify` | `archify-pr` |
| Clone a reference URL into local code | `clone-website` | — |
| Google Stitch workflow | `stitch-*` (requires `STITCH_API_KEY` MCP) | `design-md` / `site-md` |
| Brand / Logo / Banner assets | `design-toolkit` / `banner-design` / `brand` | — |

- **Hard constraints**:
  1. Never redesign existing `stock.vpsknow.com` pages with `hallmark`, `design-taste-frontend`, or `scroll-world` unless explicitly requested by name.
  2. Never introduce neon blue/purple gradients, glowing borders, glassmorphism, decorative background blobs, or emoji clutter.
  3. If Stitch MCP (`STITCH_API_KEY`) is unavailable, fall back to `ui-ux-pro-max` / `better-ui` and inform the user.
  4. Keep technical architecture/schema design docs on the global `/design` workflow (do not confuse with `design-toolkit`).

---

## Reference Documents

- `DESIGN.md` — Visual design system, tokens, typography, and component standards for `apps/web`
- `docs/TASKS.md` — Full development roadmap with all phases and detailed tasks
- `docs/SPEC.md` — Technical specification (DB schema, interfaces, message formats)
- `docs/DEPLOYMENT.md` — Production deployment procedures
- `README.md` — Public-facing project overview

---

## Adding a New Provider Adapter

1. Create `packages/providers/src/adapters/{slug}.ts`
2. Implement `ProviderAdapter` interface
3. Register in `packages/providers/src/registry.ts`
4. Add entry to `packages/shared/src/monitored-providers.ts` (`MONITORED_PROVIDERS`)
5. Add seed provider/affiliate records in `packages/database/prisma/seed.ts`
6. Add HTML fixture test in `packages/providers/src/adapters/__tests__/`
7. Update Provider Registry table in `docs/TASKS.md`

---

## Deployment

### Local Development
```bash
docker compose up -d        # Start PostgreSQL + Redis
pnpm --filter database db:push && pnpm --filter database db:seed
pnpm dev                    # Start all services
```

### Production
- **Complete stack**: Caddy, website, worker, bot, PostgreSQL, and Redis run through `docker-compose.production.yml` on the VPS
- **Public ports**: Only Caddy exposes 80/443; PostgreSQL and Redis stay on the private Docker network
- **New adapter**: Run in "dry-run" mode for 24h before activating push
- **Local deployment credentials**: Read VPS connection settings from the git-ignored project file `.env.deploy.local`
- **Credential handling**: Use the `VPSKNOW_DEPLOY_*` variables without printing, committing, or copying their values into commands, logs, or tracked files
