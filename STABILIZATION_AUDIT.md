# VAULT — Stabilization Audit (Step 1)

**Date:** 2026-12-16
**Scope:** End-to-end audit across database/migrations, deployment/regions, navigation/back behavior, performance/lag, AI/smart routes, forms/errors, and 375px mobile UX.
**Rule:** Zero app code was modified during Step 1. Fixes begin only after your explicit approval of this audit.

---

## Summary of Critical Findings

| ID | Severity | Area | Problem Summary | Location |
| :--- | :--- | :--- | :--- | :--- |
| **AUD-01** | **BLOCKER** | Database / API | Saving items fails with `"Could not find the 'purchase_price' column of 'wardrobe_items' in the schema cache"` when migration `0006` hasn't been synced or PostgREST cache is stale; `POST`/`PATCH` routes unconditionally send `purchase_price`. | `supabase/migrations/0006_*.sql`, `app/api/wardrobe/items/route.ts`, `app/api/wardrobe/items/[id]/route.ts` |
| **AUD-02** | **BLOCKER** | Database / Code | **Column name mismatch:** `features/intelligence/server.ts` selects `decision` from `recommendation_feedback`, whereas `0003_outfits_and_history.sql` defines the column as `feedback_type`. Running `/style` recompute crashes with a SQL column error. | `features/intelligence/server.ts:116`, `supabase/migrations/0003_outfits_and_history.sql:179` |
| **AUD-03** | **BLOCKER** | AI / Serverless | `POST /api/avatar/jobs` and `/retry` trigger `void processImageJob(...)` *after* returning HTTP `202`. On Vercel Serverless Functions, background work is frozen/killed once the HTTP response finishes, leaving AI image jobs stuck in `pending`/`processing`. | `app/api/avatar/jobs/route.ts:139`, `app/api/avatar/jobs/[id]/retry/route.ts:58` |
| **AUD-04** | **BLOCKER** | AI / Provider | `GeminiImageGenerator` defaults to `'gemini-2.0-flash-exp-image-generation'` and swallows all non-2xx HTTP status/error bodies (`if (!response.ok) return null`), giving zero diagnostics when the model name is retired/unsupported or API quota/billing rejects it. | `lib/ai/gemini-image-gen.ts:3,69` |
| **AUD-05** | **MAJOR** | Forms / UI | Purchase Price input/hydration coerces `""` or `0` to `0` (`Number(row.purchase_price)` when `""`, or editing items saved with `0`) instead of keeping optional prices empty (`''` / `null`). | `features/wardrobe/server.ts:169`, `features/wardrobe/components/item-editor-modal.tsx:102` |
| **AUD-06** | **MAJOR** | Back Navigation | Opening modals (`Modal`, `ItemDetailModal`, `ItemEditorModal`, `OutfitRemixModal`, `OutfitCompareModal`, PIN modal) or stepping through the 8-step `StylingQuestionnaire` does not hook browser `history`/`popstate`, so pressing the phone Back button leaves the page and discards unsaved edits. | `components/ui/modal.tsx`, `features/outfits/components/styling-questionnaire.tsx`, `features/wardrobe/components/item-editor-modal.tsx` |
| **AUD-07** | **MAJOR** | Back Navigation | Login (`auth-form.tsx`) and Profile Unlock (`profile-picker.tsx`) use `router.push(...)` instead of `router.replace(...)`, leaving `/login` and `/profiles` stacked in Back history and causing unexpected `/login <-> /profiles` redirect loops when pressing Back. | `features/auth/components/auth-form.tsx:82,108`, `features/profiles/components/profile-picker.tsx:235` |
| **AUD-08** | **MAJOR** | Performance / Lag | Every workspace navigation runs **duplicate** auth + account + profile + avatar queries (`WorkspaceLayout` + Page `requireActiveWardrobeContext()` with no `React.cache`) plus a 3rd `auth.getUser()` inside `middleware.ts`. | `app/(workspace)/layout.tsx`, `features/profiles/server.ts`, `features/wardrobe/server.ts`, `middleware.ts` |
| **AUD-09** | **MAJOR** | Performance / Lag | Typing in My Vault search calls `router.replace()` on **every single keystroke** with zero debounce, firing full Next.js RSC server re-renders per character on mobile networks. | `features/wardrobe/components/my-vault-workspace.tsx:78,251` |
| **AUD-10** | **MAJOR** | Performance / Lag | Pages and APIs that do not display wardrobe thumbnails (`/style`, `/analytics`, `/calendar`, `POST /api/outfits/recommend`, `POST /api/outfits`, `POST /api/calendar`) still call `listWardrobeItemsForProfile()` and request Supabase Storage `createSignedUrls` for every photo. | `features/wardrobe/server.ts:101-137`, `app/(workspace)/style/page.tsx`, `app/(workspace)/analytics/page.tsx`, `app/(workspace)/calendar/page.tsx`, `app/api/outfits/recommend/route.ts` |
| **AUD-11** | **MAJOR** | Performance / DB | `getSavedOutfitByIdForProfile()` fetches and hydrates **all** saved outfits and signs **all** wardrobe photos just to read 1 outfit; multi-photo upload in `ItemEditorModal` uploads photos sequentially one by one; 8 foreign keys lack indexes. | `features/outfits/server.ts:197-204`, `features/wardrobe/components/item-editor-modal.tsx:430`, `supabase/migrations/0002-0006` |
| **AUD-12** | **MAJOR** | Mobile / Modals | `Modal` lacks a default `max-h-[90dvh] overflow-y-auto`, causing `ItemDetailModal`, `OutfitRemixModal`, `OutfitCompareModal`, and delete confirmations to clip on 375px phones; `MyStyleWorkspace` Influence slider only saves on `onMouseUp`/`onTouchEnd` (missed via keyboard or some mobile drags). | `components/ui/modal.tsx:62`, `features/intelligence/components/my-style-workspace.tsx:258` |
| **AUD-13** | **MAJOR** | Error Handling | Nearly 50 API routes return raw Postgres/Supabase `error.message` directly to UI toasts (`"new row violates..."`, `"schema cache..."`), exposing technical errors instead of friendly guidance. | `app/api/**/*.ts` (`Select-String` found 40+ direct `error.message` responses) |
| **AUD-14** | **MINOR** | Performance / UI | `WardrobeCard` runs staggered `y: 16` + `opacity` Framer Motion mount delays (`Math.min(index * 0.04, 0.32)`) on every card filter/search update; `next/image` `unoptimized` isn't explicit and Vercel region wasn't pinned near Supabase. | `features/wardrobe/components/wardrobe-card.tsx:40`, `next.config.ts` |

