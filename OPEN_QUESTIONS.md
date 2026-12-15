# OPEN_QUESTIONS.md

**Status:** Finalized (all 10 architectural decisions locked using the recommended Option A for each question).

## Final Decisions Summary

| # | Topic | Final Decision |
| :--- | :--- | :--- |
| **1** | Family Account & Auth Model | **Option A:** Shared household Supabase login (`family_id`) + profile switcher + optional 4-digit per-profile PINs + server-verified active `profile_id` RLS scoping |
| **2** | Child Profiles & Parental Controls | **Option A:** Role-based profiles (`admin` / `member` / `child`) with parental controls over child AI image generation, external sharing, and wardrobe management |
| **3** | Optional Family Sharing | **Option A:** Strictly private by default (`is_shared = false`), RLS blocks cross-profile reads until an opt-in sharing feature is explicitly enabled |
| **4** | AI Providers (Recognition & Image Gen) | **Option A:** Google Gemini API (Flash Vision for garment tagging; Gemini/Imagen for P4 fashion image generation) behind modular server-side adapters |
| **5** | Monthly Budget Limit | **Option A:** \$0 / month (free tiers only: Supabase Free, Vercel Hobby, Gemini free tier with strict rate limits & rules-based fallback) |
| **6** | Supabase Account & Project | **Option A:** Existing/user-created Supabase cloud project configured via `.env.local` (with `.env.example` template) at start of P1 |
| **7** | Target Platforms | **Option A:** Responsive Web App + Installable PWA (desktop, tablet, mobile browsers + web manifest) |
| **8** | Language, Region & Units | **Option A:** English UI with configurable per-family/per-profile units (°C / °F, metric `cm/kg` vs imperial `ft-in/lbs`, selectable currency e.g. `INR ₹` / `USD $`) |
| **9** | P4 3D Avatar & Try-On Scope | **Option A:** Customizable parametric 3D avatar (height/weight/proportions, skin/hair/features) + layered 3D garment models in Three.js/R3F |
| **10** | Photo Processing & Privacy | **Option A:** Client-side compression + optional in-browser WASM background removal + explicit opt-in before sending photos to cloud AI (with parental gate for face/body photos) |

---

### 1. Family Account & Authentication Model (Affects DB Schema & RLS)
`VAULT_SPEC.md` describes a Netflix-style family profile switcher where each member's data is strictly isolated. How should family members sign in?
- **Option A (Recommended — FINAL DECISION): Shared family account + per-profile PINs + separate optional logins later.** One primary household login (`family_id`) unlocks the profile picker; each `profile_id` can optionally have a 4-digit PIN, and RLS + server-verified active profile tokens enforce strict `profile_id` scoping.
- **Option B:** Separate login account per family member (`auth.uid()` maps 1-to-1 to `profile_id`).
- **Option C:** Hybrid household + individual logins.

### 2. Child Profiles & Parental Controls (Affects Auth, Roles & AI Guardrails)
Should kids get restricted profiles with parental controls, or are all profiles equal?
- **Option A (Recommended — FINAL DECISION): Role-based profiles (`admin` / `member` / `child`).** Parents (`admin`) can create/delete profiles, set a PIN on adult profiles, toggle whether a `child` profile can access AI image generation or external sharing, and manage a child's wardrobe on their behalf.
- **Option B:** Equal profiles.
- **Option C:** Parent-managed child profiles without full role permissions.

### 3. Optional Family Sharing (Affects RLS Policies & UI)
May family members optionally share items or outfits with each other?
- **Option A (Recommended — FINAL DECISION): Strictly private by default, with schema ready for opt-in sharing later.** Every item and outfit belongs strictly to one `profile_id` (`is_shared = false`), and RLS blocks cross-profile reads until an explicit sharing feature is enabled.
- **Option B:** Opt-in item/outfit sharing enabled immediately.
- **Option C:** No sharing ever.

