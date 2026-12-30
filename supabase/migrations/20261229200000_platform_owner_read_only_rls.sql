-- MediToken: enforce Platform Owner read-only access at the database layer.
-- This migration is intentionally committed to the Preview branch only.
-- It does not run against Supabase and does not modify existing data.
-- Facility owners retain management of their own approved facility.
-- Approved doctors retain access to their own schedule; Platform Owner is read-only.

begin;

-- Platform Owner may inspect facilities, but cannot insert/update/delete them.
drop policy if exists "facility platform owner access" on public.facilities;
create policy "platform owner read facilities"
on public.facilities for select to authenticated
using (public.is_platform_owner());

-- Explicitly prevent a Platform Owner who also owns a facility from using
-- the facility-owner policies to regain write access.
drop policy if exists "facility owner insert pending" on public.facilities;
create policy "facility owner insert pending"
on public.facilities for insert to authenticated
with check (
  not public.is_platform_owner()
  and owner_id = auth.uid()
  and is_approved = false
  and is_published = false
);

drop policy if exists "facility owner update own" on public.facilities;
create policy "facility owner update own"
on public.facilities for update to authenticated
using (not public.is_platform_owner() and owner_id = auth.uid())
with check (not public.is_platform_owner() and owner_id = auth.uid());

-- Platform Owner may inspect doctor records/statuses, but cannot manage them.
drop policy if exists "platform owner doctors" on public.doctors;
create policy "platform owner read doctors"
on public.doctors for select to authenticated
using (public.is_platform_owner());

drop policy if exists "facility owner doctors" on public.doctors;
create policy "facility owner doctors"
on public.doctors for all to authenticated
using (
  not public.is_platform_owner()
  and exists (
    select 1 from public.facilities f
    where f.id = doctors.facility_id
      and f.owner_id = auth.uid()
      and f.is_approved = true
  )
)
with check (
  not public.is_platform_owner()
  and exists (
    select 1 from public.facilities f
    where f.id = doctors.facility_id
      and f.owner_id = auth.uid()
      and f.is_approved = true
  )
);

-- Platform Owner must not access or mutate patient/appointment/token/service/report
-- records through broad RLS policies. Facility owners retain their own policies;
-- linked approved doctors retain their narrowly-scoped SELECT policies.
drop policy if exists "platform owner appointments" on public.appointments;
drop policy if exists "platform owner patients" on public.patients;
drop policy if exists "platform owner tokens" on public.tokens;
drop policy if exists "platform owner services" on public.services;
drop policy if exists "platform owner reports" on public.pathology_reports;

-- Platform Owner must not inherit patient/appointment/token visibility through a linked-doctor role.
drop policy if exists "linked doctor read own appointments" on public.appointments;
create policy "linked doctor read own appointments"
on public.appointments for select to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.doctors d
    where d.id = appointments.doctor_id
      and d.auth_user_id = (select auth.uid())
      and d.doctor_access_status = 'approved')
);

drop policy if exists "linked doctor read patients in own appointments" on public.patients;
create policy "linked doctor read patients in own appointments"
on public.patients for select to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.appointments a
    join public.doctors d on d.id = a.doctor_id
    where a.patient_id = patients.id
      and d.auth_user_id = (select auth.uid())
      and d.doctor_access_status = 'approved')
);

drop policy if exists "linked doctor read own tokens" on public.tokens;
create policy "linked doctor read own tokens"
on public.tokens for select to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.doctors d
    where d.id = tokens.doctor_id
      and d.auth_user_id = (select auth.uid())
      and d.doctor_access_status = 'approved')
);

-- Remove any facility-owner write/read route for an account that is also
-- registered as Platform Owner. The normal facility owner remains scoped to
-- their own approved facility.
drop policy if exists "facility owner appointments" on public.appointments;
create policy "facility owner appointments"
on public.appointments for all to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = appointments.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
)
with check (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = appointments.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
);

drop policy if exists "facility owner patients" on public.patients;
create policy "facility owner patients"
on public.patients for all to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = patients.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
)
with check (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = patients.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
);

