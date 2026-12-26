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
  if p_date < (now() at time zone 'Asia/Dhaka')::date then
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