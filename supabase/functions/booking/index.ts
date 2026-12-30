import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Booking service configuration missing" }, 500);
  }
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    if (req.method === "GET") {
      const facilityId = new URL(req.url).searchParams.get("facility_id");
      if (!facilityId) {
        const { data: facilities, error } = await supabase
          .from("facilities")
          .select("id,name,facility_type,logo_path")
          .eq("is_approved", true)
          .eq("is_published", true)
          .order("name");
        if (error) throw error;
        const publicFacilities = await Promise.all((facilities ?? []).map(async (facility) => {
          let logo_url: string | null = null;
          if (facility.logo_path) {
            const { data: signedLogo } = await supabase.storage
              .from("facility-logos")
              .createSignedUrl(facility.logo_path, 60 * 60);
            logo_url = signedLogo?.signedUrl ?? null;
          }
          return {
            id: facility.id,
            name: facility.name,
            facility_type: facility.facility_type,
            logo_url,
          };
        }));
        return json({ facilities: publicFacilities });
      }
      if (!isUuid(facilityId)) return json({ error: "সঠিক Facility নির্বাচন করুন" }, 400);
      const { data: facility, error: facilityError } = await supabase
        .from("facilities")
        .select("id")
        .eq("id", facilityId)
        .eq("is_approved", true)
        .eq("is_published", true)
        .maybeSingle();
      if (facilityError) throw facilityError;
      if (!facility) return json({ error: "এই Facility এখন Booking-এর জন্য চালু নয়" }, 404);
      const selectedDate = new URL(req.url).searchParams.get("date");
      const [{ data: doctors, error: doctorsError }, { data: services, error: servicesError },
        { data: schedules, error: schedulesError }, { data: closedDates, error: closedDatesError }] =
        await Promise.all([
          supabase.from("doctors").select("id,doctor_name,specialty,available")
            .eq("facility_id", facilityId).eq("available", true).order("doctor_name"),
          supabase.from("services").select("id,name,category,description,price,is_active")
            .eq("facility_id", facilityId).eq("is_active", true).order("name"),
          supabase.from("doctor_weekly_schedules")
            .select("doctor_id,day_of_week,is_open,start_time,end_time,slot_duration_minutes")
            .eq("facility_id", facilityId),
          supabase.from("doctor_closed_dates")
            .select("doctor_id,closed_date")
            .eq("facility_id", facilityId)
            .gte("closed_date", new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date())),
        ]);
      if (doctorsError) throw doctorsError;
      if (servicesError) throw servicesError;
      if (schedulesError) throw schedulesError;
      if (closedDatesError) throw closedDatesError;
      let bookedSlots: Array<{ doctor_id: string; appointment_time: string }> = [];
      if (selectedDate && /^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
        const { data: booked, error: bookedError } = await supabase
          .from("appointments")
          .select("doctor_id,appointment_time")
          .eq("facility_id", facilityId)
          .eq("appointment_date", selectedDate)
          .neq("status", "cancelled")
          .not("appointment_time", "is", null);
        if (bookedError) throw bookedError;
        bookedSlots = (booked ?? []).map((row: any) => ({
          doctor_id: row.doctor_id,
          appointment_time: String(row.appointment_time).slice(0, 5),
        }));
      }
      return json({
        doctors: doctors ?? [],
        services: services ?? [],
        schedules: schedules ?? [],
        closed_dates: closedDates ?? [],
        booked_slots: bookedSlots,
      });
    }
    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ error: "সঠিক তথ্য পাঠান" }, 400);
    }
    const { facility_id, name, phone, service, doctor_id, date, time } = body;
    if (!isUuid(facility_id) || !isUuid(doctor_id) ||
        typeof name !== "string" || typeof phone !== "string" ||
        typeof service !== "string" || typeof date !== "string" || typeof time !== "string") {
      return json({ error: "সব তথ্য সঠিকভাবে পূরণ করুন" }, 400);
    }
    if (name.trim().length < 2 || name.trim().length > 100 ||
        !/^01[3-9]\d{8}$/.test(phone.trim()) ||
        service.trim().length === 0 || service.length > 150 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return json({ error: "নাম, সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর, সার্ভিস ও তারিখ দিন" }, 400);
    }
    const rpcArgs = {
      p_facility_id: facility_id,
      p_name: name.trim(),
      p_phone: phone.trim(),
      p_service: service.trim(),
      p_doctor_id: doctor_id,
      p_date: date,
    };
    const { data, error } = await supabase.rpc("create_meditoken_booking", { ...rpcArgs, p_time: time + ":00" });
    if (error) {
      return json({ error: error.message || "Booking করা যায়নি" }, 400);
    }
    return json(data ?? { success: false, error: "Booking result পাওয়া যায়নি" });
  } catch (error) {
    console.error("booking function error", error);
    return json({ error: "সার্ভারে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।" }, 500);
  }
});