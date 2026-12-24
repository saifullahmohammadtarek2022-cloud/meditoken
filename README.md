# MediToken starter
Bilingual (Bangla/English) responsive PWA starter for clinic, dental and pathology bookings.

## Run locally
1. Install Node.js 20+.
2. `npm install`
3. Copy `.env.example` to `.env` and add your Supabase project URL and anon key.
4. `npm run dev`

## Supabase
1. Create a Supabase project.
2. Run `supabase/schema.sql` in SQL Editor.
3. Add environment variables from `.env.example`.
4. The demo form inserts only when Supabase env values exist. For production, replace direct public inserts with a Supabase Edge Function that validates input, applies rate limits/CAPTCHA, assigns facility_id and generates collision-safe daily tokens.

## Deploy
Push to GitHub, then create a Cloudflare Pages project connected to the repository. Build command: `npm run build`; output directory: `dist`. Add the two VITE_SUPABASE_* environment variables in Cloudflare Pages settings.

## Important production work still required
- Authentication and tenant onboarding; never trust a client-provided facility_id.
- Server-side token generation with a database transaction and unique constraint per facility/date.
- Private Storage bucket and authorized signed URLs for reports.
- Audit logs, consent, retention/deletion policy, backups and access controls.
- WhatsApp Business Platform integration for automatic messages. The current WhatsApp link is user-initiated and not an automated API integration.
- Validate local health-data/privacy rules before handling real patient data.
- Do not use real patient data in this starter/demo.
