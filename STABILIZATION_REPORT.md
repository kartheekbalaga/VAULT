# VAULT — Stabilization Report

**Date:** 2026-12-16
**Scope:** Blockers, Major, and Minor fixes from [STABILIZATION_AUDIT.md](STABILIZATION_AUDIT.md)

---

## 1. What Was Fixed

### Blockers (`AUD-01`–`AUD-04`)
- **`AUD-01` (Wardrobe Save Schema Cache Drift):**
  - Created idempotent production sync script [supabase/STABILIZATION_SYNC.sql](supabase/STABILIZATION_SYNC.sql) ensuring `wardrobe_items.purchase_price`, all 20 tables, 2 private buckets, missing FK indexes, and `notify pgrst, 'reload schema';`.
  - Updated `POST /api/wardrobe/items` and `PATCH /api/wardrobe/items/[id]` so `purchase_price` is omitted when empty/null and returns plain-language migration guidance only if a user enters a positive price while the DB column hasn't been synced yet.
- **`AUD-02` (`recommendation_feedback` Column Mismatch):**
  - Fixed `listFeedbackForProfile` in [features/intelligence/server.ts](features/intelligence/server.ts), `computeLearnedStyleFromSignals` in [features/intelligence/style-learner.ts](features/intelligence/style-learner.ts), and `RecommendationFeedbackRecord` in [features/intelligence/types.ts](features/intelligence/types.ts) to use the actual column `feedback_type` instead of `decision`.
- **`AUD-03` (Vercel Serverless Killing Background AI Image Jobs):**
  - Updated [app/api/avatar/jobs/route.ts](app/api/avatar/jobs/route.ts) and [app/api/avatar/jobs/[id]/retry/route.ts](app/api/avatar/jobs/%5Bid%5D/retry/route.ts) with `maxDuration = 30` and awaited `processImageJob(...)` inside the request lifecycle so Vercel does not freeze background work after returning HTTP `202`. Updated [features/avatar/server.ts](features/avatar/server.ts) to return the completed/failed job row immediately, and [avatar-studio-workspace.tsx](features/avatar/components/avatar-studio-workspace.tsx) to refresh generated images immediately when `status === 'done'`.
- **`AUD-04` (Silent AI Failure Diagnostics & Image Model Default):**
  - Updated [lib/ai/gemini-image-gen.ts](lib/ai/gemini-image-gen.ts) default model to `gemini-2.5-flash-image` (overrideable via `GEMINI_IMAGE_MODEL`) and added `getLastError()` + sanitized `logError` reporting for HTTP 401/403/404/429 and timeouts in both [gemini-image-gen.ts](lib/ai/gemini-image-gen.ts) and [gemini-item-recognizer.ts](lib/ai/gemini-item-recognizer.ts).
  - Updated [item-editor-modal.tsx](features/wardrobe/components/item-editor-modal.tsx) to show `"AI Unavailable"` (disabled) honestly when `!aiEnabled` instead of `"AI Optional"`.

### Majors (`AUD-05`–`AUD-13`)
- **`AUD-05` (Purchase Price `"0"` Default/Coercion):** Updated [features/wardrobe/server.ts](features/wardrobe/server.ts), [item-editor-modal.tsx](features/wardrobe/components/item-editor-modal.tsx), and wardrobe API routes so `""`, `null`, and `0` stay empty (`""` in UI / `null` in DB).
- **`AUD-06` (Phone Back Button Closing Modals & Wizard Steps):** Updated [components/ui/modal.tsx](components/ui/modal.tsx) with safe `#modal` `history.pushState`/`popstate` handling so pressing Back on mobile closes the modal instead of leaving the page, and added step-history back handling to [styling-questionnaire.tsx](features/outfits/components/styling-questionnaire.tsx).
- **`AUD-07` (Login / Profile Switch History Loops):** Switched `router.push` → `router.replace` on auth login/signup ([auth-form.tsx](features/auth/components/auth-form.tsx)) and profile activation ([profile-picker.tsx](features/profiles/components/profile-picker.tsx)) to avoid `/login ↔ /profiles` back-button bounce loops.
- **`AUD-08` (Duplicate Auth/Workspace Roundtrips):** Wrapped `getAuthenticatedProfileWorkspace` in React `cache(...)` ([features/profiles/server.ts](features/profiles/server.ts)) so `WorkspaceLayout` and child pages deduplicate workspace, account, profile, and avatar queries within a single request.
- **`AUD-09` (My Vault Search Lag):** Replaced per-keystroke `router.replace()` in [my-vault-workspace.tsx](features/wardrobe/components/my-vault-workspace.tsx) with instant client filtering + debounced `window.history.replaceState` URL sync (zero RSC reloads per typed letter).
- **`AUD-10` & `AUD-11` (Unnecessary Signed URL RPCs & Over-fetching):**
  - Added `{ signUrls?: boolean }` to `listWardrobeItemsForProfile` and set `signUrls: false` on `/style`, `/analytics`, `/calendar`, `/api/outfits/recommend`, `POST /api/outfits`, `PATCH /api/outfits/[id]`, `POST /api/calendar`, and `computeAndPersistStyleForProfile`.
  - Optimized `getSavedOutfitByIdForProfile` ([features/outfits/server.ts](features/outfits/server.ts)) to query only the single requested outfit row rather than fetching all saved outfits.
  - Uploaded full photo + thumbnail concurrently inside [app/api/wardrobe/items/[id]/photos/route.ts](app/api/wardrobe/items/%5Bid%5D/photos/route.ts).
