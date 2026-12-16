# VAULT — Launch & Quality Report (Phase 5B)

**Date:** 2026-12-16
**Scope:** Phases 1 through 5 (5A & 5B)

---

## 1. What Is Complete
- **Foundation & Household Auth (Phase 1):** Household Supabase Auth (`/login`, `/signup`), HTTP-only HMAC-signed active profile cookie, multi-profile picker with 4-digit scrypt-hashed PINs, role/child flags, unit & currency preferences, dark/light theme persistence, skippable motion intro (`prefers-reduced-motion` safe), and security middleware.
- **My Vault (Phase 2):** Full wardrobe CRUD across all 5 spec categories & subcategories, client-side resize/WebP compression + thumbnails, private Supabase Storage (`wardrobe-photos`) via signed URLs, local dominant-color extraction, URL-synced search/filter/sort, archive/restore, optional purchase price, dev-only seed script (`scripts/seed-wardrobe.mjs`), and opt-in `ItemRecognizer` (`GEMINI_API_KEY`).
- **Outfits, Remix, Favorites & Collections (Phase 3):** 8-step styling questionnaire, `RulesOutfitRecommender`, "Worn Today" history, like/reject feedback storage, safe item snapshot rules (`ON DELETE SET NULL` + trigger), non-destructive **Outfit Remix** variations, side-by-side comparison, database-backed Favorites and Collections.
- **Avatar Studio & Virtual Try-On (Phase 4):** Reusable 2D animated vector avatar, lazy-loaded Three.js/R3F 360° parametric 3D viewer (`next/dynamic`, `ssr: false`) with WebGL fallback, consent-gated reference uploads + private `avatar-assets` storage, async `image_jobs` queue with retry and `5/day` limit (disabled for child profiles by default), and dedicated Virtual Try-On studio (`/try-on`).
- **Intelligence, Analytics, Weather & Calendar (Phase 5A):** Transparent deterministic style weights (`/style`), wardrobe composition & optional cost-per-wear analytics (`/analytics`), permission-gated Open-Meteo weather with manual fallback, and Outfit Calendar (`/calendar`) with ±3 day repetition warnings.
- **Privacy, Resilience & Deployment Readiness (Phase 5B):** Self-service profile/account export (`/api/account/export`), full profile & household deletion (`DELETE /api/profiles/[id]`, `DELETE /api/account`) removing Storage objects before DB deletion, `/privacy` page, route & global React error boundaries (`app/error.tsx`, `app/global-error.tsx`), redacted `[VAULT]` error logger (`lib/logger.ts`), security HTTP headers (`next.config.ts`), [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), and [README.md](README.md).

---

## 2. Security Audit Findings & Fixes
| Area | Finding | Resolution & Status |
| :--- | :--- | :--- |
| **Profile Deletion Storage Leak** | `DELETE /api/profiles/[id]` previously deleted the DB profile row without deleting uploaded objects in `wardrobe-photos` and `avatar-assets`. | **Fixed:** Added [storage-cleanup.ts](lib/security/storage-cleanup.ts) (`deleteProfileStorageFiles`) invoked *after* ownership check and *before* DB profile deletion so Storage RLS policies validate and purge all profile files. Verified bucket names (`wardrobe-photos`, `avatar-assets`). |
| **Account Deletion & Export** | Whole-account deletion and data export did not exist yet. | **Fixed:** Implemented `GET /api/account/export` (`profile` / `account` scopes, excluding `pin_hash`, listing Storage paths) and `DELETE /api/account` (requires `"DELETE"` confirmation, cleans all Storage buckets, deletes `accounts` cascade, clears cookies, optionally removes Supabase Auth user when `SUPABASE_SERVICE_ROLE_KEY` is configured). |
| **Rate Limiting Gaps** | `/api/wardrobe/recognize`, `/api/weather`, `/api/avatar/photos`, and burst calls on `/api/avatar/jobs` lacked per-route rate caps. | **Fixed:** Added shared sliding-window limiter [rate-limit.ts](lib/security/rate-limit.ts) returning HTTP `429` on `/api/wardrobe/recognize` (`15/5m`), `/api/avatar/photos` (`12/5m`), `/api/avatar/jobs` & `/retry` (`5/5m` + `5/24h` DB quota), `/api/weather` (`30/5m`), and `/api/account/export` (`5/5m`). |
| **HTTP Security Headers** | `next.config.ts` had no response security headers. | **Fixed:** Added `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`, `X-DNS-Prefetch-Control: off`, and `Strict-Transport-Security`. Verified live on `next start`. |
| **RLS Coverage** | Needed cross-check across all 18 personal tables and 2 private Storage buckets (`0001`–`0006`). | **Verified:** Automated suite [phase5b-security-privacy.test.tsx](tests/phase5b-security-privacy.test.tsx) confirms `ENABLE` + `FORCE ROW LEVEL SECURITY` on all 18 personal tables (`owns_profile`) and `public = false` on both buckets (`owns_storage_profile_path`). |
| **Secrets & Log Redaction** | Scanned repo and git history (`git log -p`), and audited error logging. | **Verified & Improved:** Zero real secrets exist in source or git history; added [logger.ts](lib/logger.ts) to redact API keys, JWTs, and tokens from error logs. |

