# TECH_STACK.md

Technology stack for **VAULT**, aligned with `VAULT_SPEC.md` and the finalized architectural decisions in `OPEN_QUESTIONS.md` (\$0/month free-tier target, shared household login + `profile_id` RLS isolation, role-based parental controls, responsive PWA, Gemini AI adapters, and parametric 3D avatars). No single library is assumed to handle every AI or avatar feature—each capability uses a specialized, swappable module.

---

## 1. Core Application Stack

### Frontend & Full-Stack Framework: **Next.js (App Router) + React + TypeScript (PWA-enabled)**
- **Reason:** Delivers SSR/RSC performance, clean App Router navigation, server-side Route Handlers for keeping AI/Supabase service secrets off the client, strict end-to-end type safety, and installable PWA manifest support for mobile/tablet home screens.
- **Trade-offs & Risks:**
  - Server/Client component boundaries require discipline around Motion animations and Three.js canvases (must be client-only and dynamically imported).
  - PWA caching must strictly exclude private authenticated data and signed image URLs so one profile's cached assets never leak to another profile on a shared device.
  - Hobby hosting serverless timeouts (e.g., 10–60s) require async status handling for slower P4 image-generation jobs.
- **Cost:** \$0 (open-source; deployed on Vercel Hobby free tier).

### Styling & Design System: **Tailwind CSS**
- **Reason:** Rapidly enforces VAULT's dark-first editorial design system (charcoal, black, cream, champagne/silver tokens, optional light theme), responsive breakpoints, and configurable unit/currency display tokens with zero runtime CSS overhead.
- **Trade-offs & Risks:**
  - Utility-heavy JSX can become noisy without shared UI primitives (`Card`, `Button`, `Sheet`, typography tokens).
  - Requires upfront CSS variables to switch dark/light themes cleanly without flash of unstyled content.
- **Cost:** \$0 (open-source).

### UI Motion & Transitions: **Motion (`motion/react`)**
- **Reason:** Provides GPU-friendly `transform`/`opacity` animations (cinematic VAULT intro, Netflix-style profile switcher, staggered wardrobe reveals, questionnaire transitions) with built-in `prefers-reduced-motion` support via `MotionConfig`.
- **Trade-offs & Risks:**
  - Bundle overhead (~30–40 KB gzipped) unless loaded with `LazyMotion` + `domAnimation`.
  - Animating layout properties (`width`, `height`, `top`, `left`) or heavy blurs causes jank on budget phones—must stick strictly to `transform` and `opacity`.
- **Cost:** \$0 (open-source).

