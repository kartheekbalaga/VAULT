# Wardrobe Feature (Phase 2 — My Vault)

Implements the family-member-isolated Digital Wardrobe module:
- `constants.ts` / `types.ts`: Exact 5 categories and 30 subcategories from `VAULT_SPEC.md` Section 3.
- `image-pipeline.ts` / `color-extractor.ts`: Client-side file validation, canvas compression (`<=1400px`), thumbnail generation (`<=480px`), and local dominant-color matching.
- `filters.ts`: Combined multi-criteria filtering, sorting, and URL query persistence.
- `server.ts`: Active `profile_id` authorization and private Supabase Storage signed-URL generation.
- `components/`: Editorial `3:4` lookbook cards, multi-photo gallery detail modal, add/edit modal with optional `"AI suggestion"` badges, archive/restore, and delete confirmation.
