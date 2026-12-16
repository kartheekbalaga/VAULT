# AVATAR_FEASIBILITY.md — Technical Feasibility & Trade-Off Evaluation (Phase 4A)

**Aligned with:** `VAULT_SPEC.md` Sections 6 & 7, `TECH_STACK.md`, and `OPEN_QUESTIONS.md` (\$0/month free-tier budget, Google Gemini API, parametric 3D avatar, and strict privacy/parental controls).

---

## 1. Personalized 2D Animated Avatar

### Realistic Implementation Options
1. **In-house Layered SVG Vector Rig + Motion (`motion/react`)**
   - Curated vector layers (head, skin tone, hairstyles, facial expressions, poses, and clothing/accessory overlays) driven by the profile's `AvatarConfig` and tinted/styled from `wardrobe_items`.
2. **Rive / Lottie Pre-authored Character Rigs**
   - State-machine character rigs exported from Rive or After Effects. Harder to dynamically tint/swap arbitrary clothing categories without exporting dozens of asset combinations.
3. **Bitmoji / Ready Player Me 2D Avatar SDK**
   - External third-party avatar APIs; introduces vendor lock-in, TOS/licensing limits, and cannot map directly to the user's own `wardrobe_items`.

### Cost, Privacy & Licensing
- **Estimated Cost:** **\$0/month** (in-house React SVG components + existing `motion` dependency).
- **Privacy Risks:** **Zero external data leaves the app.** All appearance choices (`hair_style`, `hair_color`, `skin_tone`, `expression`, `pose`) stay inside VAULT's `profile_id`-scoped PostgreSQL database.
- **Licensing Issues:** **None** when authored in-house (100% MIT/proprietary to the VAULT project). Avoids third-party avatar SDK license restrictions.

### What Is Genuinely Achievable vs. Not Achievable
- **Genuinely Achievable:**
  - Lightweight (<15 KB), crisp vector character at any screen DPI (`375px` to `4K`).
  - Smooth GPU `transform` and `opacity` animations respecting `prefers-reduced-motion`.
  - Instant customization of hairstyle, hair color, skin tone, face/expression, and poses.
  - Dynamic layered overlays for selected shirts, jackets, dresses, trousers, shorts, shoes, watches, sunglasses, belts, hats, and bags.
  - Reusable across profile cards, Outfit Studio previews, and Virtual Try-On.
- **Not Achievable Honestly:**
  - Photorealistic rendering of exact garment prints/textures or real-world fabric drape from arbitrary user photographs.

### Recommendation
- **Recommended Approach:** **In-house Layered SVG Vector Rig + Motion (`motion/react`)**.
- **Why:** \$0 cost forever, zero external privacy exposure, instant load time on mobile, zero licensing friction, and seamless integration across profile cards, Outfit Studio, and Virtual Try-On.

---

## 2. Interactive 3D Avatar

### Realistic Implementation Options
1. **Parametric Procedural / Open-Source Three.js + React Three Fiber (`@react-three/fiber` + `@react-three/drei`)**
   - Lazy-loaded WebGL 3D character built from parametric proportions (height, weight/build sliders, skin tone, hair) with layered 3D garment meshes mapped to wardrobe colorways and silhouettes, plus 360° orbit rotation and Front/Side/Back camera presets.
2. **Ready Player Me / Wolf3D / Commercial Photo-to-3D Body-Scan SDKs**
   - Generates stylized or scanned 3D GLB avatars from selfies. Ready Player Me imposes commercial/API terms and external network dependencies; clinical/photogrammetry body-scan SDKs (e.g., 3DLOOK, Bold Metrics, Meshcapade) cost **\$100–\$1,500+/month** or per-scan fees and transmit sensitive body photos to third-party servers.
3. **Server-Side Single-Image 3D Mesh Reconstruction (e.g., PIFuHD / ICON / TripoSR)**
   - Requires dedicated GPU compute (\$50–\$300+/month or paid inference APIs), produces noisy back-of-body geometry, and cannot cleanly separate removable clothing layers for Virtual Try-On.

### Cost, Privacy & Licensing
- **Estimated Cost:** **\$0/month** for Three.js + React Three Fiber + procedural/in-house or CC0 parametric meshes. (Commercial photo-to-3D SDKs violate the \$0 budget decision.)
- **Privacy Risks:**
  - **Parametric 3D:** Low risk—height/body-shape sliders stay strictly in `profile_id`-scoped `avatar_configs` under RLS.
  - **Photo-based 3D reconstruction:** High risk—uploading full-body photos to third-party 3D scan vendors creates biometric/body-image privacy exposure (especially unacceptable for `child` profiles).
- **Licensing Issues:**
  - `three`, `@react-three/fiber`, and `@react-three/drei` are **MIT-licensed** (free for personal and commercial use).
  - Any bundled base 3D mesh/rig must be either procedurally generated in-house or explicitly **CC0 / MIT** with the license documented in the repository.

### What Is Genuinely Achievable vs. Not Achievable
- **Genuinely Achievable:**
  - Lazy-loaded (`next/dynamic`, `ssr: false`) 360° interactive WebGL scene that never bloats initial bundle size on other routes.
  - Height and body-shape proportion sliders, Front/Side/Back camera views, simple poses, and layered 3D garment/accessory colorway previews.
  - Graceful fallback UI when WebGL is unsupported or disabled.
