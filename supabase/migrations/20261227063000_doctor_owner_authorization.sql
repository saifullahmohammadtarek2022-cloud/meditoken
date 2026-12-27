-- Require explicit Facility Owner/Admin authorization for every linked doctor account.
alter table public.doctors
  add column if not exists doctor_access_status text not null default 'pending',
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references auth.users(id);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'doctors_access_status_check'
      and conrelid = 'public.doctors'::regclass
  ) then
    alter table public.doctors
      add constraint doctors_access_status_check
      check (doctor_access_status in ('pending', 'approved', 'suspended'));
  end if;
end $$;

create index if not exists doctors_auth_user_access_idx
  on public.doctors (auth_user_id, doctor_access_status)
  where auth_user_id is not null;

-- A linked doctor may read their own profile while pending so the UI can show status.
-- Patient, appointment, token and schedule data are available only after approval.
drop policy if exists "linked doctor read own appointments" on public.appointments;
create policy "linked doctor read own appointments"
on public.appointments for select to authenticated
using (
  exists (
    select 1 from public.doctors d
    where d.id = appointments.doctor_id
      and d.auth_user_id = (select auth.uid())
      and d.doctor_access_status = 'approved'
  )
);

drop policy if exists "linked doctor read own tokens" on public.tokens;
create policy "linked doctor read own tokens"
on public.tokens for select to authenticated
using (
  exists (
    select 1 from public.doctors d
    where d.id = tokens.doctor_id
      and d.auth_user_id = (select auth.uid())
      and d.doctor_access_status = 'approved'
  )
);

drop policy if exists "linked doctor read patients in own appointments" on public.patients;
create policy "linked doctor read patients in own appointments"
on public.patients for select to authenticated
using (
  exists (
    select 1
    from public.appointments a
    join public.doctors d on d.id = a.doctor_id
    where a.patient_id = patients.id
      and d.auth_user_id = (select auth.uid())
      and d.doctor_access_status = 'approved'
  )
);

drop policy if exists "doctor schedule select own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule select own or facility"
on public.doctor_weekly_schedules for select to authenticated
using (
  exists (
    select 1
    from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (
        (d.auth_user_id = (select auth.uid()) and d.doctor_access_status = 'approved')
        or f.owner_id = (select auth.uid())
      )
  )
  or is_platform_owner()
);

drop policy if exists "doctor schedule insert own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule insert own or facility"
on public.doctor_weekly_schedules for insert to authenticated
with check (
  exists (
    select 1
    from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (
        (d.auth_user_id = (select auth.uid()) and d.doctor_access_status = 'approved')
        or f.owner_id = (select auth.uid())
      )
  )
  or is_platform_owner()
);

drop policy if exists "doctor schedule update own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule update own or facility"
on public.doctor_weekly_schedules for update to authenticated
using (
  exists (
    select 1
    from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (
        (d.auth_user_id = (select auth.uid()) and d.doctor_access_status = 'approved')
        or f.owner_id = (select auth.uid())
      )
  )
  or is_platform_owner()
)
with check (
  exists (
    select 1
    from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (
        (d.auth_user_id = (select auth.uid()) and d.doctor_access_status = 'approved')
        or f.owner_id = (select auth.uid())
      )
  )
  or is_platform_owner()
);

drop policy if exists "doctor schedule delete own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule delete own or facility"
on public.doctor_weekly_schedules for delete to authenticated
using (
  exists (
    select 1
    from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (
        (d.auth_user_id = (select auth.uid()) and d.doctor_access_status = 'approved')
        or f.owner_id = (select auth.uid())
      )
  )
  or is_platform_owner()
);
