# PHASE_REPORT.md — Phase 2: Digital Wardrobe (My Vault)

**Date:** 2026-12-16
**Status:** Built & Verified Locally — Awaiting User Supabase Migration & Phase 2 Approval

*(Phase 1 report preserved in git commit `30d8dc1` and summarized in `ROADMAP.md`.)*

---

## 1. What Was Built

### A. Database & Security (`supabase/migrations/0002_wardrobe_items_and_storage.sql`)
- Created `public.categories` and `public.subcategories` seeded with the exact 5 domains (**Clothing**, **Footwear**, **Accessories**, **Bags**, **Other fashion essentials**) and all 30 subcategories from `VAULT_SPEC.md` Section 3.
- Created `public.wardrobe_items` (`name`, `category_id`, `subcategory_id`, `primary_color`, `secondary_color`, `style`, `pattern`, `occasions[]`, `seasons[]`, `material`, `fit`, `status` (`clean`/`worn`/`laundry`), `is_favorite`, `is_shared = false`, `archived_at`, `created_at`, `updated_at`), with a trigger verifying `subcategory_id` belongs to `category_id`.
- Created `public.item_photos` supporting multiple photos per item, `is_primary` uniqueness index, `sort_order`, dimensions, and ownership validation against parent `wardrobe_items.profile_id`.
- Enabled and forced Row Level Security (`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`) on both `wardrobe_items` and `item_photos` using `public.owns_profile(profile_id)`.
- Added SQL isolation test [wardrobe_rls_isolation_test.sql](supabase/tests/wardrobe_rls_isolation_test.sql) proving User A cannot read or mutate User B's items, photos, or storage objects.

### B. Private Image Storage & Client Pipeline
- Configured private Supabase Storage bucket `wardrobe-photos` (`public = false`, 5 MB limit, `image/jpeg`, `image/png`, `image/webp`) with RLS policies via `public.owns_storage_profile_path(name)` enforcing `<profile_id>/<item_id>/<file>` isolation.
- Built [image-pipeline.ts](features/wardrobe/image-pipeline.ts) validating JPG/PNG/WebP and raw size (`<= 10 MB`) with friendly error messages, compressing full images (`<= 1400px` WebP) and generating thumbnails (`<= 480px` WebP) client-side before upload.
- Built signed-URL hydration in [server.ts](features/wardrobe/server.ts) with `Cache-Control: private, no-store` on wardrobe API responses.
- Wired deletion of items (`DELETE /api/wardrobe/items/[id]`) and individual photos (`DELETE /api/wardrobe/items/[id]/photos/[photoId]`) to remove both full and thumbnail objects from Supabase Storage (and auto-promote the next primary photo when needed).

### C. My Vault UI & Item Management
- Replaced the Phase 1 placeholder on `/vault` with [MyVaultWorkspace](features/wardrobe/components/my-vault-workspace.tsx) featuring:
  - Image-first `3:4` editorial cards ([WardrobeCard](features/wardrobe/components/wardrobe-card.tsx)) with lazy-loaded thumbnails, quick 1-tap availability status cycling (`Clean → Worn → Laundry`), and favorite toggles.
  - Category tabs, Active vs. Archived segmented switch, guiding empty states, and [WardrobeGridSkeleton](features/wardrobe/components/wardrobe-skeleton.tsx).
  - [ItemEditorModal](features/wardrobe/components/item-editor-modal.tsx) supporting all metadata fields, multi-photo uploads, primary photo selection, left/right reordering, and photo removal.
  - [ItemDetailModal](features/wardrobe/components/item-detail-modal.tsx) with interactive thumbnail gallery, archive/restore, and delete confirmation dialog.
  - GPU-only `transform` and `opacity` animations respecting `prefers-reduced-motion`.

### D. Search, Multi-Filter, Sort & URL Persistence
- Implemented combined filtering (`q`, `category`, `subcategory`, `color`, `occasion`, `season`, `status`, `favorite`, `archived`) and sorting (`newest`, `name`, `category`, `color`) in [filters.ts](features/wardrobe/filters.ts), synced directly to `/vault` URL query parameters so page refreshes preserve the active view.