---

## Detailed Findings by Audit Area

### A. Database and Migration Drift

**Migration vs. Code Inventory Checked:**
- **20 public tables verified against migrations `0001`–`0006`:** `accounts`, `profiles`, `categories`, `subcategories`, `wardrobe_items`, `item_photos`, `outfits`, `outfit_items`, `recommendation_feedback`, `outfit_history`, `outfit_variations`, `favorites`, `collections`, `collection_outfits`, `avatar_configs`, `avatar_reference_photos`, `image_jobs`, `generated_images`, `style_preferences`, `outfit_calendar`.
- **2 private Storage buckets verified:** `wardrobe-photos` (`0002`), `avatar-assets` (`0005`), both `public = false` with `owns_storage_profile_path(name)`.

**Issues Found:**
1. **`AUD-01` (Blocker) — `wardrobe_items.purchase_price` schema cache drift:**
   - *Where:* `app/api/wardrobe/items/route.ts:125`, `app/api/wardrobe/items/[id]/route.ts:98`, `supabase/migrations/0006_style_intelligence_price_calendar.sql:10`.
   - *Cause:* Production Supabase either had not executed `0006` or PostgREST had not reloaded its schema cache (`notify pgrst, 'reload schema';`). Even when a user leaves purchase price blank, `POST /api/wardrobe/items` unconditionally sends `purchase_price: null`, causing `"Could not find the 'purchase_price' column of 'wardrobe_items' in the schema cache"`.
   - *Fix:* Run consolidated [STABILIZATION_SYNC.sql](supabase/STABILIZATION_SYNC.sql) (ending with `notify pgrst, 'reload schema';`), AND update `POST`/`PATCH` `/api/wardrobe/items` to omit `purchase_price` when `null` (on `POST`) and handle schema-cache fallback gracefully when no price was entered.
