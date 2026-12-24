import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const { name, phone, service, date } = await req.json();

    if (!name || !phone || !service || !date) {
      return Response.json(
        { error: "সব তথ্য পূরণ করুন" },
        { status: 400 }
      );
    }

    return Response.json({
      message: "Booking endpoint প্রস্তুত। Database connection এখনো সেট করা হয়নি।"
    });
  } catch {
    return Response.json(
      { error: "Invalid request" },
      { status: 400 }
    );
  }
});