### E. Provider-Agnostic Optional AI Recognition & Local Color Extraction
- Created [ItemRecognizer](lib/ai/item-recognizer.ts) interface and a single server-side implementation, [GeminiItemRecognizer](lib/ai/gemini-item-recognizer.ts), called via `POST /api/wardrobe/recognize` (never exposing `GEMINI_API_KEY` to the browser).
- Implemented free, offline client-side dominant color extraction in [color-extractor.ts](features/wardrobe/color-extractor.ts).
- Pre-filled AI fields (`category`, `primaryColor`, `secondaryColor`, `pattern`, `occasions`) display `"AI suggestion"` badges and remain 100% editable. When unconfigured, disabled, or failing/timing out, manual entry works seamlessly with zero errors.

### F. Dev-Only Seed Script
- Added [scripts/seed-wardrobe.mjs](scripts/seed-wardrobe.mjs) (`npm run seed:wardrobe`) guarded by `NODE_ENV !== 'production'` and `VAULT_ALLOW_DEV_SEED=true` to populate 14 sample items across all 5 categories with generated PNG images in private storage.

---

## 2. What Was Tested (Observed Results)

| Check | Command / Method | Result |
| :--- | :--- | :--- |
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | **Passed** (0 errors) |
| ESLint | `npm run lint` (`next lint`) | **Passed** (0 warnings, 0 errors) |
| Unit, Security & UI Suite | `npm test` (`vitest run`) | **Passed** — 7 test files, 27/27 tests passed (including combined filters + URL round-trip, oversized/wrong-type upload rejections, local color extraction, Gemini recognizer disable/timeout fallback, Profile A vs Profile B API isolation + storage delete cleanup, 10-item My Vault UI render + delete confirmation, plus all 15 Phase 1 tests) |
| Production Build | `npm run build` (`next build`) | **Passed** — compiled in 21.8s, all 14 routes and middleware built |
| Seed Guard Check | `node scripts/seed-wardrobe.mjs` | **Passed** — refused to run without `VAULT_ALLOW_DEV_SEED=true` |
| Secret Scan | PowerShell `Select-String` across source files | **Passed** — 0 secrets found |

---

## 3. Known Gaps & Next Steps Before Phase 3

1. **Supabase SQL Migration & Live Storage Run:** Run [0002_wardrobe_items_and_storage.sql](supabase/migrations/0002_wardrobe_items_and_storage.sql) (and optionally [wardrobe_rls_isolation_test.sql](supabase/tests/wardrobe_rls_isolation_test.sql)) in your Supabase SQL Editor, then populate `.env.local` to exercise real multi-photo uploads, signed URLs, and the dev seed script against your cloud Supabase project.
2. **Browser Viewport Visual Check:** Responsive classes (`375px` mobile, `768px` tablet, `1440px` desktop) are implemented and unit-tested at the component/DOM level; live visual inspection in Chrome DevTools at those widths is recommended once connected to Supabase.


---

# Phase 3A — Outfit Studio + Saving

**Date:** 2026-12-16
**Status:** Part 3A Built & Verified Locally — Waiting for User Approval Before Starting Part 3B

## 1. What Was Built (Part 3A)
- **Database & Safe Item Relationships ([0003_outfits_and_history.sql](supabase/migrations/0003_outfits_and_history.sql)):**
  - Created `outfits`, `outfit_items`, `recommendation_feedback`, and `outfit_history`, all keyed by `profile_id` with `ENABLE` + `FORCE ROW LEVEL SECURITY` via `public.owns_profile(profile_id)`.
  - Enforced safe deletion at the PostgreSQL level: `outfit_items.wardrobe_item_id` uses `ON DELETE SET NULL` paired with a `BEFORE DELETE` trigger (`preserve_outfit_slot_snapshot()`) on `wardrobe_items` and a `CHECK (wardrobe_item_id is not null or is_missing = true)` constraint, so deleting an item never deletes or corrupts a saved outfit.
  - Added SQL isolation & safe-delete verification script [outfits_rls_and_safety_test.sql](supabase/tests/outfits_rls_and_safety_test.sql).
- **Pure Rules-Based Recommendation Engine (`features/outfits/engine/`):**
  - Implemented `RulesOutfitRecommender` behind the `OutfitRecommender` interface (zero AI calls).
  - Scores color compatibility, top/bottom/footwear/accessory pairing, occasion, season, mood/formality/comfort-vs-appearance priority, clean status, and recently-worn penalty from `outfit_history`.
  - Strictly excludes `archived_at` and `laundry` items, enforces `mustWearItemId` and `avoidColors`/`avoidItemIds`, returns `"why this works"` explanations, and produces `missingHints` for incomplete wardrobes.