### Database, Auth, Storage & Isolation: **Supabase Cloud (PostgreSQL + Supabase Auth + Supabase Storage)**
- **Reason:** Provides relational modeling for profiles/items/outfits/collections, household authentication, private signed-URL photo storage, and PostgreSQL Row Level Security (RLS) for strict `profile_id` isolation (`is_shared = false` by default).
- **Locked Auth & RLS Pattern (per Decision #1–#3):**
  - One primary household login (`family_id`) opens the Netflix-style profile switcher; profiles carry roles (`admin` / `member` / `child`) and optional 4-digit PINs (hashed server-side).
  - Active `profile_id` is bound via an HTTP-only server-signed session/context passed into Postgres RLS checks so private records (`wardrobe_items`, `outfits`, `collections`, `avatar_configs`, `style_preferences`) cannot be read or mutated across profiles.
- **Trade-offs & Risks:**
  - Free-tier Supabase projects pause after 7 days of inactivity and cap storage at 1 GB / DB at 500 MB—client-side image compression before upload is mandatory to stay well inside 1 GB.
  - Signed storage URLs add slight latency and require careful cache-busting when photos are updated or profiles switch.
- **Cost:** \$0/month on Supabase Free Tier (cloud project supplied via `.env.local`). Upgrade trigger: ~\$25/mo Pro if storage exceeds 1 GB or always-on non-pausing DB is needed.

---

## 2. Avatar & Virtual Try-On Stack (Three Separate Systems, P4)

Per `VAULT_SPEC.md` Sections 6 & 7 and Decision #9, **three separate technical systems** share the user's `profile_id` identity config:

### A. 2D Animated Avatar: **Layered SVG / Vector Rig + Motion (`motion/react`)**
- **Reason:** Lightweight, crisp vector avatar with customizable hairstyles, expressions, poses, and layered garment silhouettes animated smoothly via `transform` and `opacity`.
- **Trade-offs & Risks:**
  - Relies on curated vector asset layers and mapped wardrobe colors/silhouettes rather than rendering arbitrary raw garment photos directly onto the vector character.
- **Cost:** \$0 (in-house SVG components + Motion).

### B. Interactive 3D Avatar & 3D Try-On: **Three.js + React Three Fiber (`@react-three/fiber` + `@react-three/drei`)**
- **Reason:** Renders lazy-loaded (`next/dynamic`, `ssr: false`) 360° interactive 3D scenes featuring a **customizable parametric 3D character** (height, weight, proportions, skin, hair) paired with **layered 3D garment meshes and mapped wardrobe colorways/textures**.
- **Trade-offs & Risks:**
  - **Scope boundary:** Three.js/R3F only renders WebGL scenes; we are intentionally **not** using a third-party photo-to-3D body-scan SDK (avoiding vendor lock-in, API fees, and body-photo privacy risks).
  - The 3D preview must be labeled honestly in the UI as an approximate visual preview—not a real-world fit guarantee or physics-accurate fabric drape.
  - Must dispose geometries/textures on unmount and compress assets (Draco/KTX2) to stay smooth on mobile GPUs.
- **Cost:** \$0 (MIT open-source; procedural/in-house parametric rigs and CC0 base meshes).

### C. AI-Generated Realistic Fashion Images & Lookbooks: **Google Gemini Image Generation Adapter (`lib/ai/image-gen`)**
- **Reason:** Generates editorial fashion photoshoots and realistic outfit previews on explicit user request, isolated behind a swappable server-side adapter.
- **Trade-offs & Risks:**
  - High latency (5–30s+) requiring async job state and cancellation/fallback UI.
  - Strict rate limits / daily quotas required to stay within the \$0/month free-tier budget; if free-tier image generation is unavailable or exhausted, the feature must clearly report its status/limit without breaking 2D or 3D avatar views.
  - Parental gate (`admin` toggle) and explicit privacy confirmation required before sending any face/body reference photos (disabled by default for `child` profiles).
- **Cost:** \$0 within Gemini API free-tier limits (quota-capped per profile/day); pay-as-you-go if upgraded later.

---

## 3. AI, Image Processing & Recommendation Stack (Modular & Degradable)

All AI features live behind `lib/ai/*` interfaces so VAULT works 100% cleanly even if `GEMINI_API_KEY` is missing, rate-limited, or offline.

### Client-Side Image Pipeline (P2): **Browser Canvas Compression + Optional WASM Background Removal (`@imgly/background-removal`)**
- **Reason:** Compresses/resizes photos on-device before upload (protecting Supabase's 1 GB free storage limit) and offers free, private in-browser garment cutout removal with zero external API cost.
- **Trade-offs & Risks:**
  - WASM background-removal model (~20–40 MB) downloads on first opt-in use and can be heavy on low-RAM phones—must be strictly optional and lazy-loaded on demand.
- **Cost:** \$0.

### AI-Assisted Item Recognition (P2): **Google Gemini Flash Vision Adapter (`lib/ai/vision`)**
- **Reason:** Extracts structured JSON clothing attributes (category, subcategory, dominant colors, pattern, style, suitable occasions, season) when the user explicitly clicks "Auto-tag with AI", pre-filling an editable form.
- **Trade-offs & Risks:**
  - Free-tier RPM/RPD limits and occasional misclassification (especially traditional wear or dark fabrics)—all fields remain manually editable, and manual entry works with zero AI dependency.
- **Cost:** \$0 within Gemini AI Studio free tier; low per-request cost if scaled beyond free quota.

### Outfit Recommendation & Style Intelligence (P3 & P5): **Deterministic TypeScript Rules Engine + Optional Gemini Reranking**
- **Reason:** Scores wardrobe compatibility (occasion, weather/season, color harmony, upper/lower/footwear/accessory rules, laundry/clean status, recent-wear cooldown, learned user preferences) locally at \$0 cost with instant response times.
- **Trade-offs & Risks:**
  - Requires thoughtful scoring weights and shuffle diversity so recommendations don't feel repetitive before P5 preference learning matures.
- **Cost:** \$0 (local TypeScript logic).

### Weather Data (P5): **Open-Meteo API (Server-Proxied)**
- **Reason:** Free, no-key-required weather forecasts converted into each profile's preferred units (°C or °F) for weather-based outfit recommendations.
- **Trade-offs & Risks:** Non-commercial usage terms and rate limits—results should be cached server-side per city/hour, with manual weather fallback always available.
- **Cost:** \$0 (non-commercial free tier).

---

## 4. Quality, Testing & Hosting Stack

- **Lint & Typecheck:** ESLint + `tsc --noEmit` (\$0).
- **Unit & Integration Tests:** **Vitest** + Testing Library — verifies rules-based outfit scoring, PIN hashing, unit conversions, and `profile_id` authorization checks (\$0).
- **E2E & Isolation Tests:** **Playwright** — verifies cross-profile RLS isolation, `child` parental controls, responsive layouts, PWA manifest, and `prefers-reduced-motion` compliance (\$0).
- **Hosting:** **Vercel Hobby Tier** (\$0/month for personal/non-commercial use).

---

## Summary of Free-Tier Constraints & Paid Upgrade Triggers (\$0/month Budget Target)

| Service / Capability | Locked \$0 Choice | Key Free-Tier Limits & Upgrade Triggers |
| :--- | :--- | :--- |
| **Supabase (Auth, DB, Storage)** | Free Tier (Cloud) | 500 MB DB, 1 GB Storage, pauses after 7 days idle → Pro (~\$25/mo) if exceeded |
| **Web Hosting (Vercel)** | Hobby Tier | Non-commercial use, 100 GB bandwidth, shorter function timeouts → Pro (~\$20/mo) for commercial/higher limits |
| **Google Gemini (Vision + Image Gen)** | AI Studio Free Tier | RPM/RPD rate limits; usage must be opt-in & quota-capped per profile → Pay-as-you-go if exceeded |
| **Background Removal** | Client-side WASM (optional) | \$0 forever; runs on user device |
| **3D Avatar Engine** | Parametric Three.js / R3F | \$0 forever; no external 3D scan API fees |
| **Weather Data** | Open-Meteo | Free for non-commercial use with server-side caching |
