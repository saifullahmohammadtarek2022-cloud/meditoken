DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='doctors_facility_id_id_key' AND conrelid='public.doctors'::regclass) THEN ALTER TABLE public.doctors ADD CONSTRAINT doctors_facility_id_id_key UNIQUE(facility_id,id); END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='services_facility_id_id_key' AND conrelid='public.services'::regclass) THEN ALTER TABLE public.services ADD CONSTRAINT services_facility_id_id_key UNIQUE(facility_id,id); END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.doctor_services (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 facility_id uuid NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
 doctor_id uuid NOT NULL,
 service_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT doctor_services_facility_doctor_fk FOREIGN KEY(facility_id,doctor_id) REFERENCES public.doctors(facility_id,id) ON DELETE CASCADE,
 CONSTRAINT doctor_services_facility_service_fk FOREIGN KEY(facility_id,service_id) REFERENCES public.services(facility_id,id) ON DELETE CASCADE,
 CONSTRAINT doctor_services_unique_assignment UNIQUE(facility_id,doctor_id,service_id)
);
CREATE INDEX IF NOT EXISTS doctor_services_facility_service_idx ON public.doctor_services(facility_id,service_id);
CREATE INDEX IF NOT EXISTS doctor_services_facility_doctor_idx ON public.doctor_services(facility_id,doctor_id);
ALTER TABLE public.doctor_services ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.doctor_services TO anon,authenticated;
GRANT INSERT,UPDATE,DELETE ON public.doctor_services TO authenticated;
DROP POLICY IF EXISTS "Public can view approved doctor service mappings" ON public.doctor_services;
CREATE POLICY "Public can view approved doctor service mappings" ON public.doctor_services FOR SELECT TO anon,authenticated USING (
 EXISTS(SELECT 1 FROM public.facilities f JOIN public.doctors d ON d.id=doctor_services.doctor_id AND d.facility_id=doctor_services.facility_id JOIN public.services s ON s.id=doctor_services.service_id AND s.facility_id=doctor_services.facility_id WHERE f.id=doctor_services.facility_id AND f.is_approved AND f.is_published AND d.available AND s.is_active)
);
DROP POLICY IF EXISTS "facility owner doctor services" ON public.doctor_services;
CREATE POLICY "facility owner doctor services" ON public.doctor_services FOR ALL TO authenticated USING (
 EXISTS(SELECT 1 FROM public.facilities f WHERE f.id=doctor_services.facility_id AND f.owner_id=auth.uid() AND f.is_approved)
) WITH CHECK (
 EXISTS(SELECT 1 FROM public.facilities f WHERE f.id=doctor_services.facility_id AND f.owner_id=auth.uid() AND f.is_approved)
);
DROP POLICY IF EXISTS "platform owner doctor services" ON public.doctor_services;
CREATE POLICY "platform owner doctor services" ON public.doctor_services FOR ALL TO authenticated USING(public.is_platform_owner()) WITH CHECK(public.is_platform_owner());

CREATE OR REPLACE FUNCTION public.create_meditoken_booking(p_facility_id uuid,p_name text,p_phone text,p_service text,p_doctor_id uuid,p_date date)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'pg_catalog','public' AS $function$
DECLARE v_patient_id uuid; v_appointment_id uuid; v_token_number integer; v_service_id uuid;
BEGIN
 IF p_name IS NULL OR length(trim(p_name)) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'সঠিক নাম লিখুন'; END IF;
 IF p_phone IS NULL OR length(regexp_replace(p_phone,'[^0-9]','','g')) NOT BETWEEN 7 AND 15 THEN RAISE EXCEPTION 'সঠিক মোবাইল নম্বর লিখুন'; END IF;
 IF p_service IS NULL OR trim(p_service)='' THEN RAISE EXCEPTION 'সার্ভিস নির্বাচন করুন'; END IF;
 IF p_facility_id IS NULL OR p_doctor_id IS NULL OR p_date IS NULL THEN RAISE EXCEPTION 'সব তথ্য পূরণ করুন'; END IF;
 IF p_date<current_date THEN RAISE EXCEPTION 'অতীতের তারিখে বুকিং করা যাবে না'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.facilities f WHERE f.id=p_facility_id AND f.is_approved AND f.is_published) THEN RAISE EXCEPTION 'এই Facility এখন Booking-এর জন্য চালু নয়'; END IF;
 SELECT s.id INTO v_service_id FROM public.services s WHERE s.facility_id=p_facility_id AND s.name=trim(p_service) AND s.is_active LIMIT 1;
 IF v_service_id IS NULL THEN RAISE EXCEPTION 'সার্ভিস পাওয়া যায়নি'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.doctor_services ds JOIN public.doctors d ON d.id=ds.doctor_id AND d.facility_id=ds.facility_id JOIN public.services s ON s.id=ds.service_id AND s.facility_id=ds.facility_id WHERE ds.facility_id=p_facility_id AND ds.doctor_id=p_doctor_id AND ds.service_id=v_service_id AND d.available AND s.is_active) THEN RAISE EXCEPTION 'এই ডাক্তার নির্বাচিত সেবা প্রদান করেন না'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_facility_id::text||p_doctor_id::text||p_date::text,0));
 INSERT INTO public.patients(facility_id,patient_name,phone) VALUES(p_facility_id,trim(p_name),trim(p_phone)) RETURNING id INTO v_patient_id;
 INSERT INTO public.appointments(facility_id,patient_id,doctor_id,service_name,appointment_date,status) VALUES(p_facility_id,v_patient_id,p_doctor_id,trim(p_service),p_date,'confirmed') RETURNING id INTO v_appointment_id;
 SELECT coalesce(max(t.token_number),0)+1 INTO v_token_number FROM public.tokens t WHERE t.facility_id=p_facility_id AND t.doctor_id=p_doctor_id AND t.token_date=p_date;
 INSERT INTO public.tokens(facility_id,appointment_id,doctor_id,token_date,token_number) VALUES(p_facility_id,v_appointment_id,p_doctor_id,p_date,v_token_number);
 RETURN jsonb_build_object('success',true,'appointment_id',v_appointment_id,'doctor_id',p_doctor_id,'token',v_token_number);
END;
$function$;