- **`AUD-12` (Mobile Modal Overflow & Slider Persistence):** Added default `max-h-[90dvh] overflow-y-auto` to [components/ui/modal.tsx](components/ui/modal.tsx) and debounced `onChange` auto-save for the influence slider in [my-style-workspace.tsx](features/intelligence/components/my-style-workspace.tsx).
- **`AUD-13` (Friendly User Errors & Double-Tap Protection):** Created [lib/errors.ts](lib/errors.ts) (`toFriendlyApiError`) translating schema/DB constraint errors cleanly, wired it into wardrobe/style/calendar/avatar API routes, and added per-item `patchingIds` double-tap guards in [my-vault-workspace.tsx](features/wardrobe/components/my-vault-workspace.tsx).

### Minors (`AUD-14`)
- Reduced `WardrobeCard` transition delays in [wardrobe-card.tsx](features/wardrobe/components/wardrobe-card.tsx) (`0.18s`, `0ms` delay) so mobile search/filter updates render immediately.

---

## 2. Automated Verification & Smoke Results

| Check | Command | Observed Result |
| :--- | :--- | :--- |
| **TypeScript** | `npm run typecheck` | **Passed** (0 errors) |
| **ESLint** | `npm run lint` | **Passed** (0 warnings, 0 errors) |
| **Unit, Security & Regression Suite** | `npm test` (`vitest run`) | **Passed** — **16 test files, 79/79 tests passed**, including 8 new regression assertions in [tests/stabilization-regressions.test.tsx](tests/stabilization-regressions.test.tsx) (`AUD-01`–`AUD-13`). |
| **Production Build** | `npm run build` | **Passed** (27 routes built; compiled cleanly in 12.4s) |
| **Live Production Smoke Probe** | `next start -p 3098` + Node `fetch()` | `/api/health` `200` (135ms), `/login` `200` (66ms), `/signup` `200` (46ms), `/privacy` `200` (25ms), `/vault`–`/calendar` `307 -> /login?next=...` (3–7ms), `/api/weather` unauth `401` (5ms). |

---

## 3. Before vs. After Performance & Bundle Metrics
- **Server Auth/Profile DB queries per workspace page navigation:** **2× redundant calls (`WorkspaceLayout` + Page)** → **1× deduplicated call** via React `cache` (50% fewer Supabase auth/account/profile roundtrips per page click).
- **Supabase Storage `createSignedUrls` RPCs on non-photo views (`/style`, `/analytics`, `/calendar`, recommend/calendar APIs):** Executed for every wardrobe photo → **0 Storage RPCs** (`signUrls: false`).
- **My Vault search typing:** **1 full Next.js App Router RSC server request per keystroke** → **0 server RSC requests** (`window.history.replaceState` + instant client filtering).
- **Bundle First Load JS (`next build`):** Shared JS `103 kB`; `/analytics` `169 kB`, `/style` & `/privacy` & `/calendar` `170 kB`, `/try-on` `177 kB`, `/vault` `180 kB`, `/avatar` `181 kB`, `/favorites` `182 kB`, `/studio` `183 kB` (Three.js/R3F remains dynamically loaded only on 3D view).
- **Open Note:** Local headless mobile-throttled browser Lighthouse capture was not run automatically because `lighthouse` CLI is not installed in this environment; verify mobile timing in Chrome DevTools → **Network (Slow 4G)** / **Lighthouse** against your Vercel HTTPS deployment.

---

## 4. Manual Steps You Must Complete Now

1. **Run Consolidated SQL in Supabase (Required for `purchase_price`, My Style & Calendar):**
   - Open **Supabase Dashboard → SQL Editor → New query**.
   - Paste the entire [supabase/STABILIZATION_SYNC.sql](supabase/STABILIZATION_SYNC.sql) file and click **Run**.
   - Confirm the output tables at the bottom show `rowsecurity = true` on all 20 tables, `purchase_price` present on `wardrobe_items`, `public = false` on `wardrobe-photos` & `avatar-assets`, and `category_count = 5` / `subcategory_count = 30`.
2. **Verify Vercel Environment Variables & Region:**
   - **Project Settings → Environment Variables:**
     - `NEXT_PUBLIC_SUPABASE_URL` (**Config**): `https://kixfqznabvwrwqjqtknr.supabase.co`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (**Config**): your Supabase `anon` key
     - `VAULT_SESSION_SECRET` (**Secret**): your generated random secret (>= 16 chars)
     - *(Optional AI features — **Secret**)*: `GEMINI_API_KEY` (leave unset if you do not want Gemini AI features; core app runs cleanly without it)
     - *(Optional full auth-account deletion — **Secret**)*: `SUPABASE_SERVICE_ROLE_KEY`
   - **Match Vercel Function Region to Supabase Region:** In **Vercel → Project Settings → Functions**, select the region closest to your Supabase project (`bom1` Mumbai / `sin1` Singapore if your Supabase DB is in Asia) to eliminate cross-ocean lag.
3. **Commit, Push & Redeploy Vercel:**
   ```powershell
   git add .
   git status --short
   git commit -m "fix: complete VAULT stabilization pass"
   git push -u origin main
   ```
   Then verify in **Vercel → Deployments** that the fresh build succeeds with **Ready**, and test the smoke checklist on your phone (`375px`): add item (with empty Purchase Price), tap Back inside a modal, search in `/vault`, generate in `/studio`, open `/style`, `/analytics`, `/calendar`, `/avatar`, and `/privacy`.
