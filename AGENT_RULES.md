# AGENT_RULES.md

These rules are permanent across all phases of building **VAULT**.

1. **`VAULT_SPEC.md` is the single source of truth.** Never silently change or remove approved requirements. If a change is needed, explain the trade-off and ask the user first.
2. **Build one phase at a time.** Preserve working code when making changes.
3. **Never expose API keys or secrets in frontend code or git.** Use `.env.local` for local secrets and provide a sanitized `.env.example`.
4. **Never claim an AI feature works if it is a placeholder.** Label placeholders clearly in both the UI and in code.
5. **The app must keep working if any optional AI service is unavailable.** Core wardrobe, outfit, and profile workflows must degrade gracefully without breaking.
6. **All personal data is scoped to a `profile_id` and protected by Row Level Security (RLS).** Never allow one family member's private data to leak into another member's space without explicit authorization.
7. **Respect `prefers-reduced-motion`.** Animate only GPU-friendly `transform` and `opacity` properties, and lazy-load images and 3D scenes.
8. **Run full verification after each phase.** After completing a phase, run lint, typecheck, build, and tests, then write a short `PHASE_REPORT.md` documenting what was built, what was tested, and known gaps.
9. **Never start the next phase without explicit user approval.**

## Database & `profile_id` Isolation Standard

- **Every future personal table MUST be keyed by `profile_id`** (`profile_id uuid not null references public.profiles(id) on delete cascade`), including wardrobe items, item photos, outfits, outfit variations, favorites, collections, avatar configs, and style preferences.
- **Every personal table MUST enable and force Row Level Security (`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`)** and enforce ownership via `public.owns_profile(profile_id)` (with `is_shared = false` default unless an explicit opt-in sharing rule is approved).
- **Never trust a client-supplied `profile_id` alone:** Server routes and mutations must read the active `profile_id` from the HMAC-signed `HttpOnly` session cookie and verify it belongs to the authenticated user's household account.