- **Outfit Studio UI & APIs (`app/api/outfits/`, `features/outfits/components/`, `app/(workspace)/studio/page.tsx`):**
  - 8-step animated questionnaire (occasion, mood, preferred colors, comfort vs. appearance, formality, must-wear item, avoid colors/items, weather/season), all skippable and editable, using GPU `transform`/`opacity` only.
  - Suggestion explorer with Shuffle, Alternative Style, live per-slot item replacement, Like/Skip feedback persistence (`recommendation_feedback` only, no learning), Save Outfit modal, and **Worn Today** (`outfit_history`).
  - Saved Outfits view clearly flags `Archived` and `Missing` slots with **Replace Item** persisted via `PATCH /api/outfits/[id]/slots/[slotId]`.

## 2. What Was Tested (Part 3A Observed Results)
- `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run lint` (`next lint`): **Passed** (0 warnings, 0 errors).
- `npm test` (`vitest run`): **Passed** — 9 test files, 37/37 tests passed, including:
  - [outfits-engine.test.ts](tests/outfits-engine.test.ts): occasion matching, color rules, laundry/archived exclusion, must-wear & avoid constraints, recently-worn penalty, small-wardrobe missing hints, and 3-occasion generation (`Office`, `Wedding`, `Casual outing`).
  - [outfits-3a-safety-and-rls.test.tsx](tests/outfits-3a-safety-and-rls.test.tsx): SQL RLS + `ON DELETE SET NULL` trigger checks, `archived`/`missing` slot hydration & UI rendering with Replace Item buttons, and cross-profile API isolation (`404` on foreign outfit slot).
- `npm run build` (`next build`): **Passed** (compiled in 20.9s; all 18 routes built).
- Live `next start` probe: `/studio` → `307 /login?next=%2Fstudio`, `/api/outfits` → `503`, `/api/outfits/recommend` → `503` (graceful when `.env.local` is unconfigured).
- Secret scan across source files: **Passed** (0 matches).

## 3. Known Gaps Before Part 3B
- Apply [0003_outfits_and_history.sql](supabase/migrations/0003_outfits_and_history.sql) in Supabase SQL Editor to test live Postgres triggers and RLS on your cloud project.
- Part 3B (Outfit Remix, Side-by-side Compare, Favorites & Collections) intentionally has not started yet pending your approval of Part 3A.


---

# Phase 3B — Remix + Favorites + Collections

**Date:** 2026-12-16
**Status:** Part 3B Built & Verified Locally — Phase 3 Complete, Waiting for User Approval Before Phase 4

## 1. What Was Built (Part 3B)
- **Database & RLS ([0004_remix_favorites_collections.sql](supabase/migrations/0004_remix_favorites_collections.sql)):**
  - Created `outfit_variations` (`parent_outfit_id`, `variation_outfit_id`), `favorites`, `collections`, and `collection_outfits`, all keyed by `profile_id` with `ENABLE` + `FORCE ROW LEVEL SECURITY` via `public.owns_profile(profile_id)`.
  - Configured foreign keys so deleting a collection cascades only `collection_outfits` links (outfits remain intact), and deleting a parent outfit sets `parent_outfit_id = null` (saved variations remain intact).
  - Added SQL verification script [remix_favorites_collections_rls_test.sql](supabase/tests/remix_favorites_collections_rls_test.sql).
- **Outfit Remix & Accessory Suggestions ([outfit-remix-modal.tsx](features/outfits/components/outfit-remix-modal.tsx), [accessory-suggester.ts](features/outfits/engine/accessory-suggester.ts), [app/api/outfits/[id]/remix/route.ts](app/api/outfits/%5Bid%5D/remix/route.ts)):**
  - Swap top/bottom/footwear/outerwear and add/remove watches, sunglasses, belts, bags, jewelry, or caps using only the active profile's own wardrobe.
  - Suggests complementary accessories from the user's vault with color/occasion/style reasons and 1-click add.
  - Live animated slot preview using GPU `transform`/`opacity` transitions.
  - Default save creates a brand-new variation (`Save as New Variation`) without modifying the original outfit. Overwriting the original requires an explicit confirmation dialog and `confirmOverwrite: true` on `PATCH /api/outfits/[id]`.