- **Not Achievable Honestly (under \$0 budget & real physics constraints):**
  - **Accurate 3D body reconstruction from 1–3 user photos** (cannot reliably infer millimeter-accurate torso depth, posture, or hidden angles at \$0 without specialized GPU photogrammetry).
  - **Real-world cloth simulation / exact fit prediction** (a basic 3D mesh cannot tell whether a real cotton shirt pulls at the shoulders or drapes tightly over a real body).

### Recommendation
- **Recommended Approach:** **Lazy-loaded Three.js / React Three Fiber Parametric 3D Avatar** (with an explicit `"Stylized preview, not an exact body or fit."` label) + a clearly marked `"Not available yet"` extension point for future photo-based 3D reconstruction if a privacy-safe, affordable provider is later approved.
- **Why:** Matches `OPEN_QUESTIONS.md` Decisions #5 (\$0/mo) and #9 (Parametric 3D avatar), avoids third-party body-photo lock-in and GPU hosting fees, keeps MIT licensing clean, and stays honest with the user.

---

## 3. AI-Generated Realistic Fashion Images

### Realistic Implementation Options
1. **Google Gemini Image Generation Adapter (`GEMINI_API_KEY` — Gemini / Imagen via Google AI Studio)**
   - Server-side `ImageGenerator` adapter behind an asynchronous job queue (`pending` → `processing` → `done` / `failed`), generating editorial fashion lookbooks from the user's selected outfit description/items, requested pose/background, and opt-in reference photo.
2. **Replicate / Fal.ai Dedicated Virtual Try-On Models (IDM-VTON / Kolors Virtual Try-On / Flux)**
   - Higher garment-transfer realism on real body photos, but strictly pay-per-run (~\$0.02–\$0.10 per generated image) with no permanent \$0 free tier, and requires sending personal photos to additional third-party processors.
3. **OpenAI Image Generation (`gpt-image-1`)**
   - Paid per image (~\$0.04–\$0.19/image), violating the \$0/month target and adding a second AI vendor key.

### Cost, Privacy & Licensing
- **Estimated Cost:** **\$0/month** within Google AI Studio free-tier rate/daily limits (enforced via server-side per-profile daily rate limiting and job queue); pay-as-you-go only if the user later upgrades keys.
- **Privacy Risks:**
  - Sending face or full-body reference photos to any cloud AI provider is a major privacy boundary.
  - **Required Mitigations (per `OPEN_QUESTIONS.md` Decisions #2 & #10):**
    1. Explicit plain-language consent checkbox + recorded consent timestamp (`avatar_reference_photos`) before any reference photo is uploaded or sent to cloud AI.
    2. Private Supabase Storage bucket (`avatar-assets`) with RLS + signed URLs + immediate storage deletion when the user deletes a reference photo or generated image.
    3. **Child profiles (`is_child = true`):** Disabled by default (`allow_ai_image_gen = false`) so no child face/body photos are ever sent to external AI image models unless explicitly gated by an adult admin.
- **Licensing Issues:**
  - Subject to Google Gemini API Terms of Service (personal/non-commercial free tier; generated outputs must never be misrepresented as real photographs—every image must carry a visible **"AI-generated"** label).

### What Is Genuinely Achievable vs. Not Achievable
- **Genuinely Achievable:**
  - Asynchronous job-backed editorial photoshoot / lookbook previews wearing a described outfit in varied poses and studio backgrounds.
  - Clean `"Unavailable"` degradation when `GEMINI_API_KEY` is missing, rate-limited, or fails—never blocking 2D or 3D avatars and never faking images.
- **Not Achievable Honestly:**
  - **Pixel-exact garment fit or guaranteed real-world tailoring accuracy:** Diffusion/image-generation models hallucinate fine stitching, exact logos, collar stiffness, and true garment sizing; generated images are creative lookbook visualizations, not virtual fitting rooms.

### Recommendation
- **Recommended Approach:** **Provider-agnostic `ImageGenerator` interface with one server-side Google Gemini adapter**, backed by an asynchronous database job queue (`image_jobs` + `generated_images`), strict per-profile rate limiting, explicit upload consent, storage deletion, `"AI-generated"` labels, and disabled by default for `child` profiles.
- **Why:** Aligns with `OPEN_QUESTIONS.md` Decisions #2, #4 (`Google Gemini API`), #5 (\$0/month), and #10 (explicit opt-in privacy), while ensuring the entire app continues working cleanly if AI generation is unconfigured or unavailable.

---

## Summary Comparison Matrix

| System | Recommended Choice | Monthly Cost | Key Privacy / Child Control | Honest Limitation |
| :--- | :--- | :--- | :--- | :--- |
| **1. 2D Animated Avatar** | Layered SVG + Motion (`motion/react`) | **\$0** | 100% local/DB; zero external calls | Stylized illustration, not photo-real |
| **2. Interactive 3D Avatar** | Lazy-loaded Three.js / R3F Parametric Rig | **\$0** (MIT) | Height/build sliders stay in RLS DB; no 3rd-party body scan | Stylized preview, not exact body/fit; photo-3D marked *"Not available yet"* |
| **3. AI Fashion Images** | `ImageGenerator` + Gemini Adapter + Job Queue | **\$0** (rate-limited free tier) | Explicit consent + timestamp, delete-from-storage, disabled for `child` | Editorial lookbook inspiration only; cannot guarantee real fabric drape/fit |
