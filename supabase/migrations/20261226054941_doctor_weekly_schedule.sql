-- MediToken doctor weekly schedule and timed appointments
-- Existing appointments are preserved; appointment_time remains nullable for legacy rows.

alter table public.doctors
  add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;

create table if not exists public.doctor_weekly_schedules (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_open boolean not null default false,
  start_time time,
  end_time time,
  slot_duration_minutes integer not null default 15
    check (slot_duration_minutes between 1 and 1440),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint doctor_weekly_schedule_unique_day unique (doctor_id, day_of_week),
  constraint doctor_weekly_schedule_time_valid check (
    (is_open = false) or
    (start_time is not null and end_time is not null and end_time > start_time)
  )
);

create table if not exists public.doctor_closed_dates (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  closed_date date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint doctor_closed_date_unique unique (doctor_id, closed_date)
);

alter table public.appointments
  add column if not exists appointment_time time;

create unique index if not exists appointments_doctor_slot_unique
  on public.appointments (doctor_id, appointment_date, appointment_time)
  where appointment_time is not null and status <> 'cancelled';

create index if not exists doctor_weekly_schedules_facility_day_idx
  on public.doctor_weekly_schedules (facility_id, day_of_week, doctor_id);
create index if not exists doctor_closed_dates_facility_date_idx
  on public.doctor_closed_dates (facility_id, closed_date, doctor_id);


grant select, insert, update, delete on public.doctor_weekly_schedules to authenticated;
grant select, insert, delete on public.doctor_closed_dates to authenticated;
grant all on public.doctor_weekly_schedules, public.doctor_closed_dates to service_role;

drop policy if exists "doctors read own linked profile" on public.doctors;
create policy "doctors read own linked profile"
on public.doctors for select to authenticated
using (auth_user_id = (select auth.uid()));

alter table public.doctor_weekly_schedules enable row level security;
alter table public.doctor_closed_dates enable row level security;

drop policy if exists "doctor schedule select own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule select own or facility"
on public.doctor_weekly_schedules for select to authenticated
using (
  exists (
    select 1 from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (d.auth_user_id = (select auth.uid()) or f.owner_id = (select auth.uid()))
  )
  or public.is_platform_owner()
);

drop policy if exists "doctor schedule insert own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule insert own or facility"
on public.doctor_weekly_schedules for insert to authenticated
with check (
  exists (
    select 1 from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (d.auth_user_id = (select auth.uid()) or f.owner_id = (select auth.uid()))
  )
  or public.is_platform_owner()
);

drop policy if exists "doctor schedule update own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule update own or facility"
on public.doctor_weekly_schedules for update to authenticated
using (
  exists (
    select 1 from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (d.auth_user_id = (select auth.uid()) or f.owner_id = (select auth.uid()))
  )
  or public.is_platform_owner()
)
with check (
  exists (
    select 1 from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (d.auth_user_id = (select auth.uid()) or f.owner_id = (select auth.uid()))
  )
  or public.is_platform_owner()
);

drop policy if exists "doctor schedule delete own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule delete own or facility"
on public.doctor_weekly_schedules for delete to authenticated
using (
  exists (
    select 1 from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (d.auth_user_id = (select auth.uid()) or f.owner_id = (select auth.uid()))
  )
  or public.is_platform_owner()
);

drop policy if exists "doctor closed dates select facility" on public.doctor_closed_dates;
create policy "doctor closed dates select facility"
on public.doctor_closed_dates for select to authenticated
using (
  exists (
    select 1 from public.facilities f
    where f.id = doctor_closed_dates.facility_id
      and f.owner_id = (select auth.uid())
  )
  or public.is_platform_owner()
);

drop policy if exists "doctor closed dates insert facility" on public.doctor_closed_dates;
create policy "doctor closed dates insert facility"
on public.doctor_closed_dates for insert to authenticated
with check (
  exists (
    select 1 from public.facilities f
    where f.id = doctor_closed_dates.facility_id
      and f.owner_id = (select auth.uid())
  )
  or public.is_platform_owner()
);

drop policy if exists "doctor closed dates delete facility" on public.doctor_closed_dates;
create policy "doctor closed dates delete facility"
on public.doctor_closed_dates for delete to authenticated
using (
  exists (
    select 1 from public.facilities f
    where f.id = doctor_closed_dates.facility_id
      and f.owner_id = (select auth.uid())
  )
  or public.is_platform_owner()
);