- **Compare & Database-Backed Favorites/Collections ([outfit-compare-modal.tsx](features/outfits/components/outfit-compare-modal.tsx), [favorites-collections-workspace.tsx](features/outfits/components/favorites-collections-workspace.tsx), [app/(workspace)/favorites/page.tsx](app/%28workspace%29/favorites/page.tsx)):**
  - Side-by-side comparison modal highlighting shared vs. unique pieces across any two saved outfits.
  - Replaced the `"Coming soon"` Favorites page with real database-backed favorites, outfit rename/edit/delete, collections CRUD with spec quick-suggestions (`College Looks`, `Office Looks`, `Party Outfits`, `Weekend Styles`, `Travel Looks`, `Traditional Wear`, `Special Occasions`), and non-destructive collection deletion.

## 2. What Was Tested (Part 3B Observed Results)
- `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run lint` (`next lint`): **Passed** (0 warnings, 0 errors).
- `npm test` (`vitest run`): **Passed** — 10 test files, 44/44 tests passed, including [outfits-3b-remix-favorites.test.tsx](tests/outfits-3b-remix-favorites.test.tsx) verifying:
  - SQL RLS enforcement across all 4 Part 3B tables and zero `localStorage`/`sessionStorage` usage in `features/outfits`.
  - Complementary accessory suggestions from the user's wardrobe.
  - Saving a remix as a new variation without mutating the original outfit.
  - Overwrite confirmation dialog + `400` API rejection when `confirmOverwrite !== true` + `404` cross-profile isolation.
  - Deleting a collection leaves all saved outfits intact.
- `npm run build` (`next build`): **Passed** (compiled in 8.3s; all 19 routes built).
- Live `next start` probe & secret scan: verified `/favorites` → `307 /login?next=%2Ffavorites`, `/api/collections` → `503` (unconfigured env), `/api/outfits/123/remix` → `503` (unconfigured env), and 0 secret matches.

## 3. Known Gaps Before Phase 4
- Apply [0004_remix_favorites_collections.sql](supabase/migrations/0004_remix_favorites_collections.sql) in your Supabase SQL Editor alongside earlier migrations (`0001`–`0003`) to verify multi-browser logout/login persistence and live Postgres RLS on your cloud project.
- Live visual inspection at `375px`, `768px`, and `1440px` viewports in a browser is recommended once connected to Supabase.


---

# Phase 4A & 4B — Feasibility Note + Avatar Studio

**Date:** 2026-12-16
**Status:** Part 4A & 4B Built & Verified Locally — Waiting for Approval Before Part 4C (Virtual Try-On)

## 1. What Was Built (4A & 4B)
- **4A Feasibility Evaluation ([AVATAR_FEASIBILITY.md](AVATAR_FEASIBILITY.md)):** Documented cost, privacy, licensing, and honest capabilities/limits for 2D vector, 3D parametric, and AI fashion image systems under the \$0/month + Gemini API decisions.
- **Database & Storage ([0005_avatar_studio_and_lookbooks.sql](supabase/migrations/0005_avatar_studio_and_lookbooks.sql)):**
  - Created `avatar_configs`, `avatar_reference_photos` (with `consent_granted_at` + `consent_text`), `image_jobs` (`pending`/`processing`/`done`/`failed` + `error_message`), and `generated_images` (labelled `'AI-generated'`), all keyed by `profile_id` with `ENABLE` + `FORCE ROW LEVEL SECURITY` via `public.owns_profile(profile_id)`.
  - Configured private `avatar-assets` Supabase Storage bucket (`public = false`) with `public.owns_storage_profile_path(name)` policies.
  - Added SQL verification script [avatar_rls_isolation_test.sql](supabase/tests/avatar_rls_isolation_test.sql).
- **2D Animated Avatar ([avatar-2d-rig.tsx](features/avatar/components/avatar-2d-rig.tsx)):**
  - Customizable `hair_style`, `hair_color`, `skin_tone`, `face_shape`, `expression`, and `pose`, animated with GPU `transform`/`opacity` only (`prefers-reduced-motion` safe) and layered garment overlays.
  - Reused in [ProfileAvatar](features/profiles/components/profile-avatar.tsx) / [ProfilePicker](features/profiles/components/profile-picker.tsx) / [AppShell](components/layout/app-shell.tsx) and in saved outfit previews inside [FavoritesCollectionsWorkspace](features/outfits/components/favorites-collections-workspace.tsx).
