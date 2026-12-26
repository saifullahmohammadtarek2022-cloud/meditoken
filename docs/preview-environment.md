# Preview environment configuration

Cloudflare Pages Preview deployments require the same public Supabase client configuration as Production:

- `VITE_SUPABASE_URL`: Supabase project URL.
- `VITE_SUPABASE_ANON_KEY`: Supabase publishable key (safe for browser use when Row Level Security is correctly configured).

Configure these under the Cloudflare Pages project's Preview environment variables. Never put a Supabase service-role key or database password in frontend build variables.