### 4. AI Provider(s) for Image Recognition & Image Generation (Affects Backend Adapters & Keys)
Which AI provider(s) do you want to use? *(Core features work even if AI is turned off or unavailable.)*
- **Option A (Recommended — FINAL DECISION): Google Gemini API** (`gemini-2.5-flash` or latest Flash for fast wardrobe photo tagging + Gemini/Imagen for P4 fashion image generation) — single API key via server-side adapters, generous free/low-cost developer tier, structured JSON output.
- **Option B:** OpenAI (GPT-4o-mini / `gpt-image-1`).
- **Option C:** Split providers (Vision LLM + Replicate/Fal.ai IDM-VTON).
- **Option D:** No external AI API yet (rules-only).

### 5. Monthly Budget Limit for AI & Hosting (Affects Storage, Image Quotas & Model Choice)
What is your target monthly budget once deployed?
- **Option A (Recommended — FINAL DECISION): \$0 / month (Free tiers only).** Supabase free tier, Vercel hobby tier, client-side image compression, deterministic rules-based styling, and rate-limited free-tier AI calls with graceful fallback.
- **Option B:** Up to \$20–\$50 / month.
- **Option C:** \$50+ / month.

### 6. Supabase Account & Project Readiness (Affects P1 Setup)
Do you already have a Supabase account and project created?
- **Option A (Recommended — FINAL DECISION): Yes, user has (or will create) a Supabase cloud project** and will put its URL and keys into `.env.local` when P1 starts (documented in `.env.example`).
- **Option B:** Guide setup from scratch.
- **Option C:** Local Supabase CLI (Docker).

### 7. Target Platforms (Affects Layout, PWA & Asset Caching)
Where do you plan to use VAULT?
- **Option A (Recommended — FINAL DECISION): Responsive Web App + Installable PWA.** Works in desktop, tablet, and mobile browsers with "Add to Home Screen" manifest and touch-friendly navigation. *(Service worker must never cache private signed image URLs insecurely.)*
- **Option B:** Web browser only (no PWA manifest).
- **Option C:** Native mobile wrapper (Capacitor / React Native).

### 8. Language, Region, Currency & Weather Units (Affects Formatting & P5)
Are there specific regional defaults VAULT should use?
- **Option A (Recommended — FINAL DECISION): English UI, configurable per-family or per-profile units** (°C vs °F for weather, metric `cm/kg` vs imperial `ft-in/lbs` for measurements, and selectable currency like `INR ₹` / `USD $` if optional cost-per-wear is tracked later).
- **Option B:** Fixed US defaults.
- **Option C:** Fixed metric/single-region defaults.

### 9. 3D Avatar & Virtual Try-On Scope for P4 (Affects Data Model & 3D Pipeline)
In P4, how should the Interactive 3D Avatar (`Section 6B`) be built initially?
- **Option A (Recommended — FINAL DECISION): Customizable parametric 3D avatar + layered 3D garment models.** Users enter height/weight/body proportions and pick skin/hair/features to customize a Three.js character, then preview outfit colorways/garment types on it—fast, private, \$0 per-avatar API fees, and clearly labeled as a visual preview rather than an exact body scan.
- **Option B:** Photo-to-3D reconstruction via external SDK/service.
- **Option C:** Minimal 3D showcase only.

### 10. Garment Photo Processing & Privacy (Affects P2 Upload Pipeline)
When users upload clothing photos (and later face/body reference photos for P4), how should images be handled?
- **Option A (Recommended — FINAL DECISION): Client-side compression + optional in-browser WASM background removal + explicit opt-in before sending any photo to cloud AI.** All images stay in private Supabase Storage; cloud AI only receives photos when the user triggers an AI feature (with an extra confirmation and parental gate for any face/body reference photos).
- **Option B:** Automatic cloud background removal & AI tagging on every upload.
- **Option C:** Raw photo upload only, zero AI processing.