2. **`AUD-02` (Blocker) — `recommendation_feedback.decision` vs `feedback_type`:**
   - *Where:* `features/intelligence/server.ts:116` selects `decision`, and `features/intelligence/style-learner.ts:169` reads `fb.decision`, whereas `0003_outfits_and_history.sql:179` and `app/api/outfits/feedback/route.ts:38` store `feedback_type`.
   - *Repro:* Open `/style` → click **Refresh from History** (`POST /api/style/recompute`). Fails with column `recommendation_feedback.decision does not exist`.
   - *Fix:* Update `listFeedbackForProfile` in `features/intelligence/server.ts` and `computeLearnedStyleFromSignals` in `features/intelligence/style-learner.ts` (plus `RecommendationFeedbackRecord` type) to use `feedback_type`.
3. **Missing Foreign-Key Indexes (`AUD-11`):**
   - `wardrobe_items(profile_id, subcategory_id)`, `outfit_history(outfit_id)`, `favorites(outfit_id)`, `collection_outfits(outfit_id)`, `image_jobs(outfit_id)`, `generated_images(job_id)`, `generated_images(outfit_id)`, `outfit_calendar(outfit_id)` are added cleanly in `STABILIZATION_SYNC.sql`.

**How to Apply & Verify Consolidated SQL in Supabase:**
1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste the entire contents of [supabase/STABILIZATION_SYNC.sql](supabase/STABILIZATION_SYNC.sql) and click **Run**.
3. The script automatically runs `notify pgrst, 'reload schema';` and outputs 4 verification result tables at the bottom confirming:
   - All 20 `public` tables have `rowsecurity = true`.
   - `wardrobe_items.purchase_price` exists (`numeric`).
   - `wardrobe-photos` and `avatar-assets` exist with `public = false`.
   - `category_count = 5` and `subcategory_count = 30`.

---

### B. Environment and Deployment

- **Environment Variables Audited Across Codebase:**

| Variable | Visibility | Used In | Required? | Action in Vercel |
| :--- | :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Config** (Public) | `lib/supabase/env.ts` | Yes | Must be `https://<ref>.supabase.co`, Type = **Config** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Config** (Public) | `lib/supabase/env.ts` | Yes | Must match Project API `anon` key, Type = **Config** |
| `VAULT_SESSION_SECRET` | **Secret** (Server-only) | `lib/security/profile-session.ts` | Yes | Random >= 16 char string (never placeholder), Type = **Secret** |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** (Server-only) | `app/api/account/route.ts` | Optional | Enables deleting Auth login record in `DELETE /api/account` |
| `GEMINI_API_KEY` | **Secret** (Server-only) | `lib/ai/gemini-*.ts` | Optional | Enables optional Vision auto-tagging & Lookbook AI generation |
| `AI_ITEM_RECOGNIZER` | **Config/Secret** (Server) | `lib/ai/gemini-item-recognizer.ts` | Optional | Set `disabled` to force recognition off |
| `AI_IMAGE_GEN` | **Config/Secret** (Server) | `lib/ai/gemini-image-gen.ts` | Optional | Set `disabled` to force lookbook generation off |
| `GEMINI_VISION_MODEL` / `GEMINI_IMAGE_MODEL` | **Config** (Server) | `lib/ai/gemini-*.ts` | Optional | Model overrides if desired |

- **Supabase Auth URLs Check:**
  - Site URL: `https://vault-black-ten.vercel.app`
  - Redirect URLs: `https://vault-black-ten.vercel.app/**`, `https://vault-kartheekbalagas-projects.vercel.app/**`, `http://localhost:3000/**`
