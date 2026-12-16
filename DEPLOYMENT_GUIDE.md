# VAULT — Beginner-Friendly Deployment Guide (Windows)

This guide walks you step by step from a fresh clone on Windows to a live, free-tier production deployment using **Vercel** (app hosting) and **Supabase** (authentication, PostgreSQL database, and private file storage).

> [!IMPORTANT]
> Never commit `.env.local` or paste `SUPABASE_SERVICE_ROLE_KEY`, `VAULT_SESSION_SECRET`, or `GEMINI_API_KEY` into frontend code or GitHub.

---

## 1. Prerequisites on Windows

Install:
- [Node.js 20 LTS or newer](https://nodejs.org/)
- [Git for Windows](https://git-scm.com/download/win)
- A free [Supabase](https://supabase.com/) account
- A free [Vercel](https://vercel.com/) account (sign in with GitHub)

Clone and verify locally first in **PowerShell**:

```powershell
git clone <your-repo-url> X-VAULT
cd X-VAULT
npm install
```

---

## 2. Create & Configure Your Production Supabase Project

1. Go to [app.supabase.com](https://app.supabase.com/) → **New project** (choose a region close to you).
2. Wait ~2 minutes for provisioning.
3. Open **Project Settings → API** and note:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - *(Optional, server-only)* **service_role secret** → `SUPABASE_SERVICE_ROLE_KEY` (only needed if you want self-service account deletion to also remove the Auth login record via Supabase Admin API).

### Run Database Migrations in Order
Open **SQL Editor → New query** in Supabase Dashboard and run each file from `supabase/migrations/` **in exact numeric order**:

1. `supabase/migrations/0001_foundation_accounts_profiles.sql`
2. `supabase/migrations/0002_wardrobe_items_and_storage.sql`
3. `supabase/migrations/0003_outfits_and_history.sql`
4. `supabase/migrations/0004_remix_favorites_collections.sql`
5. `supabase/migrations/0005_avatar_studio_and_lookbooks.sql`
6. `supabase/migrations/0006_style_intelligence_price_calendar.sql`

### Verify Private Storage Buckets & Policies
Open **Storage** in Supabase Dashboard and confirm **two private buckets** exist (created automatically by migrations `0002` and `0005`):
- `wardrobe-photos` (`Public: Off`)
- `avatar-assets` (`Public: Off`)

Never switch these buckets to public—VAULT serves photos using short-lived signed URLs after verifying Row Level Security via `public.owns_storage_profile_path(name)`.

---

## 3. Generate a Production Session Secret

In Windows PowerShell, generate a random 64-character base64 secret for signing the active-profile cookie (`VAULT_SESSION_SECRET`):

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

Copy the printed value—you will add it to Vercel Environment Variables next.

---

## 4. Deploy to Vercel (Free Hobby Tier)

1. Push your `X-VAULT` repository to a **private** GitHub repository (confirm `git status` shows no `.env.local`).
2. Log in to [vercel.com](https://vercel.com/) → **Add New → Project** → import your repository.
3. Keep Framework Preset as **Next.js**.
4. Expand **Environment Variables** and add:

| Variable | Value | Scope |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase Project URL | Production & Preview |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Your Supabase `anon` key | Production & Preview |
| `VAULT_SESSION_SECRET` | Random secret generated in Step 3 | Production & Preview |
| `SUPABASE_SERVICE_ROLE_KEY` | *(Optional)* Supabase `service_role` key | Production (server-only) |
| `GEMINI_API_KEY` | *(Optional)* Google AI Studio key for opt-in auto-tag & lookbooks | Production (server-only) |
| `AI_ITEM_RECOGNIZER` | *(Optional)* Set `disabled` to force AI recognition off | Production |
| `AI_IMAGE_GEN` | *(Optional)* Set `disabled` to force AI lookbooks off | Production |

5. Click **Deploy**. Note your live deployment URL, e.g. `https://vault-family.vercel.app`.

---

## 5. Configure Supabase Auth Redirect URLs

Go back to Supabase Dashboard → **Authentication → URL Configuration**:
- **Site URL:** `https://your-vercel-domain.vercel.app`
- **Redirect URLs:** Add both:
  - `https://your-vercel-domain.vercel.app/**`
  - `http://localhost:3000/**` (for local development)

Save changes so email confirmation links and session callbacks redirect back to your deployed app rather than localhost.

---

## 6. Backups & Monitoring

- **User Backups:** Any user can download a complete JSON archive of their active profile or full household account (including Storage file path inventories) at `/privacy`.
- **Database Backups:** On Supabase Free Tier, export database backups periodically from **Database → Backups** or using `pg_dump` before schema edits.
- **Health Check & Logs:**
  - Probe `https://your-vercel-domain.vercel.app/api/health` (returns `{"ok":true,"service":"vault","supabaseConfigured":true}`).
  - View server logs under **Vercel → Deployments → Logs**; VAULT automatically redacts tokens and API keys from `[VAULT]` structured log lines.

---

## 7. Pre-Launch Checklist

- [ ] All 6 SQL migrations (`0001`–`0006`) executed cleanly in production Supabase.
- [ ] `wardrobe-photos` and `avatar-assets` Storage buckets confirmed **private** (`Public: Off`).
- [ ] Supabase **Site URL** and **Redirect URLs** updated to your `https://...vercel.app` domain.
- [ ] `.env.local` is NOT in git (`git ls-files .env.local` returns empty).
- [ ] Sign up / login, create 2 profiles, add an item with a photo, generate an outfit, check `/analytics`, `/style`, `/calendar`, `/avatar`, `/try-on`, and `/privacy`.
- [ ] Security headers confirmed via browser DevTools Network tab (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
- [ ] Optional: Run Chrome DevTools **Lighthouse** audit (Desktop & Mobile) against the deployed HTTPS URL.
