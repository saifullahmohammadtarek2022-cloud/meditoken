import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = req.headers.get("Authorization");
  if (!url || !serviceKey || !anonKey || !authorization) {
    return json({ error: "Doctor access configuration missing" }, 500);
  }

  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: authData, error: authError } = await callerClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "প্রথমে Facility Admin হিসেবে Login করুন" }, 401);

    const body = await req.json();

    if (body?.action === "set_doctor_status") {
      const doctorId = body?.doctor_id;
      const nextStatus = body?.status;
      if (typeof doctorId !== "string" || !/^[0-9a-f-]{36}$/i.test(doctorId) ||
          !["approved", "suspended"].includes(nextStatus)) {
        return json({ error: "Doctor ও Access Status সঠিক নয়" }, 400);
      }
      const { data: doctor, error: doctorError } = await admin
        .from("doctors").select("id,facility_id,doctor_name")
        .eq("id", doctorId).maybeSingle();
      if (doctorError) throw doctorError;
      if (!doctor) return json({ error: "Doctor পাওয়া যায়নি" }, 404);
      const { data: platformOwner, error: platformOwnerError } = await callerClient.rpc("is_platform_owner");
      if (platformOwnerError) throw platformOwnerError;
      if (platformOwner !== true) {
        const { data: facility, error: facilityError } = await admin
          .from("facilities").select("id")
          .eq("id", doctor.facility_id).eq("owner_id", authData.user.id)
          .eq("is_approved", true).maybeSingle();
        if (facilityError) throw facilityError;
        if (!facility) return json({ error: "শুধু Platform Owner অথবা এই প্রতিষ্ঠানের অনুমোদিত Facility Owner/Admin Doctor Access পরিবর্তন করতে পারবেন" }, 403);
      }
      const { data: updated, error: updateError } = await admin
        .from("doctors")
        .update({
          doctor_access_status: nextStatus,
          approved_at: nextStatus === "approved" ? new Date().toISOString() : null,
          approved_by: nextStatus === "approved" ? authData.user.id : null
        })
        .eq("id", doctorId).eq("facility_id", doctor.facility_id)
        .select("id,doctor_access_status,approved_at").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "Doctor Access Status পরিবর্তন করা যায়নি" }, 500);
      return json({ success: true, doctor: updated, message: nextStatus === "approved" ? "ডাক্তারের Access অনুমোদিত হয়েছে" : "ডাক্তারের Access বন্ধ করা হয়েছে" });
    }

    if (body?.action === "complete_appointment") {
      const appointmentId = body?.appointment_id;
      if (typeof appointmentId !== "string" || !/^[0-9a-f-]{36}$/i.test(appointmentId)) {
        return json({ error: "সঠিক Appointment নির্বাচন করুন" }, 400);
      }
      const { data: doctorProfile, error: profileError } = await admin
        .from("doctors").select("id,facility_id,doctor_access_status")
        .eq("auth_user_id", authData.user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!doctorProfile) return json({ error: "এই Login-এর সঙ্গে কোনো Doctor যুক্ত নেই" }, 403);
      if (doctorProfile.doctor_access_status !== "approved") return json({ error: "Facility Owner/Admin এখনো Doctor Access অনুমোদন করেননি" }, 403);

      const { data: updated, error: updateError } = await admin
        .from("appointments")
        .update({ status: "completed" })
        .eq("id", appointmentId)
        .eq("doctor_id", doctorProfile.id)
        .in("status", ["confirmed", "in_progress"])
        .select("id,status")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "Appointment পাওয়া যায়নি অথবা আগেই সম্পন্ন হয়েছে" }, 404);
      return json({ success: true, appointment: updated, message: "রোগী দেখা সম্পন্ন হয়েছে" });
    }

    const doctorId = body?.doctor_id;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (typeof doctorId !== "string" || !/^[0-9a-f-]{36}$/i.test(doctorId) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "ডাক্তারের সঠিক ID ও Email দিন" }, 400);
    }

    const { data: doctor, error: doctorError } = await admin
      .from("doctors").select("id,facility_id,auth_user_id,doctor_name")
      .eq("id", doctorId).maybeSingle();
    if (doctorError) throw doctorError;
    if (!doctor) return json({ error: "ডাক্তার পাওয়া যায়নি" }, 404);

    const { data: facility, error: facilityError } = await admin
      .from("facilities").select("id")
      .eq("id", doctor.facility_id).eq("owner_id", authData.user.id)
      .maybeSingle();
    if (facilityError) throw facilityError;
    if (!facility) return json({ error: "এই ডাক্তারের Account যুক্ত করার অনুমতি নেই" }, 403);

    const { data: usersData, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw usersError;
    let doctorUser = usersData.users.find(user => user.email?.toLowerCase() === email);
    let invited = false;

    if (!doctorUser) {
      const { data: inviteData, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email);
      if (inviteError) throw inviteError;
      doctorUser = inviteData.user;
      invited = true;
    }
    if (!doctorUser) return json({ error: "ডাক্তারের Account তৈরি বা খুঁজে পাওয়া যায়নি" }, 500);
    if (doctor.auth_user_id && doctor.auth_user_id !== doctorUser.id) {
      return json({ error: "এই ডাক্তারের সঙ্গে অন্য একটি Login Account যুক্ত আছে" }, 409);
    }

    const { error: updateError } = await admin.from("doctors")
      .update({ auth_user_id: doctorUser.id })
      .eq("id", doctorId).eq("facility_id", doctor.facility_id);
    if (updateError) throw updateError;

    return json({
      success: true,
      invited,
      doctor_name: doctor.doctor_name,
      message: invited
        ? "ডাক্তারের Email-এ Invitation পাঠানো হয়েছে। তিনি সেটি গ্রহণ করে Login করতে পারবেন।"
        : "ডাক্তারের Login Account যুক্ত হয়েছে। তিনি এখন Login করতে পারবেন।",
    });
  } catch (error) {
    console.error("doctor access error", error);
    return json({ error: error instanceof Error ? error.message : "Doctor Account যুক্ত করা যায়নি" }, 400);
  }
});
