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
          .select("id,name,facility_type")
          .eq("is_approved", true)
          .eq("is_published", true)
          .order("name");
        if (error) throw error;
        return json({ facilities: facilities ?? [] });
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

      const [{ data: doctors, error: doctorsError }, { data: services, error: servicesError }, { data: doctorServices, error: mappingError }] =
        await Promise.all([
          supabase.from("doctors").select("id,doctor_name,specialty,available")
            .eq("facility_id", facilityId).eq("available", true).order("doctor_name"),
          supabase.from("services").select("id,name,category,description,price,is_active")
            .eq("facility_id", facilityId).eq("is_active", true).order("name"),
          supabase.from("doctor_services").select("doctor_id,service_id").eq("facility_id", facilityId),
        ]);

      if (doctorsError) throw doctorsError;
      if (servicesError) throw servicesError;
      if (mappingError) throw mappingError;
      return json({ doctors: doctors ?? [], services: services ?? [], doctorServices: doctorServices ?? [] });
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ error: "সঠিক তথ্য পাঠান" }, 400);
    }

    const { facility_id, name, phone, service, doctor_id, date } = body;
    if (!isUuid(facility_id) || !isUuid(doctor_id) ||
        typeof name !== "string" || typeof phone !== "string" ||
        typeof service !== "string" || typeof date !== "string") {
      return json({ error: "সব তথ্য সঠিকভাবে পূরণ করুন" }, 400);
    }

    if (name.trim().length < 2 || name.trim().length > 100 ||
        phone.replace(/\D/g, "").length < 7 || phone.replace(/\D/g, "").length > 15 ||
        service.trim().length === 0 || service.length > 150 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return json({ error: "নাম, মোবাইল, সার্ভিস ও তারিখ সঠিকভাবে দিন" }, 400);
    }

    const { data, error } = await supabase.rpc("create_meditoken_booking", {
      p_facility_id: facility_id,
      p_name: name.trim(),
      p_phone: phone.trim(),
      p_service: service.trim(),
      p_doctor_id: doctor_id,
      p_date: date,
    });

    if (error) {
      return json({ error: error.message || "Booking করা যায়নি" }, 400);
    }
    return json(data ?? { success: false, error: "Booking result পাওয়া যায়নি" });
  } catch (error) {
    console.error("booking function error", error);
    return json({ error: "সার্ভারে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।" }, 500);
  }
});
