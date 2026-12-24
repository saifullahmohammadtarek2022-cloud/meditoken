-- MediToken starter schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.facilities(
 id uuid primary key default gen_random_uuid(),
 name text not null,
 facility_type text not null check (facility_type in ('clinic','dental','pathology')),
 owner_id uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.appointments(
 id uuid primary key default gen_random_uuid(),
 facility_id uuid references public.facilities(id),
 patient_name text not null,
 phone text not null,
 facility_type text not null check (facility_type in ('clinic','dental','pathology')),
 service_name text not null,
 appointment_date date not null,
 token_number text not null,
 status text not null default 'pending' check (status in ('pending','confirmed','completed','cancelled')),
 created_at timestamptz not null default now()
);
alter table public.facilities enable row level security;
alter table public.appointments enable row level security;
-- Owners can view and manage only their own facility and its appointments.
create policy "owners read own facilities" on public.facilities for select to authenticated using (owner_id=auth.uid());
create policy "owners create facilities" on public.facilities for insert to authenticated with check (owner_id=auth.uid());
create policy "owners manage own appointments" on public.appointments for all to authenticated
using (exists(select 1 from public.facilities f where f.id=facility_id and f.owner_id=auth.uid()))
with check (exists(select 1 from public.facilities f where f.id=facility_id and f.owner_id=auth.uid()));
-- IMPORTANT: Do not expose patient booking inserts publicly with an unrestricted anon policy.
-- Add a server-side Edge Function with CAPTCHA/rate limiting before enabling public production bookings.
-- Store reports in a PRIVATE Storage bucket; issue short-lived signed URLs after authorization.
