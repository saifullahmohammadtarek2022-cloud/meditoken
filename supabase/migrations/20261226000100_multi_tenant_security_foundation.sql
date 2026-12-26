-- MediToken multi-tenant security foundation
-- Apply manually in Supabase SQL Editor only after reviewing the preflight checks.
-- Preserves existing facility and booking data. Does not alter the legacy starter schema.

begin;

-- 1) A private allowlist for Platform Owners. No client role receives table access.
create table if not exists public.platform_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_owners enable row level security;
revoke all on table public.platform_owners from public, anon, authenticated;
insert into public.platform_owners(user_id)
values ('5f21532c-af1c-4ebd-9527-1944a48fb4e7'::uuid)
on conflict (user_id) do nothing;

-- 2) Secure helper. The allowlist itself is not readable or writable by clients.
create or replace function public.is_platform_owner()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.platform_owners po
    where po.user_id = auth.uid()
  );
$$;
revoke all on function public.is_platform_owner() from public, anon;
grant execute on function public.is_platform_owner() to authenticated;

-- 3) Protect ownership and approval fields against facility-owner self-promotion.
create or replace function public.protect_facility_control_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if public.is_platform_owner() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.owner_id is distinct from auth.uid()
       or new.is_approved is distinct from false
       or new.is_published is distinct from false then
      raise exception 'Facility must be registered as pending by its owner';
    end if;
  else
    if new.owner_id is distinct from old.owner_id
       or new.is_approved is distinct from old.is_approved
       or new.is_published is distinct from old.is_published then
      raise exception 'Only Platform Owner can change facility ownership or approval';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_facility_control_fields on public.facilities;
create trigger protect_facility_control_fields
before insert or update on public.facilities
for each row execute function public.protect_facility_control_fields();

-- 4) Replace the unsafe broad facility policy with explicit access rules.
drop policy if exists "facility owner access" on public.facilities;
drop policy if exists "owners read own facilities" on public.facilities;
drop policy if exists "owners create facilities" on public.facilities;
drop policy if exists "facility platform owner access" on public.facilities;
drop policy if exists "facility owner read own" on public.facilities;
drop policy if exists "facility owner insert pending" on public.facilities;
drop policy if exists "facility owner update own" on public.facilities;

create policy "facility platform owner access"
on public.facilities for all to authenticated
using (public.is_platform_owner())
with check (public.is_platform_owner());

create policy "facility owner read own"
on public.facilities for select to authenticated
using (owner_id = auth.uid());

create policy "facility owner insert pending"
on public.facilities for insert to authenticated
with check (
  owner_id = auth.uid()
  and is_approved = false
  and is_published = false
);

create policy "facility owner update own"
on public.facilities for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

-- 5) Tenant tables: a facility owner can manage only their own APPROVED facility.
-- Platform Owner can oversee all tenant records.
drop policy if exists "facility appointment access" on public.appointments;
drop policy if exists "facility doctor access" on public.doctors;
drop policy if exists "facility patient access" on public.patients;
drop policy if exists "facility token access" on public.tokens;
drop policy if exists "Facility owners can manage services" on public.services;

drop policy if exists "platform owner appointments" on public.appointments;
drop policy if exists "facility owner appointments" on public.appointments;
create policy "platform owner appointments" on public.appointments
for all to authenticated using (public.is_platform_owner())
with check (public.is_platform_owner());
create policy "facility owner appointments" on public.appointments
for all to authenticated
using (exists (select 1 from public.facilities f where f.id = appointments.facility_id and f.owner_id = auth.uid() and f.is_approved = true))
with check (exists (select 1 from public.facilities f where f.id = appointments.facility_id and f.owner_id = auth.uid() and f.is_approved = true));

drop policy if exists "platform owner doctors" on public.doctors;
drop policy if exists "facility owner doctors" on public.doctors;
create policy "platform owner doctors" on public.doctors
for all to authenticated using (public.is_platform_owner())
with check (public.is_platform_owner());
create policy "facility owner doctors" on public.doctors
for all to authenticated
using (exists (select 1 from public.facilities f where f.id = doctors.facility_id and f.owner_id = auth.uid() and f.is_approved = true))
with check (exists (select 1 from public.facilities f where f.id = doctors.facility_id and f.owner_id = auth.uid() and f.is_approved = true));

drop policy if exists "platform owner patients" on public.patients;
drop policy if exists "facility owner patients" on public.patients;
create policy "platform owner patients" on public.patients
for all to authenticated using (public.is_platform_owner())
with check (public.is_platform_owner());
create policy "facility owner patients" on public.patients
for all to authenticated
using (exists (select 1 from public.facilities f where f.id = patients.facility_id and f.owner_id = auth.uid() and f.is_approved = true))
with check (exists (select 1 from public.facilities f where f.id = patients.facility_id and f.owner_id = auth.uid() and f.is_approved = true));