- **Vercel vs. Supabase Region Recommendation:**
  - Vercel Hobby defaults functions to **`iad1` (Washington, D.C., US East)**. If your Supabase project is in **Mumbai (`ap-south-1`)** or **Singapore (`ap-southeast-1`)** while you test from India, every server round-trip crosses US ↔ India (~220–280ms per query × 4 sequential queries = **~1 second+ pure network overhead per click**).
  - **Recommendation:** Check your Supabase project region (**Project Settings → General**) and set **Vercel → Project Settings → Functions → Function Region** to the closest matching region (e.g., `bom1` Mumbai or `sin1` Singapore if Supabase is in South/Southeast Asia, or `iad1` if Supabase is US East).

---

### C. Unexpected Back Navigation and Routing

1. **`AUD-06` (Major) — Hardware/Swipe Back closes page instead of closing Modals or Questionnaire steps:**
   - *Where:* `components/ui/modal.tsx`, `features/outfits/components/styling-questionnaire.tsx`.
   - *Repro:* Open a photo/detail/add-item modal on Android/iPhone, or step to Step 4 of Outfit Studio, then swipe Back. The browser navigates back to the previous route instead of dismissing the modal/step, discarding any typed fields.
   - *Fix:* Add lightweight optional `historyKey` / `popstate` stack handling inside `Modal` (push a harmless `#modal` state on open when none is active, handle `popstate` to call `onClose()`, clean up gracefully if closed by button without triggering extra navigation) and optional `history` step tracking (or unsaved-changes guard) in `ItemEditorModal` & `StylingQuestionnaire`.
2. **`AUD-07` (Major) — `router.push` on Login / Profile Activation creates Back-button loops:**
   - *Where:* `features/auth/components/auth-form.tsx:82,108`, `features/profiles/components/profile-picker.tsx:235`.
   - *Repro:* Log in (`/login` → `/profiles` via `push`) → unlock profile (`/vault` via `push`). Pressing Back from `/vault` goes to `/profiles`; pressing Back again hits `/login`, which middleware bounces forward to `/profiles`.
   - *Fix:* Use `router.replace(...)` on login/signup redirects and profile activation from `/profiles`, and use `AppShell`'s **Manage Profiles** link (not browser Back) to switch profiles cleanly. Also confirm `active_profile` HTTP-only cookie persists `30 days` cleanly across refreshes and Back navigation.

---

### D. Performance and Lag

