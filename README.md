# VAULT — Family Digital Wardrobe & Personal Atelier

**VAULT** is a private, multi-profile family digital wardrobe, deterministic outfit studio, interactive avatar atelier, and personal style manager built on Next.js, TypeScript, Tailwind CSS, Motion, React Three Fiber, and Supabase.

> [!NOTE]
> VAULT prioritizes privacy and honest software behavior: core wardrobe management, rules-based styling, analytics, calendar planning, and 2D/3D avatars work at **\$0/month** without any external AI keys.

---

## Features by Phase

- **Phase 1 — Foundation & Family Accounts:** Dark editorial design system (with remembered light mode), WCAG-accessible tokens, `prefers-reduced-motion` support, skippable VAULT logo intro, Supabase Auth, Netflix-style multi-profile switcher with optional 4-digit per-profile PINs, parental/child guards, and configurable currency/temperature/measurement units.
- **Phase 2 — My Vault (`/vault`):** 5 main fashion categories and full subcategories, multi-photo client-side compression & thumbnails, private Supabase Storage (`wardrobe-photos`) via signed URLs, instant dominant color extraction, search/filter/sort persisted in URL, archive/restore, status tracking (`clean`/`worn`/`laundry`), optional purchase price, and opt-in Gemini Flash auto-tagging.
- **Phase 3 — Outfit Studio (`/studio`) & Favorites (`/favorites`):** Interactive 8-step questionnaire, deterministic `RulesOutfitRecommender`, non-destructive Outfit Remix (save as new variation; overwrite requires confirmation), side-by-side outfit comparison, persistent collections, wear history, and safe handling of archived/deleted items (`ON DELETE SET NULL` + snapshot triggers).
- **Phase 4 — Avatar Studio (`/avatar`) & Virtual Try-On (`/try-on`):** Customizable 2D animated vector avatar reused across the app, lazy-loaded 3D parametric React Three Fiber viewer (with WebGL error boundary fallback), and optional quota-capped Gemini lookbook generation (requires explicit photo upload consent; disabled by default for child profiles).
- **Phase 5 — Intelligence, Quality & Launch:**
  - **My Style (`/style`):** Transparent, deterministic preference weights counted from favorites, wear history, and feedback with On/Off toggle, influence slider, per-weight deletion, reset, and export (never labelled AI).
  - **Wardrobe Analytics (`/analytics`):** Category composition, most/least worn pieces, wardrobe gaps, duplicate hints, and optional cost-per-wear.
  - **Outfit Calendar (`/calendar`):** Date-based outfit planning, wear history log, and ±3 day repetition warnings.
  - **Open-Meteo Weather:** Permission-gated local weather lookup with manual fallback inside Outfit Studio.
  - **Privacy & Data Control (`/privacy`):** Self-service profile/account JSON export and permanent deletion of both database rows and Storage objects.

---

## Local Setup (Windows PowerShell)

1. Install dependencies:
   ```powershell
   npm install
   ```
2. Copy environment template and fill in your Supabase keys:
   ```powershell
   Copy-Item .env.example .env.local
   ```
   Open `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and a random `VAULT_SESSION_SECRET`.
3. Run SQL migrations `supabase/migrations/0001_*.sql` through `0006_*.sql` in your Supabase Dashboard SQL Editor.
4. Start development server:
   ```powershell
   npm run dev
   ```
5. *(Optional)* Seed sample test wardrobe items in development only:
   ```powershell
   npm run seed:wardrobe
   ```

---

## Verification Scripts

```powershell
npm run typecheck   # TypeScript check (tsc --noEmit)
npm run lint        # ESLint check
npm test            # Vitest unit, UI, and API isolation suite
npm run build       # Production Next.js build
npm run format      # Prettier formatting
```

---

## Deployment

See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) for full instructions on deploying to Vercel + Supabase Free Tier from a fresh clone.