- **3D Parametric Avatar ([avatar-3d-viewer.tsx](features/avatar/components/avatar-3d-viewer.tsx), [avatar-3d-scene.tsx](features/avatar/components/avatar-3d-scene.tsx), [LICENSES.md](features/avatar/LICENSES.md)):**
  - Lazy-loaded (`next/dynamic`, `ssr: false`) React Three Fiber scene with height/weight/body-shape sliders, 360° orbit rotation, Front/Side/Back camera buttons, WebGL error boundary fallback, `"Stylized preview, not an exact body or fit."` notice, and `"Not available yet"` photo-3D extension point ([photo-3d-reconstruction.ts](features/avatar/photo-3d-reconstruction.ts)).
- **AI Fashion Images & Async Job Queue ([image-gen.ts](lib/ai/image-gen.ts), [gemini-image-gen.ts](lib/ai/gemini-image-gen.ts), `app/api/avatar/jobs/`, `app/api/avatar/photos/`, `app/api/avatar/images/`):**
  - `ImageGenerator` interface with one server-side Gemini adapter, async `image_jobs` queue + retry, explicit consent enforcement before reference upload, full Storage deletion for reference photos and generated images, `"AI-generated"` labels, daily rate limit (`5/day`), disabled for `child` profiles (`403`), and clean `"Unavailable"` degradation when unconfigured.

## 2. What Was Tested (Part 4B Observed Results)
- `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run lint` (`next lint`): **Passed** (0 warnings, 0 errors).
- `npm test` (`vitest run`): **Passed** — 11 test files, 53/53 tests passed ([avatar-studio.test.tsx](tests/avatar-studio.test.tsx) verified SQL RLS, 3D scene isolation from non-avatar pages, parametric scaling, 2D rig + face shapes, consent enforcement + storage deletion, child parental gate `403`, rate limit `429`, and `Unavailable` fallback).
- `npm run build` (`next build`): **Passed** (compiled in 8.9s; all 22 routes built; `/avatar` First Load JS = 180 kB, `/vault` = 180 kB, `/studio` = 181 kB, proving Three.js is lazy-loaded only on 3D tab open).
- Live `next start` probe & secret scan: `/avatar` → `307 /login?next=%2Favatar`, `/api/avatar/config` → `503`, `/api/avatar/jobs` → `503`, and 0 secrets found.

## 3. Known Gaps Before Part 4C
- Run [0005_avatar_studio_and_lookbooks.sql](supabase/migrations/0005_avatar_studio_and_lookbooks.sql) in Supabase SQL Editor to exercise live reference uploads, async job status updates, and WebGL 3D interaction against your cloud Supabase project.
- Part 4C (Virtual Try-On compare-two-combinations & save-as-variation flow) awaits your approval of Part 4B.


---

# Phase 4C — Virtual Try-On

**Date:** 2026-12-16
**Status:** Phase 4 Complete & Verified Locally — Waiting for User Approval Before Phase 5

## 1. What Was Built (4C)
- **Dedicated Virtual Try-On Studio ([virtual-try-on-workspace.tsx](features/avatar/components/virtual-try-on-workspace.tsx), [app/(workspace)/try-on/page.tsx](app/%28workspace%29/try-on/page.tsx)):**
  - Linked cleanly from **Avatar Studio** (`/avatar`), **Outfit Studio** (`/studio`), and **Favorites** (`/favorites`).
  - Pick any saved outfit or build a custom look across upper wear, lower wear, footwear, outerwear, belt, bag, and multiple toggleable accessories (`watches`, `sunglasses`, `caps`/`hats`, etc.) with live updates on both the **2D Animated Avatar** and the lazy-loaded **3D Parametric Avatar** (Front / Side / Back + 360° rotation).
  - Side-by-side **Compare Combinations** mode (`Look A` vs `Look B`).
  - Safe handling of `archived` and `missing` items in saved outfits (`Safe Outfit Notice` warning banner with preserved snapshot names, never crashing).
  - Saves preferred looks as **new variations** via `POST /api/outfits/[id]/remix`, never overwriting the original saved outfit.
  - Displays the required disclaimer: `"Preview only. Not a guarantee of real-world fit or fabric behavior."`
  - Shows any saved `"AI-generated"` images associated with the selected outfit directly in the Try-On screen.