drop policy if exists "facility owner tokens" on public.tokens;
create policy "facility owner tokens"
on public.tokens for all to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = tokens.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
)
with check (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = tokens.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
);

drop policy if exists "facility owner services" on public.services;
create policy "facility owner services"
on public.services for all to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = services.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
)
with check (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = services.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
);

drop policy if exists "facility owner reports" on public.pathology_reports;
create policy "facility owner reports"
on public.pathology_reports for all to authenticated
using (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = pathology_reports.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
)
with check (
  not public.is_platform_owner()
  and exists (select 1 from public.facilities f
    where f.id = pathology_reports.facility_id and f.owner_id = auth.uid() and f.is_approved = true)
);

-- Weekly schedules: remove Platform Owner's SELECT/INSERT/UPDATE/DELETE bypass.
-- Facility owner and approved linked doctor rules remain in place.
drop policy if exists "doctor schedule select own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule select own or facility"
on public.doctor_weekly_schedules for select to authenticated
using (
  not public.is_platform_owner()
  and exists (
    select 1
    from public.doctors d
    join public.facilities f on f.id = d.facility_id
    where d.id = doctor_weekly_schedules.doctor_id
      and d.facility_id = doctor_weekly_schedules.facility_id
      and (
        (d.auth_user_id = (select auth.uid()) and d.doctor_access_status = 'approved')
        or (f.owner_id = (select auth.uid()) and not public.is_platform_owner())
      )
  )
);

drop policy if exists "doctor schedule insert own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule insert own or facility"
on public.doctor_weekly_schedules for insert to authenticated
with check (
  not public.is_platform_owner()
  and exists (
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
);

drop policy if exists "doctor schedule update own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule update own or facility"
on public.doctor_weekly_schedules for update to authenticated
using (
  not public.is_platform_owner()
  and exists (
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
)
with check (
  not public.is_platform_owner()
  and exists (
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
);

drop policy if exists "doctor schedule delete own or facility" on public.doctor_weekly_schedules;
create policy "doctor schedule delete own or facility"
on public.doctor_weekly_schedules for delete to authenticated
using (
  not public.is_platform_owner()
  and exists (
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
);

-- One-off closed dates are controlled by the facility owner only.
-- Platform Owner can no longer create, delete, or inspect these schedule controls.
drop policy if exists "doctor closed dates select facility" on public.doctor_closed_dates;
create policy "doctor closed dates select facility"
on public.doctor_closed_dates for select to authenticated
using (
  not public.is_platform_owner()
  and exists (
    select 1 from public.facilities f
    where f.id = doctor_closed_dates.facility_id
      and f.owner_id = (select auth.uid())
      and not public.is_platform_owner()
  )
);

drop policy if exists "doctor closed dates insert facility" on public.doctor_closed_dates;
create policy "doctor closed dates insert facility"
on public.doctor_closed_dates for insert to authenticated
with check (
  not public.is_platform_owner()
  and exists (
    select 1 from public.facilities f
    where f.id = doctor_closed_dates.facility_id
      and f.owner_id = (select auth.uid())
  )
);

drop policy if exists "doctor closed dates delete facility" on public.doctor_closed_dates;
create policy "doctor closed dates delete facility"
on public.doctor_closed_dates for delete to authenticated
using (
  not public.is_platform_owner()
  and exists (
    select 1 from public.facilities f
    where f.id = doctor_closed_dates.facility_id
      and f.owner_id = (select auth.uid())
  )
);

commit;

-- Verification queries to run only in a disposable/staging database:
-- 1) Confirm Platform Owner policies on facilities/doctors are SELECT only.
-- 2) Confirm no platform-owner policy remains on appointments/patients/tokens/services/pathology_reports.
-- 3) Confirm schedule/closed-date policies explicitly deny Platform Owner while retaining scoped access.
-- 4) Test a Platform Owner session: SELECT facilities/doctors succeeds; all writes fail.
-- 5) Test Facility Owner A cannot read/write Facility B's doctors or schedules.
-- 6) Test an approved doctor can manage only their own weekly schedule.
--
-- Separate dashboard setting (not SQL): enable Supabase Auth leaked-password protection.