---

## 3. Accessibility & Performance Results
- **Accessibility Fixes Applied (`app/globals.css`, `components/layout/app-shell.tsx`):**
  - Adjusted `--text-muted` (dark `#9e978d`, light `#5c574f`) and light `--accent-champagne` (`#82643a`) to meet WCAG AA contrast on surface and elevated backgrounds.
  - Added global `:focus-visible` ring and a keyboard `"Skip to content"` link targeting `#main-content`.
  - Audited every `<img>` element across `features/` and `components/` (all 15 tags include descriptive `alt` text and feed cards use `loading="lazy"`).
  - Verified `MotionConfig reducedMotion="user"` and CSS `@media (prefers-reduced-motion: reduce)` across animations (`transform`/`opacity` only).
- **Production Bundle & Lazy-Loading Results (`next build`):**
  - Shared First Load JS: `103 kB`
  - `/analytics`: `168 kB` | `/style`: `169 kB` | `/privacy`: `169 kB` | `/calendar`: `170 kB`
  - `/try-on`: `177 kB` | `/vault`: `180 kB` | `/avatar`: `181 kB` | `/favorites`: `182 kB` | `/studio`: `182 kB`
  - Three.js / `@react-three/fiber` is isolated behind `next/dynamic(..., { ssr: false })` and does not enter any route's initial bundle.
- **Verification Tool Runs:**
  - `npm run typecheck`: **Passed** (0 errors)
  - `npm run lint`: **Passed** (0 ESLint warnings/errors)
  - `npm test`: **Passed** — 15 test files, **71/71 tests passed**
  - `npm run build`: **Passed** (all 27 routes built cleanly)
  - Live `next start` probe: `/privacy` `200` with security headers, `/vault` unauthenticated `307 -> /login?next=%2Fvault`, `/api/health` `200`.
- **Lighthouse Status:** `lighthouse` CLI is not installed in this environment, so live Lighthouse numeric scores were **not executed**. Follow Chrome DevTools → **Lighthouse** against your deployed HTTPS Vercel URL to capture production mobile & desktop scores.

---

## 4. Honest Limitations & What Is Not Available
- **Limited:**
  - 2D and 3D avatars render stylized garment silhouettes by color and category; they do not replicate exact photographic prints or real-world fabric drape/tailoring.
  - AI garment recognition and lookbook generation require server-side `GEMINI_API_KEY`, are bounded by free-tier rate limits, and degrade to manual/unavailable modes when unconfigured or offline.
  - Burst sliding-window rate limits in [rate-limit.ts](lib/security/rate-limit.ts) are in-memory per server instance (AI image generation also enforces a database-backed 24h quota via `image_jobs`).
  - Whole-account deletion (`DELETE /api/account`) deletes the Supabase Auth login automatically only if `SUPABASE_SERVICE_ROLE_KEY` is configured on the server; otherwise all household DB rows and Storage files are erased and the session signs out.
- **Not Available:**
  - Accurate photo-based 3D body reconstruction (`PHOTO_3D_RECONSTRUCTION_STATUS = "Not available yet"`).
  - Physical cloth simulation or guaranteed real-world garment sizing/fit.

---

## 5. Known Notes
- If upgrading an existing Supabase database from Phases 1–4, run [0006_style_intelligence_price_calendar.sql](supabase/migrations/0006_style_intelligence_price_calendar.sql) before exercising `/style`, `/calendar`, or item purchase prices in production.
- Next.js emits an informational build notice if another `package-lock.json` exists in a parent Windows user folder outside `X-VAULT`.
- Route 404 handling relies on Next.js's built-in `/_not-found` route to avoid a known Next.js `15.5.x` build invariant conflict between custom `app/not-found.tsx` and `app/global-error.tsx`.

---

## 6. Deferred Backlog (Not Built)
Kept intentionally deferred in [ROADMAP.md](ROADMAP.md):
- Travel packing assistant
- Capsule wardrobe
- Wishlist and shopping intelligence
- Social features
