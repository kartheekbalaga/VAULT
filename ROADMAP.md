# ROADMAP.md

VAULT is built incrementally across five consolidated phases, preserving every requirement in `VAULT_SPEC.md` (mapping Section 14's 10 steps into 5 verifiable delivery milestones) and incorporating the finalized architectural decisions in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md) and [TECH_STACK.md](TECH_STACK.md).

No phase begins until the previous phase passes verification (`lint`, `typecheck`, `build`, `tests`, and `PHASE_REPORT.md`) and receives explicit user approval.

## Build Phases

| Phase | Name | Scope (Aligned with `VAULT_SPEC.md` & Locked Decisions) | Status |
| :--- | :--- | :--- | :--- |
| **P1** | **Foundation + Family Accounts** | Next.js + TS + Tailwind + Motion setup; PWA manifest & responsive shell; dark-first editorial design system + light theme & `prefers-reduced-motion` tokens; animated VAULT intro & Netflix-style profile switcher; Supabase Auth (`family_id` household login), role-based profiles (`admin` / `member` / `child`), optional 4-digit per-profile PINs, parental control toggles, configurable region/units (°C/°F, metric/imperial, currency), `profile_id`-scoped RLS (`is_shared = false` default), and `.env.example`. | Completed (Pending User Approval) |
| **P2** | **Digital Wardrobe (My Vault)** | All 5 item domains (Clothing, Footwear, Accessories, Bags, Other essentials) & subcategories; client-side image compression + optional lazy WASM background removal; private Supabase Storage scoped to `profile_id`; multi-photo lazy-loaded item cards; full metadata (colors, style, occasion, season, material/fit, clean/worn/laundry status, favorites); search/filter/sort/edit/archive/delete; opt-in Gemini Flash Vision auto-tagging via `lib/ai/vision` (editable fields, rate-limited, graceful manual fallback). | Not started |
| **P3** | **Outfits (Studio, Remix, Favorites, Collections)** | Outfit Studio interactive occasion & preference questionnaire; deterministic rules-based recommendation engine (\$0, offline-capable, color/occasion/weather/availability/cooldown aware); shuffle/replace/compare/like/reject; Outfit Remix (swap garments, suggest complementary wardrobe accessories, never auto-overwrite originals); persistent database-backed Favorites, Collections, outfit variations, outfit history, and safe handling of archived/deleted items. | Not started |
| **P4** | **Avatar Studio + Virtual Try-On** | Three decoupled systems tied to `profile_id`: (A) lightweight SVG + Motion 2D animated avatar; (B) lazy-loaded Three.js/R3F interactive 360° parametric 3D avatar (height/weight/proportions, layered 3D garment models & colorways, labeled honestly as a visual preview); (C) opt-in Gemini/Imagen realistic fashion lookbook generator (quota-capped, parental-gated for `child` profiles, clearly labeled if unconfigured/unavailable); plus Virtual Try-On connecting Wardrobe + Outfit Studio + Avatar Studio. | Not started |
| **P5** | **Intelligence + Quality + Launch** | Personal Style Intelligence (learning from favorites, rejects, wear history, comfort/color preferences with full user control); Smart Wardrobe Analytics & Open-Meteo weather-based styling (using profile °C/°F units); cross-profile RLS & child-parental-control security tests; performance/lazy-loading & PWA cache-safety audit; responsive & `prefers-reduced-motion` verification; error handling; and \$0 free-tier deployment readiness. | Not started |

---

## Backlog (Post-Launch / Future Expansion)

Items from `VAULT_SPEC.md` Section 10 deferred until after P1–P5 (unless explicitly promoted by the user):

- **Travel packing assistant:** Destination and duration selection, multi-day outfit generation, and packing checklists built from existing wardrobe items.
- **Capsule wardrobe:** Versatile-item discovery and multi-outfit generation from a minimal clothing subset.
- **Wishlist and shopping intelligence:** Saved purchase candidates, wardrobe gap detection, and complementary purchase suggestions.
- **Social features:** Optional outfit/collection sharing and friend look-voting (strictly opt-in; VAULT remains personal/family-first).
- **Outfit calendar (future module):** Planning future outfits and avoiding excessive repetition over a calendar view.