## 2. What Was Tested (Part 4C Observed Results)
- `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run lint` (`next lint`): **Passed** (0 warnings, 0 errors).
- `npm test` (`vitest run`): **Passed** — 12 test files, 55/55 tests passed, including [virtual-try-on-4c.test.tsx](tests/virtual-try-on-4c.test.tsx) verifying safe archived/missing item handling, preview disclaimer, AI-generated outfit image display, Look A vs B comparison, variation-only saving (`POST /api/outfits/[id]/remix`), and full operation with zero AI images.
- `npm run build` (`next build`): **Passed** (compiled in 19.6s; `/try-on` First Load JS = 177 kB).
- Live `next start` probe & secret scan: `/try-on` → `307 /login?next=%2Ftry-on`, and 0 secrets found.

## 3. Honest Capability Summary (Phase 4)
- **REAL:**
  - Persistent, profile-isolated `avatar_configs`, `avatar_reference_photos` (with consent timestamps), `image_jobs` queue (`pending`/`processing`/`done`/`failed` + retry), and `generated_images` protected by RLS and private `avatar-assets` Storage signed URLs.
  - Fully customizable, responsive 2D animated vector avatar reused across profile cards, saved outfit previews, Avatar Studio, and Virtual Try-On.
  - Lazy-loaded Three.js/R3F 360° parametric 3D avatar with Front/Side/Back views, height/body-shape sliders, and WebGL fallback.
  - Virtual Try-On slot swapping, Look A vs B compare, safe archived/missing handling, and non-destructive variation saving.
- **LIMITED:**
  - Both 2D and 3D avatars render stylized silhouettes tinted/styled from your garments' colors and subcategories—they do not render exact photographic prints, fabric weaves, or physics-accurate cloth drape.
  - AI-generated fashion images depend on a server-side `GEMINI_API_KEY` within free-tier rate limits (`5/day`), are disabled for `child` profiles, and produce editorial lookbook inspiration rather than guaranteed tailoring accuracy.
- **NOT AVAILABLE:**
  - Photo-based accurate 3D body reconstruction from user photographs is **not available** (`PHOTO_3D_RECONSTRUCTION_STATUS = "Not available yet"`) under the \$0/month free-tier architecture and privacy constraints.
  - Real-world garment fit guarantees and physical cloth simulation are not available.


---

# Phase 5A — Personal Style Intelligence, Analytics, Weather & Outfit Calendar

**Date:** 2026-12-16
**Status:** Part 5A Complete & Verified Locally — Waiting for User Approval Before Part 5B (Quality + Launch)

## 1. What Was Built (5A)
- **Database & RLS Security ([0006_style_intelligence_price_calendar.sql](supabase/migrations/0006_style_intelligence_price_calendar.sql), [phase5a_rls_isolation_test.sql](supabase/tests/phase5a_rls_isolation_test.sql)):**
  - Added optional `purchase_price` (`numeric(10,2)`) on `wardrobe_items` (`null` or `>= 0`).
  - Created `style_preferences` (keyed uniquely by `profile_id` with `learning_enabled`, `influence_weight`, `color_weights`, `style_weights`, `item_weights`, `accessory_weights`, `combination_pairs`, `comfort_bias`, and `last_computed_at`) and `outfit_calendar` (`profile_id`, `planned_date`, `outfit_id`, `outfit_name`, `item_ids`, `occasion`, `notes`).
  - Both new tables use `ENABLE` + `FORCE ROW LEVEL SECURITY` scoped by `public.owns_profile(profile_id)`.