1. **`AUD-08` (Major) — Duplicate Auth & Workspace Queries:** `WorkspaceLayout` and every page run `getAuthenticatedProfileWorkspace()` twice (`auth.getUser()`, `accounts`, `profiles`, `avatar_configs`), plus `middleware.ts` runs `auth.getUser()` first. Wrapping server workspace loaders and `getWardrobeTaxonomy` in React's `cache(...)` deduplicates per-request DB work inside Next.js App Router.
2. **`AUD-09` (Major) — Unthrottled Keystroke `router.replace()` in My Vault Search:** Typing in `MyVaultWorkspace` search fires `router.replace()` on every keystroke (`my-vault-workspace.tsx:251`), causing mobile typing lag and cascading server requests. Replacing with local immediate filtering + debounced `window.history.replaceState` sync keeps URL persistence without triggering RSC server roundtrips on every key.
3. **`AUD-10` (Major) — Unnecessary Photo Signed-URL Signing (`createSignedUrls`):** `/style`, `/analytics`, `/calendar`, `POST /api/outfits/recommend`, `POST /api/outfits`, and `POST /api/calendar` all call `listWardrobeItemsForProfile()` which parses photos and calls Storage `createSignedUrls`. Adding `{ signUrls?: boolean }` (`false` when photos aren't displayed) removes Storage RPCs on non-photo endpoints/pages.
4. **`AUD-11` (Major) — `getSavedOutfitByIdForProfile()` Over-fetching & Sequential Photo Uploads:** `getSavedOutfitByIdForProfile()` currently calls `listSavedOutfitsForProfile()` (fetching all outfits + all wardrobe items + signing all photos) just to edit/delete 1 outfit. Also `ItemEditorModal` uploads `pendingPhotos` sequentially (`await` inside `for` loop) instead of bounded parallel (`Promise.all`).
5. **`AUD-14` (Minor) — Staggered Re-animations:** `WardrobeCard` re-runs motion delays (`index * 0.04`) as cards reorder on filter. Limiting entrance animations to initial mount or instantaneous subtle fade reduces perceived lag on mobile.
- **Note on Measurements (Step 1 vs Step 2):** Baseline Next.js production bundle sizes from `next build` are already recorded (`103 kB` shared; `/vault` `180 kB`, `/studio` `182 kB`, `/avatar` `181 kB` — 3D scene excluded via `next/dynamic`). In **Step 2**, we will capture concrete **before & after** query/render counts and throttled mobile route timings cleanly on production build.

---

### E. AI Features — End-to-End Honest Audit

| Feature | Implementation & File | Service / Key Needed | Works Today? | Failure / Fallback Behavior | Honest Labelling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Wardrobe AI Auto-Tag (`ItemRecognizer`)** | `GeminiItemRecognizer` (`lib/ai/gemini-item-recognizer.ts` + `app/api/wardrobe/recognize/route.ts`) | `GEMINI_API_KEY` (server-only) | Works *only* when valid `GEMINI_API_KEY` is set in Vercel; otherwise unconfigured. | `8.5s` timeout + `15/5m` rate limit; swallows HTTP error status silently (`if (!res.ok) return null`); manual entry unaffected. | Pre-filled fields show `"AI suggestion"`; button shows `"AI Optional"` when disabled (should show clear `"Unavailable (server key unset)"` instead of ambiguous `"AI Optional"`). |
| **2. Dominant Color Extraction** | `extractDominantColorsFromFile` (`features/wardrobe/color-extractor.ts`) | None (local browser Canvas, \$0) | **Works 100% locally** on JPG/PNG/WebP. | Returns `null` silently on decode error; defaults cleanly to manual color picker. | Labeled as local color detection (not fake AI). |
| **3. Outfit Recommendation Engine** | `RulesOutfitRecommender` (`features/outfits/engine/rules-recommender.ts`) | None (deterministic TypeScript, \$0) | **Works 100%** offline/server-side. | Graceful `missingHints` when wardrobe is small. | Explicitly labeled `"Rules-based styling"` (not AI). |
| **4. Personal Style Learning (`My Style`)** | `computeLearnedStyleFromSignals` (`features/intelligence/style-learner.ts`, `server.ts`) | None (deterministic counting, \$0) | **BROKEN on recompute (`AUD-02`)** due to `.decision` vs `.feedback_type` mismatch in `recommendation_feedback` query! | Otherwise works deterministically once query column is fixed. | Explicitly labeled deterministic counting ("Not an AI model"). |
| **5. Weather-Based Styling** | `OpenMeteoWeatherProvider` (`lib/weather/open-meteo.ts`, `app/api/weather/route.ts`) | None (`api.open-meteo.com` free API, permission-gated geolocation) | **Works** with `5s` timeout & `30/5m` rate limit. | Falls back immediately to manual condition chips (`Cold`, `Cool`, `Mild`, `Warm`, `Hot`, `Rainy`). | Displays `(Live)` vs `(Manual)`. |
| **6. AI Fashion Image Generation** | `GeminiImageGenerator` (`lib/ai/gemini-image-gen.ts`, `app/api/avatar/jobs/route.ts`) | `GEMINI_API_KEY` (server-only) | **BROKEN on Vercel (`AUD-03` & `AUD-04`)**: (a) `void processImageJob(...)` gets killed after `202` response on Vercel serverless; (b) `gemini-2.0-flash-exp-image-generation` may reject/404 depending on region/model retirement and swallows API error body. | Disabled for `child` profiles (`403`); `5/24h` + `5/5m` rate limits; shows `"Unavailable"` if `GEMINI_API_KEY` missing. | Every generated image carries `"AI-generated"` badge. |

**Proposed Fixes for Step 2 (Area E):**
- Replace `void processImageJob(...)` in `app/api/avatar/jobs/route.ts` and `retry/route.ts` with Next.js `after()` (or awaited bounded execution) + surface sanitized provider error reason (`403`/`404`/`429`/timeout) in `image_jobs.error_message` instead of swallowing non-2xx responses!
- Default `GeminiImageGenerator` model to a current GA image-capable model (`gemini-2.5-flash-image` with `GEMINI_IMAGE_MODEL` env override) OR mark clear `"Unavailable"` with real reason when Gemini returns model/billing error.
- Make `ItemEditorModal`'s recognition button honest when `!aiEnabled` (show a helpful disabled/info state `"AI Auto-Tag Unavailable"` rather than clickable `"AI Optional"` pretending to work).
- Fix `AUD-02` (`feedback_type` column).

---

### F. Forms, Errors and Data Handling

1. **Bug #2 — Purchase Price default / `0` coercion (`AUD-05`):**
   - `features/wardrobe/server.ts:169` converts `""` to `0` (`Number("") === 0`); editing an item saved with `0` shows `"0"` instead of `""`. Fix: treat `<= 0` or `""` as `null` in hydration, API handlers, and editor initialization so optional price is always empty (`""`) unless `> 0`.
2. **Raw DB/Technical Error Leakage (`AUD-13`):**
   - Over 40 API endpoints return raw `error.message` directly to UI toasts (`"Could not find the '...' column in the schema cache"`, `"violates check constraint..."`, `"duplicate key value..."`).
   - *Proposed Fix:* Add a shared `toFriendlyApiError(err, fallback)` mapper in `lib/errors.ts` that logs the technical error via `logError(...)` and maps known Postgres/Supabase codes (`42703`/`PGRST204` schema drift, `23505` duplicate name, `23503` invalid reference, `23514` validation constraint, `42501` permission denied) into plain-language messages.
3. **Double-Submit & Loading Guards:**
   - Verified `ItemEditorModal`, `ProfilePicker`, `AuthForm`, `OutfitRemixModal`, `CalendarWorkspace`, `PrivacyWorkspace` mostly guard with `saving`/`submitting` states, EXCEPT quick-action buttons on `WardrobeCard` / `ItemDetailModal` (`patchItem` Favorite/Status/Archive) and `FavoritesCollectionsWorkspace` delete/collection actions (`deletingOutfit` exists, while collection add/remove & `ItemDetailModal` actions can rapid-fire on double-tap). Will add per-action busy locks in Step 2.

---

### G. Full Mobile (`375px`) & Desktop Walkthrough Checklist

- **Modals on `375px` (`AUD-12`):** Shared `Modal` component lacks `max-h-[90dvh] overflow-y-auto`, causing `OutfitRemixModal`, `OutfitCompareModal`, and `ItemDetailModal` to overflow vertically on small phone screens.
- **`MyStyleWorkspace` Slider (`AUD-12`):** `influence_weight` saves only on `onMouseUp`/`onTouchEnd`; adding a debounced save on `onChange` ensures keyboard and mobile touch adjustments always persist cleanly.
- **Profile Isolation:** Verified all 18 personal tables enforce `ENABLE` + `FORCE ROW LEVEL SECURITY` via `owns_profile(profile_id)` and both Storage buckets remain private (`public = false`) via `owns_storage_profile_path(name)`.

---

## Step 1 Complete — Awaiting Your Approval

No application code was edited during this audit. Please review:
1. This audit ([STABILIZATION_AUDIT.md](STABILIZATION_AUDIT.md))
2. The consolidated idempotent SQL script ([supabase/STABILIZATION_SYNC.sql](supabase/STABILIZATION_SYNC.sql))

Confirm **"approve"** (or let me know any adjustments) and I will immediately execute **Step 2: Fixes, Regressions & Verification**.