create or replace function public.create_meditoken_booking(
  p_facility_id uuid,
  p_name text,
  p_phone text,
  p_service text,
  p_doctor_id uuid,
  p_date date,
  p_time time
)
returns jsonb
language plpgsql
set search_path = pg_catalog, public
as $function$
declare
  v_patient_id uuid;
  v_appointment_id uuid;
  v_token_number integer;
  v_schedule public.doctor_weekly_schedules%rowtype;
begin
  if p_name is null or length(trim(p_name)) < 2 or length(trim(p_name)) > 100 then
    raise exception 'সঠিক নাম লিখুন';
  end if;
  if p_phone is null or p_phone !~ '^01[3-9][0-9]{8}$' then
    raise exception 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর লিখুন';
  end if;
  if p_service is null or trim(p_service) = '' then
    raise exception 'সার্ভিস নির্বাচন করুন';
  end if;
  if p_facility_id is null or p_doctor_id is null or p_date is null or p_time is null then
    raise exception 'সব তথ্য পূরণ করুন';
  end if;
  if p_date < current_date then
    raise exception 'অতীতের তারিখে বুকিং করা যাবে না';
  end if;

  if not exists (
    select 1 from public.facilities f
    where f.id = p_facility_id and f.is_approved = true and f.is_published = true
  ) then
    raise exception 'এই Facility এখন Booking-এর জন্য চালু নয়';
  end if;

  if not exists (
    select 1 from public.services s
    where s.facility_id = p_facility_id and s.name = trim(p_service) and s.is_active = true
  ) then
    raise exception 'সার্ভিস পাওয়া যায়নি';
  end if;

  if not exists (
    select 1 from public.doctors d
    where d.id = p_doctor_id and d.facility_id = p_facility_id and d.available = true
  ) then
    raise exception 'ডাক্তার পাওয়া যায়নি';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_facility_id::text || p_doctor_id::text || p_date::text, 0)
  );

  select * into v_schedule
  from public.doctor_weekly_schedules s
  where s.facility_id = p_facility_id
    and s.doctor_id = p_doctor_id
    and s.day_of_week = extract(dow from p_date)::smallint
    and s.is_open = true
  for share;

  if not found then
    raise exception 'এই দিনে ডাক্তারের চেম্বার বন্ধ';
  end if;

  if exists (
    select 1 from public.doctor_closed_dates c
    where c.facility_id = p_facility_id
      and c.doctor_id = p_doctor_id
      and c.closed_date = p_date
  ) then
    raise exception 'এই দিনে Facility থেকে ডাক্তারের চেম্বার বন্ধ রাখা হয়েছে';
  end if;

  if p_time < v_schedule.start_time or p_time >= v_schedule.end_time
     or mod(
       floor(extract(epoch from (p_time - v_schedule.start_time)) / 60)::integer,
       v_schedule.slot_duration_minutes
     ) <> 0 then
    raise exception 'এই সময়টি ডাক্তারের বুকিং শিডিউলে নেই';
  end if;

  insert into public.patients (facility_id, patient_name, phone)
  values (p_facility_id, trim(p_name), trim(p_phone))
  returning id into v_patient_id;

  insert into public.appointments (
    facility_id, patient_id, doctor_id, service_name,
    appointment_date, appointment_time, status
  )
  values (
    p_facility_id, v_patient_id, p_doctor_id, trim(p_service),
    p_date, p_time, 'confirmed'
  )
  returning id into v_appointment_id;

  select coalesce(max(t.token_number), 0) + 1
  into v_token_number
  from public.tokens t
  where t.facility_id = p_facility_id
    and t.doctor_id = p_doctor_id
    and t.token_date = p_date;

  insert into public.tokens (facility_id, appointment_id, doctor_id, token_date, token_number)
  values (p_facility_id, v_appointment_id, p_doctor_id, p_date, v_token_number);

  return jsonb_build_object(
    'success', true,
    'appointment_id', v_appointment_id,
    'doctor_id', p_doctor_id,
    'token', v_token_number,
    'appointment_time', p_time
  );
exception
  when unique_violation then
    raise exception 'এই সময়টি ইতোমধ্যে বুক হয়ে গেছে। অন্য সময় নির্বাচন করুন';
end;
$function$;

revoke all on function public.create_meditoken_booking(uuid,text,text,text,uuid,date,time) from public, anon, authenticated;
grant execute on function public.create_meditoken_booking(uuid,text,text,text,uuid,date,time) to service_role;