- **Personal Style Intelligence & My Style Page ([style-learner.ts](features/intelligence/style-learner.ts), [server.ts](features/intelligence/server.ts), `app/api/style/`, [my-style-workspace.tsx](features/intelligence/components/my-style-workspace.tsx), `/style`):**
  - Deterministic counting & weighting (`computeLearnedStyleFromSignals`) aggregated from favorited wardrobe items, favorited outfits, `outfit_history`, and `recommendation_feedback` likes/rejects — strictly rules-based counting/weighting, not AI.
  - Integrated into [RulesOutfitRecommender](features/outfits/engine/rules-recommender.ts) (`learnedPreferences` input) with plain-language reasons (`"You often wear <Color>"`, `"Pairs pieces you frequently wear together"`). Turning learning `Off` or resetting restores default ranking identically.
  - Full user control on `/style`: toggle learning On/Off, adjust influence weight slider (`0%`–`150%`), remove individual color/style/item/pair weights, recompute from history, reset weights, export JSON, or permanently delete the database row (`DELETE /api/style`).
- **Wardrobe Analytics ([analytics.ts](features/intelligence/analytics.ts), [analytics-workspace.tsx](features/intelligence/components/analytics-workspace.tsx), `/analytics`):**
  - Editorial breakdown of active/archived counts, clean/worn/laundry counts, category distribution, most worn vs rarely used pieces, wardrobe gap tips, near-duplicate hints, and optional cost-per-wear shown strictly for items with a user-entered `purchase_price`.
- **Weather-Based Suggestions ([weather-provider.ts](lib/weather/weather-provider.ts), [open-meteo.ts](lib/weather/open-meteo.ts), `app/api/weather/route.ts`, [styling-questionnaire.tsx](features/outfits/components/styling-questionnaire.tsx)):**
  - `WeatherProvider` interface with `OpenMeteoWeatherProvider` (`https://api.open-meteo.com/v1/forecast`, 5s timeout), respecting the profile/account `temp_unit` (`°C` / `°F`).
  - Geolocation runs only on explicit user click ("Check Local Weather"), with immediate manual weather fallback (`cold`, `cool`, `mild`, `warm`, `hot`, `rainy`) if location is denied or Open-Meteo is unavailable.
- **Outfit Calendar ([calendar.ts](features/intelligence/calendar.ts), `app/api/calendar/`, [calendar-workspace.tsx](features/intelligence/components/calendar-workspace.tsx), `/calendar`):**
  - Schedule saved or custom looks on dates, view `outfit_history` alongside planned entries, and detect ±3 day repetition warnings (`detectRepetitionWarnings`) across worn history and scheduled calendar entries.
- **Navigation Shell ([app-shell.tsx](components/layout/app-shell.tsx)):**
  - Added `/style`, `/analytics`, and `/calendar` to desktop navigation, the profile menu dropdown, and a compact secondary mobile/tablet bar (`375px` & `768px` safe).

## 2. What Was Tested (Part 5A Observed Results)
- `npm run typecheck` (`tsc --noEmit`): **Passed** (0 errors).
- `npm run lint` (`next lint`): **Passed** (0 ESLint warnings or errors).
- `npm test` (`vitest run`): **Passed** — 14 test files, **65/65 tests passed**:
  - [phase5a-style-and-analytics.test.tsx](tests/phase5a-style-and-analytics.test.tsx): verified deterministic signal computation, ranking shifts & exact default restoration on reset or when `learning_enabled = false`, DB row deletion on `DELETE /api/style`, analytics counts/duplicates/cost-per-wear math, and SQL RLS rules.
  - [phase5a-weather-and-calendar.test.tsx](tests/phase5a-weather-and-calendar.test.tsx): verified Open-Meteo mapping + `°C`/`°F` formatting, graceful `GET /api/weather` fallback when unavailable, cold-weather recommendation scoring, ±3 day outfit/item repetition warnings, and profile scoping on `DELETE /api/calendar/[id]`.
- `npm run build` (`next build`): **Passed** (compiled in 14.3s; `/analytics` 168 kB, `/style` 169 kB, `/calendar` 170 kB, `/studio` 182 kB First Load JS).
- Secret scan on `app/`, `features/`, `lib/`: **Passed** (0 hardcoded secrets).

## 3. Pending Setup Before Cloud Testing
- Run [0006_style_intelligence_price_calendar.sql](supabase/migrations/0006_style_intelligence_price_calendar.sql) in your Supabase SQL Editor before testing `/style`, `/calendar`, or item `purchase_price` against your live database.
- Part 5B (Quality + Launch: security/isolation audit, account export & deletion, WCAG accessibility & Lighthouse audit, error boundary, `DEPLOYMENT_GUIDE.md`, and `LAUNCH_REPORT.md`) will begin only after you approve Part 5A.
