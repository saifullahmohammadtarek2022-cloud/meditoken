-- Follow-up hardening for the live multi-tenant foundation.
-- Keeps pathology reports inside the same facility boundary and prevents
-- direct RPC execution of the trigger-only helper.
begin;

revoke all on function public.protect_facility_control_fields() from public, anon, authenticated;

drop policy if exists "facility report access" on public.pathology_reports;
drop policy if exists "facility owner reports" on public.pathology_reports;
drop policy if exists "platform owner reports" on public.pathology_reports;

create policy "platform owner reports" on public.pathology_reports
for all to authenticated
using (public.is_platform_owner())
with check (public.is_platform_owner());

create policy "facility owner reports" on public.pathology_reports
for all to authenticated
using (
  exists (
    select 1 from public.facilities f
    where f.id = pathology_reports.facility_id
      and f.owner_id = auth.uid()
      and f.is_approved = true
  )
)
with check (
  exists (
    select 1 from public.facilities f
    where f.id = pathology_reports.facility_id
      and f.owner_id = auth.uid()
      and f.is_approved = true
  )
);

commit;
