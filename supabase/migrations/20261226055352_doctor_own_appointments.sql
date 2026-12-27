-- Allow linked doctors to view only their own appointment queue and its patient details.
drop policy if exists "linked doctor read own appointments" on public.appointments;
create policy "linked doctor read own appointments"
on public.appointments for select to authenticated
using (
  exists (
    select 1 from public.doctors d
    where d.id = appointments.doctor_id
      and d.auth_user_id = (select auth.uid())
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
  )
);

grant select on public.appointments, public.tokens, public.patients to authenticated;