drop policy if exists "platform owner tokens" on public.tokens;
drop policy if exists "facility owner tokens" on public.tokens;
create policy "platform owner tokens" on public.tokens
for all to authenticated using (public.is_platform_owner())
with check (public.is_platform_owner());
create policy "facility owner tokens" on public.tokens
for all to authenticated
using (exists (select 1 from public.facilities f where f.id = tokens.facility_id and f.owner_id = auth.uid() and f.is_approved = true))
with check (exists (select 1 from public.facilities f where f.id = tokens.facility_id and f.owner_id = auth.uid() and f.is_approved = true));

drop policy if exists "platform owner services" on public.services;
drop policy if exists "facility owner services" on public.services;
create policy "platform owner services" on public.services
for all to authenticated using (public.is_platform_owner())
with check (public.is_platform_owner());
create policy "facility owner services" on public.services
for all to authenticated
using (exists (select 1 from public.facilities f where f.id = services.facility_id and f.owner_id = auth.uid() and f.is_approved = true))
with check (exists (select 1 from public.facilities f where f.id = services.facility_id and f.owner_id = auth.uid() and f.is_approved = true));

-- Keep the existing public SELECT policy on services:
-- "Public can view approved facility services".
-- It calls can_view_facility_services(), which checks approved + published.

-- 6) Make the existing public catalog helper use a hardened search_path.
create or replace function public.can_view_facility_services(fid uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.facilities f
    where f.id = fid
      and f.is_approved = true
      and f.is_published = true
  );
$$;
revoke all on function public.can_view_facility_services(uuid) from public;
grant execute on function public.can_view_facility_services(uuid) to anon, authenticated;

-- 7) Harden the booking RPC. Only the trusted Edge Function service role may call it.
-- The Edge Function must use SUPABASE_SERVICE_ROLE_KEY server-side; never expose that key in React.
create or replace function public.create_meditoken_booking(
  p_facility_id uuid,
  p_name text,
  p_phone text,
  p_service text,
  p_doctor_id uuid,
  p_date date
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_patient_id uuid;
  v_appointment_id uuid;
  v_token_number integer;
begin
  if p_name is null or length(trim(p_name)) < 2 or length(trim(p_name)) > 100 then
    raise exception 'সঠিক নাম লিখুন';
  end if;
  if p_phone is null or length(regexp_replace(p_phone, '[^0-9]', '', 'g')) not between 7 and 15 then
    raise exception 'সঠিক মোবাইল নম্বর লিখুন';
  end if;
  if p_service is null or trim(p_service) = '' then
    raise exception 'সার্ভিস নির্বাচন করুন';
  end if;
  if p_facility_id is null or p_doctor_id is null or p_date is null then
    raise exception 'সব তথ্য পূরণ করুন';
  end if;
  if p_date < current_date then
    raise exception 'অতীতের তারিখে বুকিং করা যাবে না';
  end if;

  if not exists (
    select 1 from public.facilities f
    where f.id = p_facility_id
      and f.is_approved = true
      and f.is_published = true
  ) then
    raise exception 'এই Facility এখন Booking-এর জন্য চালু নয়';
  end if;

  if not exists (
    select 1 from public.services s
    where s.facility_id = p_facility_id
      and s.name = trim(p_service)
      and s.is_active = true
  ) then
    raise exception 'সার্ভিস পাওয়া যায়নি';
  end if;

  if not exists (
    select 1 from public.doctors d
    where d.id = p_doctor_id
      and d.facility_id = p_facility_id
      and d.available = true
  ) then
    raise exception 'ডাক্তার পাওয়া যায়নি';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_facility_id::text || p_doctor_id::text || p_date::text, 0)
  );

  insert into public.patients (facility_id, patient_name, phone)
  values (p_facility_id, trim(p_name), trim(p_phone))
  returning id into v_patient_id;

  insert into public.appointments (
    facility_id, patient_id, doctor_id, service_name, appointment_date, status
  )
  values (
    p_facility_id, v_patient_id, p_doctor_id, trim(p_service), p_date, 'confirmed'
  )
  returning id into v_appointment_id;

  select coalesce(max(t.token_number), 0) + 1
  into v_token_number
  from public.tokens t
  where t.facility_id = p_facility_id
    and t.doctor_id = p_doctor_id
    and t.token_date = p_date;

  insert into public.tokens (
    facility_id, appointment_id, doctor_id, token_date, token_number
  )
  values (
    p_facility_id, v_appointment_id, p_doctor_id, p_date, v_token_number
  );

  return jsonb_build_object(
    'success', true,
    'appointment_id', v_appointment_id,
    'doctor_id', p_doctor_id,
    'token', v_token_number
  );
end;
$$;

revoke all on function public.create_meditoken_booking(uuid,text,text,text,uuid,date) from public, anon, authenticated;
grant execute on function public.create_meditoken_booking(uuid,text,text,text,uuid,date) to service_role;

commit;

-- Post-migration checks:
-- 1) public.is_platform_owner() should return true for the signed-in Platform Owner.
-- 2) MediToken Demo should remain is_approved=true and is_published=true.
-- 3) anon/authenticated must not have EXECUTE on create_meditoken_booking.
-- 4) service_role must have EXECUTE on create_meditoken_booking.
