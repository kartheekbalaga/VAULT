# Avatar Feature (Phase 4 — Avatar Studio + Virtual Try-On)

Three decoupled avatar experiences tied to the active `profile_id`:

1. **2D Animated Avatar** (`components/avatar-2d-rig.tsx`): SVG + Motion rig with customizable hair, skin, expression, pose, and layered wardrobe clothing/accessories.
2. **Interactive 3D Parametric Avatar** (`components/avatar-3d-viewer.tsx` + `avatar-3d-scene.tsx`): Lazy-loaded Three.js / React Three Fiber 360° rig driven by height/weight/proportions (`units.ts`) and honest visual-preview labeling.
3. **AI Fashion Lookbooks** (`lib/ai/image-gen.ts` + `lib/ai/gemini-image-gen.ts`): Opt-in server-side generator with parental gating (`is_child`), explicit privacy confirmation, daily free-tier quota (`5/day`), and graceful unconfigured fallback.
