
import React, { useState, useEffect, useCallback } from "react";
import "./style.css";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://wixofcaybivfdxdsrupq.supabase.co";
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const SESSION_KEY = "meditoken_session";

const today = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const dhakaTimeNow = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.hour}:${values.minute}`;
};

const css = {
  page: { minHeight: "100vh", background: "#F3E9D2", color: "#263b3a", padding: "18px", fontFamily: "inherit" },
  wrap: { maxWidth: "1100px", margin: "auto" },
  card: { background: "#fffdf7", padding: "20px", borderRadius: "15px", marginBottom: "16px", boxShadow: "0 3px 14px #0000000c" },
  input: { width: "100%", padding: "12px", border: "1px solid #d6d6ce", borderRadius: "8px", margin: "7px 0 14px", boxSizing: "border-box", fontSize: "15px" },
  button: { background: "#2F6F6D", color: "white", padding: "11px 16px", border: 0, borderRadius: "8px", cursor: "pointer", margin: "4px", fontWeight: "bold" },
  red: { background: "#C84630", color: "white", padding: "10px 14px", border: 0, borderRadius: "8px", cursor: "pointer", margin: "4px" },
  title: { color: "#2F6F6D", marginTop: 0 },
  muted: { color: "#687572", fontSize: "13px" },
  table: { width: "100%", borderCollapse: "collapse", minWidth: "600px" },
  cell: { padding: "11px 8px", borderBottom: "1px solid #e8e4da", textAlign: "left", fontSize: "14px" },
  field: { display: "block", fontWeight: "bold", fontSize: "14px" }
};

async function api(path, token, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token || ANON_KEY}`,
      "Content-Type": "application/json",
      Prefer: options.method === "POST" ? "return=representation" : "return=minimal",
      ...(options.headers || {})
    }
  });

  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }

  if (!response.ok) {
    throw new Error(data?.message || data?.details || data?.hint || `Server error: ${response.status}`);
  }
  return data;
}


function BrandLogo() {
  return (
    <div className="brand-logo">
      <svg viewBox="0 0 64 64" role="img" aria-label="MediToken logo">
        <rect x="2" y="2" width="60" height="60" rx="18" fill="#2F6F6D" />
        <path d="M28 13h8v15h15v8H36v15h-8V36H13v-8h15z" fill="#F3E9D2" />
        <path d="M43 8c8 3 13 9 14 17-5-5-10-7-17-7z" fill="#C84630" />
        <circle cx="48" cy="13" r="4" fill="#C84630" />
      </svg>
      <div className="brand-logo-copy">
        <div className="brand-name"><span>Medi</span><span>Token</span></div>
        <div className="brand-tagline">Smart Healthcare Booking &amp; Token System</div>
      </div>
    </div>
  );
}

function App() {
  const [loginEntryRole] = useState(() => {
    const path = window.location.pathname.replace(/\/+$/, "") || "/";
    if (path === "/owner") return "owner";
    if (path === "/facility") return "facility";
    if (path === "/doctor") return "doctor";
    return "";
  });
  const [page, setPage] = useState("booking");
  const [roleReady, setRoleReady] = useState(() => {
    try { return !JSON.parse(localStorage.getItem(SESSION_KEY) || "null")?.access_token; }
    catch { return true; }
  });
  const [activeFacilityId, setActiveFacilityId] = useState("");
  const [facilities, setFacilities] = useState([]);
  const [profileDraft, setProfileDraft] = useState({ name: "", owner_name: "", license_number: "" });
  const [profileLogoFile, setProfileLogoFile] = useState(null);
  const [profileRequest, setProfileRequest] = useState(null);
  const [facilityLogoUrl, setFacilityLogoUrl] = useState("");
  const [platformProfileRequests, setPlatformProfileRequests] = useState([]);
  const [platformLogoUrls, setPlatformLogoUrls] = useState({});
  const [platformLogoErrors, setPlatformLogoErrors] = useState({});
  const [isPlatformOwner, setIsPlatformOwner] = useState(false);
  const [platformDoctors, setPlatformDoctors] = useState([]);
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [doctorEmailDrafts, setDoctorEmailDrafts] = useState({});
  const [registration, setRegistration] = useState({ name: "", facility_type: "clinic" });
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); }
    catch { return null; }
  });

  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [catalog, setCatalog] = useState({ doctors: [], services: [], schedules: [], closed_dates: [], booked_slots: [] });
  const [publicFacilities, setPublicFacilities] = useState([]);
  const [form, setForm] = useState({
    name: "", phone: "", service: "", doctor_id: "", date: today(), time: ""
  });
  const [bookingResult, setBookingResult] = useState(null);
  const [bookingSuccessToast, setBookingSuccessToast] = useState(false);
  const [doctorInviteToast, setDoctorInviteToast] = useState(null);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneIsValid = /^01[3-9]\d{8}$/.test(form.phone.trim());
  const phoneError = phoneTouched && !phoneIsValid
    ? (form.phone.trim() ? "সঠিক বাংলাদেশি ১১ সংখ্যার মোবাইল নম্বর দিন (01XXXXXXXXX)।" : "মোবাইল নম্বর লিখুন।")
    : "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState("login");
  const [recoveryToken, setRecoveryToken] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [tab, setTab] = useState("queue");
  const [data, setData] = useState({
    appointments: [], doctors: [], services: [], tokens: [], patients: [], schedules: [], closed_dates: []
  });

  const [doctorForm, setDoctorForm] = useState({ doctor_name: "", specialty: "" });
  const [editingDoctorId, setEditingDoctorId] = useState(null);
  const [scheduleDrafts, setScheduleDrafts] = useState({});
  const [closedDateDrafts, setClosedDateDrafts] = useState({});
  const [serviceForm, setServiceForm] = useState({ name: "", category: "general", price: "" });
  const [editingServiceId, setEditingServiceId] = useState(null);

  const message = (text) => {
    setNotice(text);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const loadCatalog = useCallback(async () => {
    setCatalog({ doctors: [], services: [], schedules: [], closed_dates: [], booked_slots: [] });
    try {
      const res = await fetch(
        `${SUPABASE_URL}/functions/v1/booking?facility_id=${activeFacilityId}&date=${form.date}`,
        { headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` } }
      );
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "তথ্য পাওয়া যায়নি");

      setCatalog({
        doctors: Array.isArray(result.doctors) ? result.doctors : [],
        services: Array.isArray(result.services) ? result.services : [],
        schedules: Array.isArray(result.schedules) ? result.schedules : [],
        closed_dates: Array.isArray(result.closed_dates) ? result.closed_dates : [],
        booked_slots: Array.isArray(result.booked_slots) ? result.booked_slots : []
      });
    } catch (err) {
      message("ডাক্তার/সার্ভিস লোড হয়নি: " + err.message);
    }
  }, [activeFacilityId, form.date]);

  const loadPublicFacilities = useCallback(async () => {
    try {
      const res = await fetch(SUPABASE_URL + "/functions/v1/booking", {
        headers: { apikey: ANON_KEY, Authorization: "Bearer " + ANON_KEY }
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Facility list পাওয়া যায়নি");
      const rows = Array.isArray(result.facilities) ? result.facilities : [];
      setPublicFacilities(rows);
      if (rows.length && !rows.some(f => f.id === activeFacilityId)) setActiveFacilityId(rows[0].id);
    } catch (err) { message("Facility list লোড হয়নি: " + err.message); }
  }, [activeFacilityId]);

  useEffect(() => { loadPublicFacilities(); }, [loadPublicFacilities]);

  useEffect(() => {
    if (!bookingSuccessToast) return;
    const timer = window.setTimeout(() => setBookingSuccessToast(false), 3800);
    return () => window.clearTimeout(timer);
  }, [bookingSuccessToast]);

  useEffect(() => {
    if (!doctorInviteToast) return;
    const timer = window.setTimeout(() => setDoctorInviteToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [doctorInviteToast]);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = hash.get("access_token");
    if (hash.get("type") === "recovery" && token) {
      setRecoveryToken(token);
      setPage("reset-password");
      setNotice("নতুন পাসওয়ার্ড সেট করুন।");
    }
  }, []);

  useEffect(() => {
    if (loginEntryRole) setPage("login");
  }, [loginEntryRole]);

  useEffect(() => { if (activeFacilityId) loadCatalog(); }, [loadCatalog, activeFacilityId]);

  const submitBooking = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    setBookingResult(null);
    setPhoneTouched(true);
    if (!/^01[3-9]\d{8}$/.test(form.phone.trim())) {
      setBusy(false);
      return;
    }

    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/booking`, {
        method: "POST",
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${ANON_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          facility_id: activeFacilityId,
          name: form.name.trim(),
          phone: form.phone.trim(),
          service: form.service,
          doctor_id: form.doctor_id,
          date: form.date,
          time: form.time
        })
      });

      const result = await res.json();
      if (!res.ok || result.success === false) {
        throw new Error(result.error || result.message || "Booking করা যায়নি");
      }

      setBookingResult(result);
      setBookingSuccessToast(true);
      setForm({ name: "", phone: "", service: "", doctor_id: "", date: today(), time: "" });
      setPhoneTouched(false);
      message("আপনার অ্যাপয়েন্টমেন্ট সফল হয়েছে!");
    } catch (err) {
      message(err.message);
    } finally {
      setBusy(false);
    }
  };

  const requestPasswordReset = async () => {
    if (!email.trim()) { message("আগে Doctor-এর Email লিখুন।"); return; }
    setBusy(true);
    setNotice("");
    try {
      const redirectTo = window.location.origin;
      const response = await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        method: "POST",
        headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.msg || result.message || "Reset email পাঠানো যায়নি");
      message("Password reset link পাঠানো হয়েছে। Email Inbox এবং Spam folder দেখুন।");
    } catch (err) {
      message("Reset link পাঠাতে সমস্যা হয়েছে: " + err.message);
    } finally { setBusy(false); }
  };

  const saveNewPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) { message("নতুন Password কমপক্ষে ৮ অক্ষরের হতে হবে।"); return; }
    setBusy(true);
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${recoveryToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.msg || result.message || "Password update করা যায়নি");
      setPassword(""); setNewPassword(""); setRecoveryToken("");
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      setPage("login"); setAuthMode("login");
      message("নতুন Password সেট হয়েছে। এখন Doctor Email ও নতুন Password দিয়ে Login করুন।");
    } catch (err) {
      message("Password পরিবর্তন হয়নি: " + err.message);
    } finally { setBusy(false); }
  };

  const login = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice("");

    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      const auth = await res.json();
      if (!res.ok) throw new Error(auth.msg || auth.message || "Login failed");

      const linkedDoctors = await api("doctors?auth_user_id=eq." + auth.user.id + "&select=id,facility_id,doctor_name,specialty,doctor_access_status", auth.access_token);
      if (linkedDoctors?.length) {
        if (loginEntryRole === "owner" || loginEntryRole === "facility") {
          throw new Error("এই Account-টি Doctor Account। সঠিক Doctor Login লিংক ব্যবহার করুন।");
        }
        const savedDoctor = { access_token: auth.access_token, refresh_token: auth.refresh_token, user: auth.user };
        setDoctorProfile(linkedDoctors[0]); setFacilities([]); setIsPlatformOwner(false);
        setActiveFacilityId(linkedDoctors[0].facility_id); localStorage.setItem(SESSION_KEY, JSON.stringify(savedDoctor));
        setSession(savedDoctor);
        setRoleReady(true);
        if (linkedDoctors[0].doctor_access_status !== "approved") { setPage("doctor-pending"); message("Facility Admin-এর অনুমোদনের অপেক্ষায় আছে"); return; }
        setPage("doctor"); message("Doctor Login সফল হয়েছে"); return;
      }
      setDoctorProfile(null);
      const ownerCheck = await api("rpc/is_platform_owner", auth.access_token, { method: "POST", body: "{}" });
      const platformOwner = ownerCheck === true;
      if (loginEntryRole === "owner" && !platformOwner) {
        throw new Error("এই Account Platform Owner নয়। সঠিক Platform Owner Account দিয়ে Login করুন।");
      }
      if (loginEntryRole === "facility" && platformOwner) {
        throw new Error("এটি Platform Owner Account। Facility Owner Login-এর জন্য Facility Owner-এর Account ব্যবহার করুন।");
      }
      if (loginEntryRole === "doctor") {
        throw new Error("এই Email-এর সঙ্গে কোনো Doctor Profile যুক্ত নেই। Doctor Login-এর জন্য Facility Admin-এর যুক্ত করা Doctor Account ব্যবহার করুন।");
      }
      const facilityRows = await api(
        platformOwner
          ? "facilities?select=id,name,owner_id,owner_name,license_number,logo_path,is_approved,is_published&order=created_at.asc"
          : `facilities?owner_id=eq.${auth.user.id}&select=id,name,owner_id,owner_name,license_number,logo_path,is_approved,is_published&order=created_at.asc`,
        auth.access_token
      );

      const saved = {
        access_token: auth.access_token,
        refresh_token: auth.refresh_token,
        user: auth.user
      };

      setFacilities(facilityRows || []);
      setIsPlatformOwner(platformOwner);
      const firstApprovedFacility = (facilityRows || []).find(f => f.is_approved) || facilityRows?.[0];
      if (firstApprovedFacility) setActiveFacilityId(firstApprovedFacility.id);
      localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
      setSession(saved);
      setRoleReady(true);
      setPage(platformOwner ? "platform" : ((facilityRows || []).some(f => f.is_approved) ? "admin" : (facilityRows.length ? "pending" : "register")));
      message(platformOwner ? "Platform Owner Login সফল হয়েছে" : "Login সফল হয়েছে");
    } catch (err) {
      message(err.message);
    } finally {
      setBusy(false);
    }
  };

  const signup = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
        method: "POST",
        headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const auth = await res.json();
      if (!res.ok) throw new Error(auth.msg || auth.message || auth.error_description || "Account তৈরি করা যায়নি");
      if (auth.access_token && auth.user) {
        const saved = { access_token: auth.access_token, refresh_token: auth.refresh_token, user: auth.user };
        localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
        setSession(saved);
        setFacilities([]);
        setIsPlatformOwner(false);
        setPage("register");
        setRoleReady(true);
        message("Account তৈরি হয়েছে। এখন Hospital / Clinic Registration জমা দিন।");
      } else {
        setAuthMode("login");
        message("Account তৈরি হয়েছে। Email verification সম্পন্ন করে Login করুন।");
      }
    } catch (err) {
      message(err.message);
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setRoleReady(true);
    setFacilities([]);
    setIsPlatformOwner(false);
    setDoctorProfile(null);
    setPage("booking");
    message("Logout হয়েছে");
  };

  // Restore the signed-in user's role and facility list after a page refresh.
  useEffect(() => {
    if (!session?.access_token || !session?.user?.id) return;
    let cancelled = false;

    const restoreSession = async () => {
      try {
        let currentSession = session;
        const tokenPart = session.access_token.split(".")[1] || "";
        const normalizedToken = tokenPart.replace(/-/g, "+").replace(/_/g, "/");
        const paddedToken = normalizedToken.padEnd(Math.ceil(normalizedToken.length / 4) * 4, "=");
        const payload = JSON.parse(atob(paddedToken));
        if (payload.exp && payload.exp * 1000 < Date.now() + 60000 && session.refresh_token) {
          const refreshResponse = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
            method: "POST",
            headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: session.refresh_token })
          });
          const refreshed = await refreshResponse.json();
          if (!refreshResponse.ok) throw new Error(refreshed.msg || refreshed.message || "Session expired");
          currentSession = {
            access_token: refreshed.access_token,
            refresh_token: refreshed.refresh_token,
            user: refreshed.user
          };
          localStorage.setItem(SESSION_KEY, JSON.stringify(currentSession));
          if (!cancelled) setSession(currentSession);
        }

        const linkedDoctors = await api("doctors?auth_user_id=eq." + currentSession.user.id + "&select=id,facility_id,doctor_name,specialty,doctor_access_status", currentSession.access_token);
        if (linkedDoctors?.length) {
          if (!cancelled) { setDoctorProfile(linkedDoctors[0]); setFacilities([]); setIsPlatformOwner(false); setActiveFacilityId(linkedDoctors[0].facility_id); setRoleReady(true); if (linkedDoctors[0].doctor_access_status !== "approved") setPage("doctor-pending"); }
          return;
        }
        if (!cancelled) setDoctorProfile(null);
        const ownerCheck = await api("rpc/is_platform_owner", currentSession.access_token, {
          method: "POST",
          body: "{}"
        });
        const platformOwner = ownerCheck === true;
        const rows = await api(
          platformOwner
            ? "facilities?select=id,name,owner_id,is_approved,is_published&order=created_at.asc"
            : `facilities?owner_id=eq.${currentSession.user.id}&select=id,name,owner_id,is_approved,is_published&order=created_at.asc`,
          currentSession.access_token
        );

        if (cancelled) return;
        const facilityRows = rows || [];
        setFacilities(facilityRows);
        setIsPlatformOwner(platformOwner);
        setRoleReady(true);
        const selected = facilityRows.find(f => f.is_approved) || facilityRows[0];
        if (selected) setActiveFacilityId(selected.id);
        // Keep the public Patient Booking page as the default after refresh. Admins open their dashboard only when they choose Admin Login.
      } catch (err) {
        if (!cancelled) {
          localStorage.removeItem(SESSION_KEY);
          setSession(null);
          setFacilities([]);
          setIsPlatformOwner(false);
          setRoleReady(true);
          setPage("login");
          message("Session শেষ হয়েছে। আবার Login করুন।");
        }
      }
    };

    restoreSession();
    return () => { cancelled = true; };
  }, [session?.access_token, session?.user?.id]);

  const registerFacility = async (e) => {
    e.preventDefault();
    if (!session?.access_token) {
      message("Registration করতে Admin Login করুন");
      setPage("login");
      return;
    }
    try {
      await api("facilities", session.access_token, {
        method: "POST",
        body: JSON.stringify({
          name: registration.name.trim(),
          facility_type: registration.facility_type,
          owner_id: session.user.id,
          is_approved: false,
          is_published: false
        })
      });
      setRegistration({ name: "", facility_type: "clinic" });
      const rows = await api(`facilities?owner_id=eq.${session.user.id}&select=id,name,owner_id,owner_name,license_number,logo_path,is_approved,is_published&order=created_at.asc`, session.access_token);
      setFacilities(rows || []);
      setPage("pending");
      message("Registration জমা হয়েছে। Platform Owner-এর Approval অপেক্ষা করুন।");
    } catch (err) {
      message("Registration হয়নি: " + err.message);
    }
  };

  const approveFacility = async (facility) => {
    try {
      const approval = await api("rpc/approve_facility", session.access_token, {
        method: "POST",
        body: JSON.stringify({ p_facility_id: facility.id })
      });
      if (approval?.success === false) throw new Error(approval.error || "Facility approval failed");
      const rows = await api("facilities?select=id,name,owner_id,owner_name,license_number,logo_path,is_approved,is_published&order=created_at.asc", session.access_token);
      setFacilities(rows || []);
      message("Facility Approved ও Published হয়েছে");
    } catch (err) {
      message("Approval হয়নি: " + err.message);
    }
  };

  const currentFacility = facilities.find(f => f.id === activeFacilityId);
  useEffect(() => {
    if (currentFacility) {
      setProfileDraft({ name: currentFacility.name || "", owner_name: currentFacility.owner_name || "", license_number: currentFacility.license_number || "" });
    }
  }, [activeFacilityId, currentFacility?.name, currentFacility?.owner_name, currentFacility?.license_number]);

  useEffect(() => {
    let cancelled = false;
    const loadLogo = async () => {
      if (!currentFacility?.logo_path || !session?.access_token) { setFacilityLogoUrl(""); return; }
      try {
        const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/facility-logos/${currentFacility.logo_path.split("/").map(encodeURIComponent).join("/")}`, {
          method: "POST",
          headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: 3600 })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Logo preview unavailable");
        if (!cancelled) setFacilityLogoUrl(data.signedURL ? (data.signedURL.startsWith("http") ? data.signedURL : SUPABASE_URL + data.signedURL) : "");
      } catch { if (!cancelled) setFacilityLogoUrl(""); }
    };
    loadLogo();
    return () => { cancelled = true; };
  }, [currentFacility?.logo_path, session?.access_token]);

  const loadFacilityProfileRequest = useCallback(async () => {
    if (!session?.access_token || !activeFacilityId || isPlatformOwner) return;
    try {
      const rows = await api(`facility_profile_change_requests?facility_id=eq.${activeFacilityId}&select=*&order=created_at.desc&limit=1`, session.access_token);
      setProfileRequest(rows?.[0] || null);
    } catch (err) { message("Profile আবেদন লোড হয়নি: " + err.message); }
  }, [session, activeFacilityId, isPlatformOwner]);

  useEffect(() => {
    if (page === "admin" && !isPlatformOwner) loadFacilityProfileRequest();
  }, [page, loadFacilityProfileRequest, isPlatformOwner]);

  const submitFacilityProfileChange = async e => {
    e.preventDefault();
    if (!currentFacility || !session?.access_token) return;
    if (profileRequest?.status === "pending") return message("আগের আবেদনটি Platform Owner পর্যালোচনা না করা পর্যন্ত নতুন আবেদন করা যাবে না।");
    setBusy(true);
    let uploadedPath = null;
    try {
      if (profileLogoFile) {
        if (!["image/png", "image/jpeg", "image/webp"].includes(profileLogoFile.type)) throw new Error("শুধু PNG, JPG বা WebP লোগো দিন।");
        if (profileLogoFile.size > 2 * 1024 * 1024) throw new Error("লোগোর সাইজ সর্বোচ্চ 2 MB হতে পারবে।");
        const ext = profileLogoFile.type === "image/png" ? "png" : profileLogoFile.type === "image/webp" ? "webp" : "jpg";
        uploadedPath = `${activeFacilityId}/${Date.now()}.${ext}`;
        const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/facility-logos/${uploadedPath}`, {
          method: "POST",
          headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}`, "Content-Type": profileLogoFile.type, "x-upsert": "false" },
          body: profileLogoFile
        });
        const uploadData = await uploadRes.json().catch(() => ({}));
        if (!uploadRes.ok) throw new Error(uploadData.message || "লোগো আপলোড করা যায়নি");
      }
      const result = await api("rpc/submit_facility_profile_change", session.access_token, {
        method: "POST",
        body: JSON.stringify({
          p_facility_id: activeFacilityId,
          p_name: profileDraft.name.trim(),
          p_owner_name: profileDraft.owner_name.trim() || null,
          p_license_number: profileDraft.license_number.trim() || null,
          p_logo_path: uploadedPath || currentFacility.logo_path || null
        })
      });
      if (result?.success === false) throw new Error(result.error || "আবেদন জমা হয়নি");
      setProfileLogoFile(null);
      await loadFacilityProfileRequest();
      message("পরিবর্তনের আবেদন Platform Owner-এর কাছে পাঠানো হয়েছে। অনুমোদনের আগে পুরোনো তথ্যই কার্যকর থাকবে।");
    } catch (err) { message("আবেদন জমা হয়নি: " + err.message); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    let cancelled = false;
    const loadPendingLogos = async () => {
      const entries = await Promise.all((platformProfileRequests || []).filter(r => r.proposed_logo_path).map(async request => {
        try {
          const path = request.proposed_logo_path.split("/").map(encodeURIComponent).join("/");
          const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/facility-logos/${path}`, {
            method: "POST",
            headers: { apikey: ANON_KEY, Authorization: `Bearer ${session?.access_token || ""}`, "Content-Type": "application/json" },
            body: JSON.stringify({ expiresIn: 1800 })
          });
          const data = await res.json();
          if (!res.ok) return [request.id, { url: "", error: data.message || data.error || ("Storage HTTP " + res.status) }];
          const signed = data.signedURL || data.signedUrl || "";
          if (!signed) return [request.id, { url: "", error: "Storage signed URL missing" }];
          const signedPath = signed.startsWith("/storage/v1/") ? signed : ("/storage/v1" + (signed.startsWith("/") ? signed : "/" + signed));
            const signedUrl = signed.startsWith("http://") || signed.startsWith("https://") ? signed : SUPABASE_URL.replace(/\/+$/, "") + signedPath;
            return [request.id, { url: signedUrl, error: "" }];
        } catch (err) { return [request.id, { url: "", error: err.message || "Logo preview failed" }]; }
      }));
      if (!cancelled) {
        setPlatformLogoUrls(Object.fromEntries(entries.map(([id, value]) => [id, value.url])));
        setPlatformLogoErrors(Object.fromEntries(entries.filter(([, value]) => value.error).map(([id, value]) => [id, value.error])));
      }
    };
    if (isPlatformOwner && session?.access_token) loadPendingLogos();
    return () => { cancelled = true; };
  }, [platformProfileRequests, isPlatformOwner, session?.access_token]);

  const loadPlatformProfileRequests = useCallback(async () => {
    if (!session?.access_token || !isPlatformOwner) return;
    try {
      const rows = await api("facility_profile_change_requests?status=eq.pending&select=*&order=created_at.asc", session.access_token);
      setPlatformProfileRequests(rows || []);
    } catch (err) { message("Profile Approval Queue লোড হয়নি: " + err.message); }
  }, [session, isPlatformOwner]);

  useEffect(() => {
    if (page === "platform" && isPlatformOwner) loadPlatformProfileRequests();
  }, [page, isPlatformOwner, loadPlatformProfileRequests]);

  const reviewFacilityProfileRequest = async (request, decision) => {
    const note = (window.prompt(decision === "rejected" ? "প্রত্যাখ্যানের কারণ লিখুন (আবশ্যক):" : "অনুমোদনের কারণ/মন্তব্য লিখুন (আবশ্যক):") || "").trim();
    if (!note) return message(decision === "rejected" ? "Reject করার কারণ লিখুন।" : "Approve করার মন্তব্য লিখুন।");
    setBusy(true);
    try {
      const result = await api("rpc/review_facility_profile_change", session.access_token, {
        method: "POST",
        body: JSON.stringify({ p_request_id: request.id, p_decision: decision, p_review_note: note })
      });
      if (result?.success === false) throw new Error(result.error || "Review সম্পন্ন হয়নি");
      await Promise.all([loadPlatformProfileRequests(), loadPlatformFacilities()]);
      message(decision === "approved" ? "প্রতিষ্ঠানের Profile পরিবর্তন অনুমোদিত হয়েছে।" : "আবেদন Reject করা হয়েছে।");
    } catch (err) { message("Review হয়নি: " + err.message); }
    finally { setBusy(false); }
  };

  const loadPlatformFacilities = useCallback(async () => {
    if (!session?.access_token || !isPlatformOwner) return;
    try {
      const rows = await api("facilities?select=id,name,owner_id,owner_name,license_number,logo_path,is_approved,is_published&order=created_at.asc", session.access_token);
      setFacilities(rows || []);
    } catch (err) { message("Facility তথ্য লোড হয়নি: " + err.message); }
  }, [session, isPlatformOwner]);

  const loadDashboard = useCallback(async () => {
    if (!session?.access_token) return;
    setBusy(true);

    try {
      const token = session.access_token;
      const [appointments, doctors, services, tokens, patients, schedules, closed_dates] = await Promise.all([
        api(`appointments?facility_id=eq.${activeFacilityId}&select=*&order=created_at.desc`, token),
        api(`doctors?facility_id=eq.${activeFacilityId}&select=*&order=doctor_name.asc`, token),
        api(`services?facility_id=eq.${activeFacilityId}&select=*&order=name.asc`, token),
        api(`tokens?facility_id=eq.${activeFacilityId}&token_date=eq.${today()}&select=*&order=token_number.asc`, token),
        api(`patients?facility_id=eq.${activeFacilityId}&select=*`, token),
        api(`doctor_weekly_schedules?facility_id=eq.${activeFacilityId}&select=*&order=day_of_week.asc`, token),
        api(`doctor_closed_dates?facility_id=eq.${activeFacilityId}&select=*&order=closed_date.asc`, token)
      ]);

      setData({ appointments, doctors, services, tokens, patients, schedules, closed_dates });
    } catch (err) {
      message("Dashboard লোড হয়নি: " + err.message);
    } finally {
      setBusy(false);
    }
  }, [session, activeFacilityId]);

  useEffect(() => {
    if (session && page === "admin" && !isPlatformOwner && !doctorProfile) loadDashboard();
  }, [session, page, isPlatformOwner, doctorProfile, loadDashboard]);

  const loadDoctorDashboard = useCallback(async () => {
    if (!session?.access_token || !doctorProfile?.id) return;
    setBusy(true);
    try {
      const token = session.access_token;
      const [appointments, tokens, patients, schedules] = await Promise.all([
        api("appointments?doctor_id=eq." + doctorProfile.id + "&select=*&order=appointment_date.asc,appointment_time.asc", token),
        api("tokens?doctor_id=eq." + doctorProfile.id + "&select=*&order=token_date.asc,token_number.asc", token),
        api("patients?select=*", token),
        api("doctor_weekly_schedules?doctor_id=eq." + doctorProfile.id + "&select=*&order=day_of_week.asc", token)
      ]);
      setData({ appointments, doctors: [doctorProfile], services: [], tokens, patients, schedules, closed_dates: [] });
    } catch (err) { message("Doctor Dashboard লোড হয়নি: " + err.message); }
    finally { setBusy(false); }
  }, [session, doctorProfile]);

  useEffect(() => { if (page === "doctor" && doctorProfile) loadDoctorDashboard(); }, [page, doctorProfile, loadDoctorDashboard]);

  const completeDoctorAppointment = async appointmentId => {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/doctor-access`, {
        method: "POST",
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete_appointment", appointment_id: appointmentId })
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || "Appointment সম্পন্ন করা যায়নি");
      await loadDoctorDashboard(); message(result.message || "রোগী দেখা সম্পন্ন হয়েছে");
    } catch (err) { message(err.message); }
  };

  const loadPlatformDoctors = useCallback(async () => {
    if (!session?.access_token || !isPlatformOwner) return;
    try {
      const rows = await api("doctors?select=id,doctor_name,specialty,facility_id,doctor_access_status,facilities(name)&order=doctor_name.asc", session.access_token);
      setPlatformDoctors(rows || []);
    } catch (err) { message("Doctor তালিকা লোড হয়নি: " + err.message); }
  }, [session, isPlatformOwner]);

  useEffect(() => { if (page === "platform" && isPlatformOwner) loadPlatformDoctors(); }, [page, isPlatformOwner, loadPlatformDoctors]);

  const setDoctorAuthorization = async (doctor, nextStatus) => {
    if (!session?.access_token) return message("Login Session পাওয়া যায়নি। আবার Login করুন।");
    setBusy(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/doctor-access`, {
        method: "POST",
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_doctor_status", doctor_id: doctor.id, status: nextStatus })
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || "Doctor Access পরিবর্তন করা যায়নি");
      if (isPlatformOwner) await loadPlatformDoctors();
      else await loadDashboard();
      message(result.message || (nextStatus === "approved" ? "Doctor Approved" : "Doctor Suspended"));
    } catch (err) { message(err.message); }
    finally { setBusy(false); }
  };

  const linkDoctorAccount = async doctor => {
    const doctorEmail = (doctorEmailDrafts[doctor.id] || "").trim();
    if (!doctorEmail) return message("ডাক্তারের Email লিখুন");
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/doctor-access`, {
        method: "POST",
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ doctor_id: doctor.id, email: doctorEmail })
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || "Doctor Login যুক্ত করা যায়নি");
      setDoctorEmailDrafts(old => ({ ...old, [doctor.id]: "" }));
      setDoctorInviteToast({
        doctorId: doctor.id,
        title: result.invited ? "Doctor invitation sent" : "Doctor login account linked",
        detail: result.invited
          ? `Invitation request accepted for ${doctorEmail}. Email delivery may take a few minutes.`
          : `${doctorEmail} is linked to ${doctor.doctor_name || "this doctor"}.`,
        email: doctorEmail,
        invited: Boolean(result.invited)
      });
      await loadDashboard();
    } catch (err) { message("Invitation failed: " + err.message); }
  };

  const updateAppointment = async (id, status) => {
    try {
      await api(
        `appointments?id=eq.${id}&facility_id=eq.${activeFacilityId}`,
        session.access_token,
        { method: "PATCH", body: JSON.stringify({ status }) }
      );
      await loadDashboard();
      message("Appointment আপডেট হয়েছে");
    } catch (err) {
      message(err.message);
    }
  };

  const callNext = async (doctorId) => {
    try {
      const current = data.appointments.find(
        a => a.doctor_id === doctorId && a.status === "in_progress"
      );
      if (current) {
        message("এই ডাক্তারের একজন রোগী এখনো চিকিৎসাধীন");
        return;
      }

      const queue = data.tokens
        .filter(t => t.doctor_id === doctorId)
        .map(t => ({
          token: t,
          appointment: data.appointments.find(a => a.id === t.appointment_id)
        }))
        .filter(x => x.appointment && x.appointment.status === "confirmed")
        .sort((a, b) => a.token.token_number - b.token.token_number);

      if (!queue.length) {
        message("এই ডাক্তারের অপেক্ষমাণ রোগী নেই");
        return;
      }

      await updateAppointment(queue[0].appointment.id, "in_progress");
      message(`Token ${queue[0].token.token_number} ডাকা হয়েছে`);
    } catch (err) {
      message(err.message);
    }
  };

  const completePatient = async (doctorId) => {
    const current = data.appointments.find(
      a => a.doctor_id === doctorId && a.status === "in_progress"
    );

    if (!current) {
      message("এখন কোনো রোগী চিকিৎসাধীন নেই");
      return;
    }

    await updateAppointment(current.id, "completed");
    message("রোগীর চিকিৎসা সম্পন্ন হয়েছে");
  };

  const addDoctor = async (e) => {
    e.preventDefault();
    if (!doctorForm.doctor_name.trim()) return;

    try {
      const doctorPayload = {
        doctor_name: doctorForm.doctor_name.trim(),
        specialty: doctorForm.specialty.trim() || "General"
      };
      if (editingDoctorId) {
        await api(`doctors?id=eq.${editingDoctorId}&facility_id=eq.${activeFacilityId}`, session.access_token, {
          method: "PATCH", body: JSON.stringify(doctorPayload)
        });
      } else {
        await api("doctors", session.access_token, {
          method: "POST",
          body: JSON.stringify({ ...doctorPayload, facility_id: activeFacilityId, available: true })
        });
      }
      setDoctorForm({ doctor_name: "", specialty: "" });
      setEditingDoctorId(null);
      await loadDashboard();
      await loadCatalog();
      message(editingDoctorId ? "ডাক্তারের তথ্য আপডেট হয়েছে" : "নতুন ডাক্তার যোগ হয়েছে");
    } catch (err) {
      message(err.message);
    }
  };

  const editDoctor = (doctor) => {
    setDoctorForm({ doctor_name: doctor.doctor_name || "", specialty: doctor.specialty || "" });
    setEditingDoctorId(doctor.id);
    setTab("doctors");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteDoctor = async (doctor) => {
    if (!window.confirm(`${doctor.doctor_name} মুছে ফেলতে চান? আগে কোনো Appointment/Token থাকলে মুছতে পারবে না; তখন Unavailable করুন।`)) return;
    try {
      await api(`doctors?id=eq.${doctor.id}&facility_id=eq.${activeFacilityId}`, session.access_token, { method: "DELETE" });
      await loadDashboard();
      await loadCatalog();
      message("ডাক্তার মুছে ফেলা হয়েছে");
    } catch (err) {
      message("ডাক্তারটির পুরোনো Appointment/Token থাকায় মুছতে পারিনি। Unavailable করে রাখুন।");
    }
  };

  const toggleDoctor = async (doctor) => {
    try {
      await api(
        `doctors?id=eq.${doctor.id}&facility_id=eq.${activeFacilityId}`,
        session.access_token,
        { method: "PATCH", body: JSON.stringify({ available: !doctor.available }) }
      );
      await loadDashboard();
      await loadCatalog();
      message("ডাক্তারের Availability আপডেট হয়েছে");
    } catch (err) {
      message(err.message);
    }
  };

  const addService = async (e) => {
    e.preventDefault();
    if (!serviceForm.name.trim()) return;

    try {
      const servicePayload = {
        name: serviceForm.name.trim(),
        category: serviceForm.category || "general",
        price: serviceForm.price ? Number(serviceForm.price) : 0
      };
      if (editingServiceId) {
        await api(`services?id=eq.${editingServiceId}&facility_id=eq.${activeFacilityId}`, session.access_token, {
          method: "PATCH", body: JSON.stringify(servicePayload)
        });
      } else {
        await api("services", session.access_token, {
          method: "POST",
          body: JSON.stringify({ ...servicePayload, facility_id: activeFacilityId, is_active: true })
        });
      }
      setServiceForm({ name: "", category: "general", price: "" });
      setEditingServiceId(null);
      await loadDashboard();
      await loadCatalog();
      message(editingServiceId ? "Service আপডেট হয়েছে" : "নতুন Service যোগ হয়েছে");
    } catch (err) {
      message(err.message);
    }
  };

  const editService = (service) => {
    setServiceForm({ name: service.name || "", category: service.category || "general", price: String(service.price ?? "") });
    setEditingServiceId(service.id);
    setTab("services");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteService = async (service) => {
    if (!window.confirm(`“${service.name}” Service স্থায়ীভাবে মুছে ফেলতে চান?`)) return;
    try {
      await api(`services?id=eq.${service.id}&facility_id=eq.${activeFacilityId}`, session.access_token, { method: "DELETE" });
      await loadDashboard();
      await loadCatalog();
      message("Service মুছে ফেলা হয়েছে");
    } catch (err) {
      message("Service মুছতে পারিনি: " + err.message);
    }
  };

  const toggleService = async (service) => {
    try {
      await api(
        `services?id=eq.${service.id}&facility_id=eq.${activeFacilityId}`,
        session.access_token,
        { method: "PATCH", body: JSON.stringify({ is_active: !service.is_active }) }
      );
      await loadDashboard();
      await loadCatalog();
      message("Service আপডেট হয়েছে");
    } catch (err) {
      message(err.message);
    }
  };

  const activeDoctors = catalog.doctors.filter(d => d.available !== false);
  const activeServices = catalog.services.filter(s => s.is_active !== false);
  const selectedPublicFacility = publicFacilities.find(f => f.id === activeFacilityId) || null;
  const selectedDayOfWeek = form.date ? new Date(form.date + "T00:00:00Z").getUTCDay() : -1;
  const selectedSchedule = catalog.schedules.find(s => s.doctor_id === form.doctor_id && s.day_of_week === selectedDayOfWeek && s.is_open);
  const selectedDateClosed = catalog.closed_dates.some(row => row.doctor_id === form.doctor_id && row.closed_date === form.date);
  const availableSlots = (() => {
    if (!selectedSchedule || selectedDateClosed) return [];
    const toMinutes = value => { const parts = String(value).slice(0, 5).split(":").map(Number); return parts[0] * 60 + parts[1]; };
    const start = toMinutes(selectedSchedule.start_time);
    const end = toMinutes(selectedSchedule.end_time);
    const interval = Number(selectedSchedule.slot_duration_minutes);
    if (!interval || interval < 1 || end <= start) return [];
    const booked = new Set(catalog.booked_slots.filter(row => row.doctor_id === form.doctor_id).map(row => String(row.appointment_time).slice(0, 5)));
    const slots = [];
    for (let minute = start; minute < end; minute += interval) {
      const time = String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
      const isPastToday = form.date === today() && time <= dhakaTimeNow();
      if (!booked.has(time) && !isPastToday) slots.push(time);
    }
    return slots;
  })();
  const scheduleDays = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
  const scheduleKey = (doctorId, day) => doctorId + "_" + day;
  const currentScheduleDraft = (doctorId, day) => {
    const existing = data.schedules.find(row => row.doctor_id === doctorId && row.day_of_week === day);
    return scheduleDrafts[scheduleKey(doctorId, day)] || {
      is_open: existing?.is_open ?? false,
      start_time: String(existing?.start_time || "09:00").slice(0, 5),
      end_time: String(existing?.end_time || "14:00").slice(0, 5),
      slot_duration_minutes: existing?.slot_duration_minutes ?? 15
    };
  };
  const changeScheduleDraft = (doctorId, day, patch) => {
    setScheduleDrafts(old => ({ ...old, [scheduleKey(doctorId, day)]: { ...currentScheduleDraft(doctorId, day), ...patch } }));
  };
  const saveDoctorDaySchedule = async (doctor, day) => {
    const draft = currentScheduleDraft(doctor.id, day);
    if (draft.is_open && (!draft.start_time || !draft.end_time || draft.end_time <= draft.start_time || Number(draft.slot_duration_minutes) < 1)) {
      message("চেম্বারের সময় ও প্রতি রোগীর সময় সঠিকভাবে দিন"); return;
    }
    const existing = data.schedules.find(row => row.doctor_id === doctor.id && row.day_of_week === day);
    const payload = { facility_id: activeFacilityId, doctor_id: doctor.id, day_of_week: day, is_open: draft.is_open,
      start_time: draft.is_open ? draft.start_time : null, end_time: draft.is_open ? draft.end_time : null,
      slot_duration_minutes: Number(draft.slot_duration_minutes), updated_by: session.user.id };
    try {
      const savedRows = await api(
        existing ? "doctor_weekly_schedules?id=eq." + existing.id : "doctor_weekly_schedules",
        session.access_token,
        {
          method: existing ? "PATCH" : "POST",
          body: JSON.stringify(payload),
          headers: { Prefer: "return=representation" }
        }
      );
      const savedRow = Array.isArray(savedRows) ? savedRows[0] : savedRows;
      const nextRow = savedRow || { ...payload, ...(existing ? { id: existing.id } : {}) };
      setData(old => ({
        ...old,
        schedules: [...old.schedules.filter(row => !(row.doctor_id === doctor.id && row.day_of_week === day)), nextRow]
      }));
      setCatalog(old => ({
        ...old,
        schedules: [...old.schedules.filter(row => !(row.doctor_id === doctor.id && row.day_of_week === day)), nextRow]
      }));
      setScheduleDrafts(old => { const next = { ...old }; delete next[scheduleKey(doctor.id, day)]; return next; });
      message("ডাক্তারের সাপ্তাহিক শিডিউল সংরক্ষণ হয়েছে");
    } catch (err) { message("শিডিউল সংরক্ষণ হয়নি: " + err.message); }
  };
  const addDoctorClosedDate = async doctor => {
    const closed_date = closedDateDrafts[doctor.id];
    if (!closed_date) return message("বন্ধের তারিখ নির্বাচন করুন");
    if (data.closed_dates.some(row => row.doctor_id === doctor.id && row.closed_date === closed_date)) {
      return message("এই তারিখটি আগে থেকেই বন্ধ হিসেবে যোগ করা আছে");
    }
    try {
      const inserted = await api("doctor_closed_dates", session.access_token, {
        method: "POST",
        body: JSON.stringify({ facility_id: activeFacilityId, doctor_id: doctor.id, closed_date, created_by: session.user.id })
      });
      const insertedRow = Array.isArray(inserted) ? inserted[0] : inserted;
      const nextRow = insertedRow || { facility_id: activeFacilityId, doctor_id: doctor.id, closed_date };
      setData(old => ({ ...old, closed_dates: [...old.closed_dates, nextRow] }));
      setCatalog(old => ({ ...old, closed_dates: [...old.closed_dates, nextRow] }));
      setClosedDateDrafts(old => ({ ...old, [doctor.id]: "" }));
      message("ডাক্তারের চেম্বার বন্ধের তারিখ যোগ হয়েছে");
    } catch (err) { message("বন্ধের তারিখ যোগ হয়নি: " + err.message); }
  };
  const removeDoctorClosedDate = async row => {
    try {
      await api("doctor_closed_dates?id=eq." + row.id + "&facility_id=eq." + activeFacilityId, session.access_token, { method: "DELETE" });
      setData(old => ({ ...old, closed_dates: old.closed_dates.filter(item => item.id !== row.id) }));
      setCatalog(old => ({ ...old, closed_dates: old.closed_dates.filter(item => item.id !== row.id) }));
      message("বন্ধের তারিখ সরানো হয়েছে");
    } catch (err) { message("বন্ধের তারিখ সরানো যায়নি: " + err.message); }
  };

  const doctorName = (id) =>
    data.doctors.find(d => d.id === id)?.doctor_name || "ডাক্তার";

  const patientName = (id) =>
    data.patients.find(p => p.id === id)?.patient_name || "রোগী";

  const appointmentToken = (appointmentId) =>
    data.tokens.find(t => t.appointment_id === appointmentId)?.token_number ?? "-";

  const stats = [
    ["মোট Appointment", data.appointments.length],
    ["Waiting", data.appointments.filter(a => a.status === "confirmed").length],
    ["Serving", data.appointments.filter(a => a.status === "in_progress").length],
    ["Completed", data.appointments.filter(a => a.status === "completed").length]
  ];

  return (
    <div className="app-shell" style={css.page}>
      <div style={css.wrap}>
        <header className="app-header" style={{ ...css.card, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <BrandLogo />
          <div>
            <button style={css.button} onClick={() => setPage("booking")}>Booking Appointment</button>
            {session && doctorProfile && (
              <button style={css.button} onClick={() => setPage("doctor")}>Doctor Dashboard</button>
            )}
            {session && !doctorProfile && isPlatformOwner && (
              <button style={css.button} onClick={() => setPage("platform")}>Platform Owner{platformProfileRequests.length > 0 ? ` · ${platformProfileRequests.length} নতুন আবেদন` : ""}</button>
            )}
            {session && roleReady && !doctorProfile && !isPlatformOwner && (
              <button style={css.button} onClick={() => setPage("admin")}>Facilities</button>
            )}
            {!session && new URLSearchParams(window.location.search).get("staff") === "1" && (
              <button style={css.button} onClick={() => setPage("login")}>Staff Login</button>
            )}
          </div>
        </header>

        {bookingSuccessToast && page === "booking" && (
          <div className="booking-success-toast" role="status" aria-live="polite">
            <span className="booking-success-toast-icon">✓</span>
            <span>
              <strong>Booking Successful!</strong>
              <small>আপনার অ্যাপয়েন্টমেন্ট সফলভাবে বুক হয়েছে।</small>
            </span>
            <button type="button" aria-label="নোটিফিকেশন বন্ধ করুন" onClick={() => setBookingSuccessToast(false)}>×</button>
          </div>
        )}

        {notice && (
          <div style={{ ...css.card, borderLeft: "5px solid #2F6F6D", padding: 14 }}>
            {notice}
            <button style={{ ...css.button, float: "right", padding: "4px 10px" }} onClick={() => setNotice("")}>×</button>
          </div>
        )}

        {page === "booking" && (
          <section className="booking-card" style={css.card}>
            <h2 style={css.title}>Book Your Appointment</h2>
            <p style={css.muted}>আপনার তথ্য দিয়ে অ্যাপয়েন্টমেন্ট বুক করুন।</p>
            <label style={css.field}>প্রতিষ্ঠান নির্বাচন</label>
            <select style={css.input} value={activeFacilityId} onChange={e => { setActiveFacilityId(e.target.value); setForm({ ...form, service: "", doctor_id: "", time: "" }); }}>
              {publicFacilities.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            {selectedPublicFacility && (
              <div className="public-facility-brand" aria-label={selectedPublicFacility.name}>
                {selectedPublicFacility.logo_url && (
                  <img src={selectedPublicFacility.logo_url} alt={selectedPublicFacility.name} />
                )}
                <strong>{selectedPublicFacility.name}</strong>
              </div>
            )}
            {publicFacilities.length === 0 && <p style={css.muted}>এখন কোনো Approved ও Published Facility পাওয়া যায়নি।</p>}

            {bookingResult && (
              <div style={{ background: "#e4f2e9", padding: 16, borderRadius: 10, marginBottom: 18 }}>
                <h3>Booking Confirmed!</h3>
                <p>আপনার Booking সফল হয়েছে।</p>
                {bookingResult.token !== undefined && <h2>Token Number: {bookingResult.token}</h2>}
                {bookingResult.appointment_id && <p style={css.muted}>Booking ID: {bookingResult.appointment_id}</p>}
              </div>
            )}

            <form onSubmit={submitBooking}>
              <label style={css.field}>রোগীর নাম</label>
              <input style={css.input} required value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                placeholder="আপনার পূর্ণ নাম" />

              <label style={css.field}>মোবাইল নম্বর</label>
              <input
                style={{
                  ...css.input,
                  border: phoneError ? "2px solid #C84630" : css.input.border,
                  outline: phoneError ? "1px solid #C84630" : "none"
                }}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                required
                maxLength={11}
                pattern="01[3-9][0-9]{8}"
                title="বাংলাদেশি ১১ সংখ্যার নম্বর দিন: 01XXXXXXXXX"
                value={form.phone}
                aria-invalid={!!phoneError}
                aria-describedby="booking-phone-error"
                onBlur={() => setPhoneTouched(true)}
                onChange={e => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 11);
                  setForm({ ...form, phone: digits });
                  if (!phoneTouched) setPhoneTouched(true);
                }}
                placeholder="01XXXXXXXXX"
              />
              {phoneError && (
                <div id="booking-phone-error" role="alert" style={{ color: "#C84630", fontSize: 13, fontWeight: 600, margin: "-8px 0 14px" }}>
                  ⚠ {phoneError}
                </div>
              )}
              <div style={{ ...css.muted, margin: "-8px 0 14px" }}>বাংলাদেশি ১১ সংখ্যার নম্বর দিন। +880 বা 00880 লাগবে না।</div>

              <label style={css.field}>সেবা নির্বাচন করুন</label>
              <select style={css.input} required value={form.service}
                onChange={e => setForm({ ...form, service: e.target.value })}>
                <option value="">সেবা নির্বাচন করুন</option>
                {activeServices.map(s => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
              </select>

              <label style={css.field}>ডাক্তার নির্বাচন করুন</label>
              <select style={css.input} required value={form.doctor_id}
                onChange={e => setForm({ ...form, doctor_id: e.target.value, time: "" })}>
                <option value="">ডাক্তার নির্বাচন করুন</option>
                {activeDoctors.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.doctor_name}{d.specialty ? ` - ${d.specialty}` : ""}
                  </option>
                ))}
              </select>

              <label style={css.field}>অ্যাপয়েন্টমেন্টের তারিখ</label>
              <input style={css.input} type="date" required min={today()}
                value={form.date}
                onChange={e => setForm({ ...form, date: e.target.value, time: "" })} />

              <label style={css.field}>অ্যাপয়েন্টমেন্টের সময়</label>
              <select style={css.input} required value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} disabled={!form.doctor_id || !form.date || selectedDateClosed || !selectedSchedule}>
                <option value="">সময় নির্বাচন করুন</option>
                {availableSlots.map(slot => <option key={slot} value={slot}>{slot}</option>)}
              </select>
              {form.doctor_id && selectedDateClosed && <p role="status" style={{ ...css.muted, color: "#C84630" }}>এই তারিখে Facility Owner ডাক্তারের চেম্বার বন্ধ রেখেছেন। অন্য তারিখ নির্বাচন করুন।</p>}
              {form.doctor_id && !selectedDateClosed && !selectedSchedule && (
                <div role="status" style={{ background: "#fff3e8", border: "1px solid #e8c7a9", borderRadius: 9, padding: 12, margin: "-5px 0 14px", color: "#8b432e", fontSize: 13 }}>
                  <strong>এই দিনের সময় এখনো সেট করা হয়নি।</strong>
                  <div style={{ marginTop: 5 }}>Facility Admin: Dashboard → Doctor Schedule-এ গিয়ে {scheduleDays[selectedDayOfWeek]} দিনটি “খোলা” করে চেম্বারের শুরু/শেষ সময় ও প্রতি রোগীর সময় লিখে Save করুন। ডাক্তার Login করেও নিজের শিডিউল সেট করতে পারবেন। তারপর রোগী এখানে সময় দেখতে পাবেন।</div>
                </div>
              )}
              {form.doctor_id && selectedSchedule && !selectedDateClosed && availableSlots.length === 0 && <p role="status" style={{ ...css.muted, color: "#C84630" }}>এই তারিখে আর কোনো সময় খালি নেই। অন্য তারিখ নির্বাচন করুন।</p>}

              <button style={{ ...css.button, width: "100%", padding: 15 }} disabled={busy || !activeFacilityId || publicFacilities.length === 0}>
                {busy ? "Booking হচ্ছে..." : "Confirm Appointment"}
              </button>
            </form>
          </section>
        )}

        {page === "register" && (
          <section style={{ ...css.card, maxWidth: 560, margin: "25px auto" }}>
            <h2 style={css.title}>Hospital / Clinic Registration</h2>
            <p style={css.muted}>প্রথমে Admin Login করুন, তারপর আপনার প্রতিষ্ঠানের তথ্য জমা দিন।</p>
            {!session ? (
              <button style={css.button} onClick={() => setPage("login")}>Admin Login করে Registration করুন</button>
            ) : (
              <form onSubmit={registerFacility}>
                <label style={css.field}>প্রতিষ্ঠানের নাম</label>
                <input style={css.input} required maxLength={120} value={registration.name}
                  onChange={e => setRegistration({ ...registration, name: e.target.value })}
                  placeholder="Hospital / Clinic name" />
                <label style={css.field}>প্রতিষ্ঠানের ধরন</label>
                <select style={css.input} value={registration.facility_type}
                  onChange={e => setRegistration({ ...registration, facility_type: e.target.value })}>
                  <option value="clinic">Clinic</option>
                  <option value="dental">Dental</option>
                  <option value="pathology">Pathology</option>
                </select>
                <button style={css.button} disabled={busy}>Registration জমা দিন</button>
              </form>
            )}
          </section>
        )}

        {page === "pending" && session && (
          <section style={css.card}>
            <h2 style={css.title}>আপনার Registration Pending</h2>
            <p>Platform Owner অনুমোদন না দেওয়া পর্যন্ত Facility Admin Dashboard চালু হবে না।</p>
            {facilities.map(f => <p key={f.id}><strong>{f.name}</strong> — {f.is_approved ? "Approved" : "Pending"}</p>)}
            <button style={css.button} onClick={() => setPage("register")}>আরেকটি Facility যোগ করুন</button>
            <button style={css.red} onClick={logout}>Logout</button>
          </section>
        )}

        {page === "platform" && session && isPlatformOwner && (
          <section style={css.card}>
            <h2 style={css.title}>Platform Owner Dashboard</h2>
            <p style={css.muted}>সব Facility ও Doctor-এর তথ্য এবং Approval Status শুধু দেখতে পারবেন। Doctor Approve বা Suspend করার ক্ষমতা Facility Owner-এর।</p>
            <h3>Facility Management</h3>
            {facilities.map(f => (
              <div key={f.id} style={{ padding: 14, borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <strong>{f.name}</strong>
                  <div style={css.muted}>{f.is_approved ? "Approved" : "Pending"} · {f.is_published ? "Published" : "Unpublished"}</div>
                </div>
                <div>
                  {!f.is_approved && <button style={css.button} onClick={() => approveFacility(f)}>Approve & Publish</button>}
                  {f.is_approved && <span style={css.muted}>Facility Owner-এর Dashboard থেকে পরিচালিত হবে</span>}
                </div>
              </div>
            ))}
            <section className="platform-profile-approvals">
              <div className="platform-profile-approvals-head">
                <div><h3>প্রতিষ্ঠানের তথ্য পরিবর্তনের আবেদন</h3><p>প্রতিষ্ঠানের নাম, মালিক, লাইসেন্স ও লোগো পরিবর্তনের আবেদন যাচাই করুন।</p></div>
                <span className="platform-pending-count">{platformProfileRequests.length} Pending</span>
              </div>
              {platformProfileRequests.length === 0 ? <p className="facility-profile-help">নতুন কোনো Profile পরিবর্তনের আবেদন নেই।</p> : platformProfileRequests.map(request => {
                const facility = facilities.find(f => f.id === request.facility_id);
                return <article key={request.id} className="platform-profile-request">
                  <div className="platform-profile-request-title"><strong>{facility?.name || "প্রতিষ্ঠান"}</strong><small>আবেদন: {new Date(request.created_at).toLocaleString("bn-BD")}</small></div>
                  <div className="platform-profile-diff">
                    <div><span>প্রস্তাবিত প্রতিষ্ঠানের নাম</span><strong>{request.proposed_name}</strong></div>
                    <div><span>মালিকের নাম</span><strong>{request.proposed_owner_name || "—"}</strong></div>
                    <div><span>লাইসেন্স নম্বর · গোপন</span><strong>{request.proposed_license_number || "—"}</strong></div>
                    <div><span>লোগো</span>{platformLogoUrls[request.id] ? <img src={platformLogoUrls[request.id]} alt="প্রস্তাবিত প্রতিষ্ঠানের লোগো" onError={() => setPlatformLogoErrors(old => ({ ...old, [request.id]: "ছবিটি লোড হয়নি—লোগো ফাইল বা অনুমতি পরীক্ষা প্রয়োজন" }))} style={{ width: 112, height: 112, objectFit: "contain", background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 7 }} /> : <strong>{request.proposed_logo_path ? (platformLogoErrors[request.id] || "লোগো লোড হচ্ছে") : "পরিবর্তন নেই"}</strong>}</div>
                  </div>
                  <div className="platform-profile-actions">
                    <button type="button" disabled={busy} onClick={() => reviewFacilityProfileRequest(request,"approved")}>Approve · অনুমোদন</button>
                    <button type="button" disabled={busy} onClick={() => reviewFacilityProfileRequest(request,"rejected")}>Reject · প্রত্যাখ্যান</button>
                  </div>
                </article>;
              })}
            </section>
            <h3 style={{ marginTop: 24 }}>Doctor Information (View Only)</h3>
            <p style={css.muted}>Platform Owner সব প্রতিষ্ঠানের Doctor-এর তথ্য ও Approval Status শুধু দেখতে পারবেন। Doctor Approve বা Suspend করবেন সংশ্লিষ্ট Facility Owner/Admin।</p>
            {platformDoctors.length === 0 && <p style={css.muted}>এখনো কোনো Doctor পাওয়া যায়নি।</p>}
            {platformDoctors.map(d => (
              <div key={d.id} style={{ padding: 12, borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <div>
                  <strong>{d.doctor_name}</strong>
                  <div style={css.muted}>{d.facilities?.name || "Facility"} · {d.specialty || "Doctor"}</div>
                  <div style={{ ...css.muted, color: d.doctor_access_status === "approved" ? "#166534" : d.doctor_access_status === "suspended" ? "#C84630" : "#9A6700", fontWeight: 700 }}>
                    {d.doctor_access_status === "approved" ? "Approved" : d.doctor_access_status === "suspended" ? "Suspended" : "Pending Approval"}
                  </div>
                </div>

              </div>
            ))}
            <button style={css.red} onClick={logout}>Logout</button>
          </section>
        )}

        {page === "reset-password" && recoveryToken && (
          <section style={{ ...css.card, maxWidth: 450, margin: "30px auto" }}>
            <h2 style={css.title}>নতুন Password সেট করুন</h2>
            <p style={css.muted}>Doctor Account-এর জন্য নতুন Password দিন। কমপক্ষে ৮ অক্ষর ব্যবহার করুন।</p>
            <form onSubmit={saveNewPassword}>
              <label style={css.field}>নতুন Password</label>
              <input style={css.input} type="password" required minLength={8} autoComplete="new-password" value={newPassword}
                onChange={e => setNewPassword(e.target.value)} placeholder="নতুন Password" />
              <button style={{ ...css.button, width: "100%" }} disabled={busy}>{busy ? "অপেক্ষা করুন..." : "নতুন Password সংরক্ষণ করুন"}</button>
            </form>
          </section>
        )}

        {page === "login" && (
          <section style={{ ...css.card, maxWidth: 450, margin: "30px auto" }}>
            <h2 style={css.title}>{authMode === "signup" ? "Facility Admin Account তৈরি করুন" : loginEntryRole === "owner" ? "Platform Owner Login" : loginEntryRole === "facility" ? "Facility Owner Login" : loginEntryRole === "doctor" ? "Doctor Login" : "Staff Login"}</h2>
            <p style={css.muted}>{authMode === "signup" ? "প্রথমে account তৈরি করুন, তারপর প্রতিষ্ঠানের তথ্য জমা দিন।" : "নিজের Email ও Password দিন। Account-এর আসল Role যাচাই করে সঠিক Dashboard খুলবে।"}</p>
            <form onSubmit={authMode === "signup" ? signup : login}>
              <label style={css.field}>Email</label>
              <input style={css.input} type="email" required value={email}
                onChange={e => setEmail(e.target.value)} placeholder="Admin email" />
              <label style={css.field}>Password</label>
              <input style={css.input} type="password" required minLength={6} value={password}
                onChange={e => setPassword(e.target.value)} placeholder="Password (কমপক্ষে ৬ অক্ষর)" />
              <button style={{ ...css.button, width: "100%" }} disabled={busy}>
                {busy ? "অপেক্ষা করুন..." : authMode === "signup" ? "Create Account" : "Login"}
              </button>
            </form>
            {authMode === "login" && <button type="button" style={{ ...css.button, width: "100%", background: "#C84630" }} disabled={busy} onClick={requestPasswordReset}>Forgot Password? Email-এ Reset Link পাঠান</button>}
            {(loginEntryRole === "" || loginEntryRole === "facility") && (
              <button style={{ ...css.button, width: "100%", background: "#687572" }} onClick={() => setAuthMode(authMode === "signup" ? "login" : "signup")}>
                {authMode === "signup" ? "আগে Account আছে? Login করুন" : "নতুন Facility Owner? Sign Up করুন"}
              </button>
            )}
          </section>
        )}

        {page === "doctor-pending" && doctorProfile && (
          <section style={css.card}>
            <h2 style={css.title}>Doctor Approval Pending</h2>
            <strong>{doctorProfile.doctor_name}</strong>
            <p>আপনার Login Account যুক্ত হয়েছে। Facility Owner/Admin অনুমোদন না দেওয়া পর্যন্ত Doctor Dashboard, Schedule ও Patient Information ব্যবহার করা যাবে না।</p>
            <div style={{ ...css.muted, fontWeight: 700 }}>Status: {doctorProfile.doctor_access_status === "suspended" ? "Suspended" : "Pending Approval"}</div>
            <button style={css.red} onClick={logout}>Logout</button>
          </section>
        )}

        {page === "doctor" && doctorProfile && (
          <section style={css.card}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <div><h2 style={css.title}>Doctor Dashboard</h2><strong>{doctorProfile.doctor_name}</strong><div style={css.muted}>{doctorProfile.specialty || "Doctor"}</div></div>
              <button style={css.red} onClick={logout}>Logout</button>
            </div>
            <h3>আমার সাপ্তাহিক চেম্বার শিডিউল</h3>
            <p style={css.muted}>আপনার নিয়মিত কর্মদিবস, চেম্বারের সময় এবং প্রতি রোগীর সময় নির্ধারণ করুন।</p>
            {scheduleDays.map((dayName, day) => {
              const draft = currentScheduleDraft(doctorProfile.id, day);
              return <div key={day} style={{ display: "grid", gridTemplateColumns: "minmax(70px,1fr) auto minmax(90px,1fr) minmax(90px,1fr) minmax(70px,1fr) auto", gap: 7, alignItems: "center", padding: "9px 0", borderBottom: "1px solid #eee" }}>
                <strong style={{ fontSize: 13 }}>{dayName}</strong>
                <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" checked={draft.is_open} onChange={e => changeScheduleDraft(doctorProfile.id, day, { is_open: e.target.checked })} /> খোলা</label>
                <input type="time" aria-label={dayName + " শুরু"} style={{ ...css.input, margin: 0, padding: 7 }} value={draft.start_time} disabled={!draft.is_open} onChange={e => changeScheduleDraft(doctorProfile.id, day, { start_time: e.target.value })} />
                <input type="time" aria-label={dayName + " শেষ"} style={{ ...css.input, margin: 0, padding: 7 }} value={draft.end_time} disabled={!draft.is_open} onChange={e => changeScheduleDraft(doctorProfile.id, day, { end_time: e.target.value })} />
                <input type="number" min="1" aria-label="প্রতি রোগীর মিনিট" style={{ ...css.input, margin: 0, padding: 7 }} value={draft.slot_duration_minutes} onChange={e => changeScheduleDraft(doctorProfile.id, day, { slot_duration_minutes: e.target.value })} />
                <button type="button" style={{ ...css.button, margin: 0, padding: "8px 10px" }} onClick={() => saveDoctorDaySchedule(doctorProfile, day)}>Save</button>
              </div>;
            })}
            <h3 style={{ marginTop: 24 }}>আমার Appointment</h3>
            {data.appointments.map(appointment => (
              <div key={appointment.id} style={{ borderTop: "1px solid #eee", padding: "12px 0", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <div><strong>{patientName(appointment.patient_id)}</strong><div style={css.muted}>{data.patients.find(p => p.id === appointment.patient_id)?.phone || ""} · {appointment.service_name}</div><div style={css.muted}>{appointment.appointment_date} {appointment.appointment_time ? String(appointment.appointment_time).slice(0, 5) : ""} · Token {appointmentToken(appointment.id)}</div></div>
                {appointment.status === "completed" ? <span className="status-pill good">Completed</span> : appointment.status === "cancelled" ? <span className="status-pill off">Cancelled</span> : <button type="button" style={css.button} onClick={() => completeDoctorAppointment(appointment.id)}>রোগী দেখা সম্পন্ন</button>}
              </div>
            ))}
            {data.appointments.length === 0 && <p style={css.muted}>এখনো কোনো Appointment নেই।</p>}
          </section>
        )}
        {page === "admin" && session && !isPlatformOwner && !doctorProfile && (
          <section>
            <div style={{ ...css.card, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
              <div>
                <h2 style={css.title}>Facilities Dashboard</h2>
                <div style={css.muted}>{facilities.find(f => f.id === activeFacilityId)?.name || "Facility"} · {today()}</div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                {facilities.filter(f => f.is_approved).length > 1 && (
                  <select aria-label="Facility নির্বাচন" style={{ ...css.input, width: "auto", minWidth: 180, margin: 4 }} value={activeFacilityId} onChange={e => { setData({ appointments: [], doctors: [], services: [], tokens: [], patients: [], schedules: [], closed_dates: [] }); setActiveFacilityId(e.target.value); }}>
                    {facilities.filter(f => f.is_approved).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                )}
                <button style={css.button} onClick={loadDashboard}>Refresh</button>
                <button style={css.red} onClick={logout}>Logout</button>
              </div>
            </div>

            {(() => {
              const facility = facilities.find(f => f.id === activeFacilityId);
              if (!facility) return null;
              const facilityType = ({ clinic: "Clinic / ক্লিনিক", dental: "Dental / ডেন্টাল", pathology: "Pathology / প্যাথলজি" })[facility.facility_type] || facility.facility_type || "—";
              return (
                <>
                  <section className="facility-profile-card" aria-label="Facility profile">
                    <div className="facility-profile-top">
                      {facilityLogoUrl ? <img className="facility-profile-logo" src={facilityLogoUrl} alt="প্রতিষ্ঠানের লোগো" /> : <div className="facility-profile-mark" aria-hidden="true">{(facility.name || "F").trim().charAt(0).toUpperCase()}</div>}
                      <div className="facility-profile-heading">
                        <span className="facility-profile-kicker">FACILITY PROFILE</span>
                        <h2>{facility.name || "আপনার প্রতিষ্ঠান"}</h2>
                        <p>{facilityType}</p>
                      </div>
                    </div>
                    <div className="facility-profile-status">
                      <span className={facility.is_approved ? "facility-status approved" : "facility-status pending"}><span className="facility-status-dot" />{facility.is_approved ? "Approved · অনুমোদিত" : "Pending · অনুমোদনের অপেক্ষায়"}</span>
                      <span className={facility.is_published ? "facility-status published" : "facility-status unpublished"}><span className="facility-status-dot" />{facility.is_published ? "Published · প্রকাশিত" : "Unpublished · অপ্রকাশিত"}</span>
                    </div>
                    <div className="facility-profile-id"><span>Facility ID</span><strong>{facility.id}</strong></div>
                  </section>
                  <section className="facility-profile-editor">
                    <h3>প্রতিষ্ঠানের পরিচিতি সম্পাদনা</h3>
                    <p className="facility-profile-help">নাম, মালিকের নাম, লাইসেন্স বা লোগো পরিবর্তন করলে Platform Owner-এর অনুমোদন লাগবে। অনুমোদনের আগে বর্তমান তথ্যই কার্যকর থাকবে।</p>
                    {profileRequest && (
                      <div className="facility-request-pending" role="status" style={{ borderLeft: profileRequest.status === "approved" ? "4px solid #16834a" : profileRequest.status === "rejected" ? "4px solid #C84630" : "4px solid #B7791F" }}>
                        <strong>{profileRequest.status === "approved" ? "আপনার আবেদন অনুমোদিত হয়েছে" : profileRequest.status === "rejected" ? "আপনার আবেদন প্রত্যাখ্যান করা হয়েছে" : "আপনার আবেদন পর্যালোচনার অপেক্ষায়"}</strong>
                        <p>প্রস্তাবিত নাম: <b>{profileRequest.proposed_name}</b></p>
                        <p>মালিকের নাম: <b>{profileRequest.proposed_owner_name || "—"}</b></p>
                        <p>লাইসেন্স: <b>{profileRequest.proposed_license_number || "—"}</b></p>
                        {profileRequest.reviewed_at && <small>সিদ্ধান্তের সময়: {new Date(profileRequest.reviewed_at).toLocaleString("bn-BD")}</small>}
                        {profileRequest.review_note && <p style={{ marginTop: 8 }}><b>{profileRequest.status === "rejected" ? "প্রত্যাখ্যানের কারণ:" : "Platform Owner-এর মন্তব্য:"}</b> {profileRequest.review_note}</p>}
                        {profileRequest.status === "pending" && <small>আবেদন জমার পর থেকে পরিবর্তনগুলো অনুমোদনের অপেক্ষায় আছে।</small>}
                      </div>
                    )}
                    {profileRequest?.status !== "pending" && (
                      <form onSubmit={submitFacilityProfileChange} className="facility-profile-form">
                        <label>প্রতিষ্ঠানের নাম</label>
                        <input required maxLength={120} value={profileDraft.name} onChange={e => setProfileDraft(old => ({ ...old, name: e.target.value }))} placeholder="প্রতিষ্ঠানের সম্পূর্ণ নাম" />
                        <label>প্রতিষ্ঠানের মালিকের নাম</label>
                        <input maxLength={120} value={profileDraft.owner_name} onChange={e => setProfileDraft(old => ({ ...old, owner_name: e.target.value }))} placeholder="মালিকের পূর্ণ নাম" />
                        <label>প্রতিষ্ঠানের লাইসেন্স নম্বর</label>
                        <input maxLength={80} value={profileDraft.license_number} onChange={e => setProfileDraft(old => ({ ...old, license_number: e.target.value }))} placeholder="লাইসেন্স নম্বর (শুধু অনুমোদিত ব্যক্তিরা দেখবেন)" />
                        <label>প্রতিষ্ঠানের লোগো (PNG, JPG বা WebP · সর্বোচ্চ 2 MB)</label>
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setProfileLogoFile(e.target.files?.[0] || null)} />
                        {profileLogoFile && <small>নতুন লোগো নির্বাচিত: {profileLogoFile.name}</small>}
                        <button type="submit" disabled={busy}>{busy ? "জমা হচ্ছে..." : "পরিবর্তনের জন্য অনুমোদন পাঠান"}</button>
                      </form>
                    )}
                  </section>
                </>
              );
            })()}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 12, marginBottom: 16 }}>
              {stats.map(([label, value]) => (
                <div key={label} style={css.card}>
                  <div style={css.muted}>{label}</div>
                  <h2 style={{ color: "#2F6F6D", margin: "8px 0" }}>{value}</h2>
                </div>
              ))}
            </div>

            <div style={{ ...css.card, display: "flex", flexWrap: "wrap", gap: 5 }}>
              {[
                ["queue", "Token Queue"],
                ["appointments", "Appointments"],
                ["doctors", "Doctor Management"],
                ["schedule", "Doctor Schedule"],
                ["services", "Services"]
              ].map(([value, label]) => (
                <button key={value}
                  style={{ ...css.button, background: tab === value ? "#C84630" : "#2F6F6D" }}
                  onClick={() => setTab(value)}>{label}</button>
              ))}
            </div>

            {tab === "queue" && (
              <div style={css.card}>
                <h2 style={css.title}>আজকের Doctor-wise Token Queue</h2>
                {data.doctors.map(doctor => {
                  const tokens = data.tokens
                    .filter(t => t.doctor_id === doctor.id)
                    .map(t => ({
                      token: t,
                      appointment: data.appointments.find(a => a.id === t.appointment_id)
                    }))
                    .filter(x => x.appointment)
                    .sort((a, b) => a.token.token_number - b.token.token_number);

                  const serving = tokens.find(x => x.appointment.status === "in_progress");
                  const waiting = tokens.filter(x => x.appointment.status === "confirmed");

                  return (
                    <div key={doctor.id} style={{ border: "1px solid #e5e1d7", borderRadius: 12, padding: 15, marginBottom: 14 }}>
                      <h3 style={{ margin: "0 0 5px" }}>{doctor.doctor_name}</h3>
                      <p style={css.muted}>{doctor.specialty} · {doctor.available ? "Available" : "Unavailable"}</p>

                      <div style={{ background: "#e8f1eb", padding: 12, borderRadius: 9, marginBottom: 10 }}>
                        <strong>Now Serving: </strong>
                        {serving
                          ? `Token ${serving.token.token_number} · ${patientName(serving.appointment.patient_id)}`
                          : "কোনো রোগী নেই"}
                      </div>

                      <p><strong>Waiting: </strong>{waiting.length} জন</p>
                      {waiting.map(x => (
                        <div key={x.token.id} style={{ padding: 7, borderBottom: "1px solid #eee" }}>
                          Token {x.token.token_number} — {patientName(x.appointment.patient_id)}
                        </div>
                      ))}

                      <div style={{ marginTop: 12 }}>
                        <button style={css.button} onClick={() => callNext(doctor.id)}
                          disabled={!doctor.available || !!serving || waiting.length === 0}>
                          Call Next
                        </button>
                        <button style={css.red} onClick={() => completePatient(doctor.id)} disabled={!serving}>
                          Complete Patient
                        </button>
                      </div>
                    </div>
                  );
                })}
                {data.doctors.length === 0 && <p>কোনো ডাক্তার পাওয়া যায়নি।</p>}
              </div>
            )}

            {tab === "appointments" && (
              <div style={css.card}>
                <h2 style={css.title}>All Appointments</h2>
                <div style={{ overflowX: "auto" }}>
                  <table style={css.table}>
                    <thead><tr>
                      {["Patient", "Phone", "Service", "Doctor", "Date", "Time", "Token", "Status"].map(x =>
                        <th key={x} style={css.cell}>{x}</th>
                      )}
                    </tr></thead>
                    <tbody>
                      {data.appointments.map(a => (
                        <tr key={a.id}>
                          <td style={css.cell}>{patientName(a.patient_id)}</td>
                          <td style={css.cell}>{data.patients.find(p => p.id === a.patient_id)?.phone || "-"}</td>
                          <td style={css.cell}>{a.service_name}</td>
                          <td style={css.cell}>{doctorName(a.doctor_id)}</td>
                          <td style={css.cell}>{a.appointment_date}</td>
                          <td style={css.cell}>{a.appointment_time ? String(a.appointment_time).slice(0, 5) : "—"}</td>
                          <td style={css.cell}>{appointmentToken(a.id)}</td>
                          <td style={css.cell}>
                            <select style={{ padding: 7, borderRadius: 6 }}
                              value={a.status}
                              onChange={e => updateAppointment(a.id, e.target.value)}>
                              <option value="pending">Pending</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="completed">Completed</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.appointments.length === 0 && <p>এখনো কোনো Appointment নেই।</p>}
              </div>
            )}

            {tab === "doctors" && (
              <div style={css.card}>
                <h2 style={css.title}>Facilities · Doctor Management</h2>
                <form onSubmit={addDoctor}>
                  <label style={css.field}>ডাক্তারের নাম</label>
                  <input style={css.input} required value={doctorForm.doctor_name}
                    onChange={e => setDoctorForm({ ...doctorForm, doctor_name: e.target.value })}
                    placeholder="Doctor name" />
                  <label style={css.field}>Specialty</label>
                  <input style={css.input} value={doctorForm.specialty}
                    onChange={e => setDoctorForm({ ...doctorForm, specialty: e.target.value })}
                    placeholder="General Medicine" />
                  <button style={css.button} disabled={busy}>{editingDoctorId ? "Save Doctor" : "Add Doctor"}</button>
                  {editingDoctorId && <button type="button" style={{ ...css.button, background: "#687572" }} onClick={() => { setEditingDoctorId(null); setDoctorForm({ doctor_name: "", specialty: "" }); }}>Cancel Edit</button>}
                </form>

                <hr style={{ border: 0, borderTop: "1px solid #eee", margin: "20px 0" }} />
                {data.doctors.map(d => (
                  <div key={d.id} style={{ padding: 12, borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <div><strong>{d.doctor_name}</strong><div style={css.muted}>{d.specialty}</div><div style={{ ...css.muted, color: d.doctor_access_status === "approved" ? "#166534" : d.doctor_access_status === "suspended" ? "#C84630" : "#9A6700", fontWeight: 700 }}>Doctor Access: {d.doctor_access_status === "approved" ? "Approved" : d.doctor_access_status === "suspended" ? "Suspended" : "Pending Approval"}</div></div>
                    <div>
                      <button style={css.button} onClick={() => setDoctorAuthorization(d, d.doctor_access_status === "approved" ? "suspended" : "approved")}>{d.doctor_access_status === "approved" ? "Suspend Access" : "Approve Doctor"}</button>
                       <button style={css.button} onClick={() => editDoctor(d)}>Edit</button>
                      <button style={d.available ? css.button : css.red} onClick={() => toggleDoctor(d)}>
                        {d.available ? "Available" : "Unavailable"}
                      </button>
                      <button style={css.red} onClick={() => deleteDoctor(d)}>Delete</button>
                    </div>
                    <div style={{ flexBasis: "100%", display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                      <input type="email" placeholder="ডাক্তারের Login Email" style={{ ...css.input, flex: 1, minWidth: 180, margin: 0 }} value={doctorEmailDrafts[d.id] || ""} onChange={e => setDoctorEmailDrafts(old => ({ ...old, [d.id]: e.target.value }))} />
                      <button type="button" style={css.button} onClick={() => linkDoctorAccount(d)}>{d.auth_user_id ? "Login Account Update" : "Doctor Login Invite"}</button>
                      {doctorInviteToast?.doctorId === d.id && (
                        <div role="status" aria-live="polite" style={{ flexBasis: "100%", display: "flex", alignItems: "center", gap: 10, background: "#166534", color: "#FFFFFF", border: "2px solid #14532D", borderRadius: 10, padding: "12px 14px", fontSize: 14, lineHeight: 1.5, fontWeight: 700, marginTop: 8, boxShadow: "0 4px 12px rgba(20,83,45,0.22)" }}>
                          <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, width: 26, height: 26, borderRadius: "50%", background: "#FFFFFF", color: "#166534", fontSize: 18, fontWeight: 900 }}>✓</span>
                          <span>{doctorInviteToast.invited ? "Invitation sent" : "Login account linked"} — {doctorInviteToast.email}. {doctorInviteToast.invited ? "Check Inbox / Spam." : "Ready to login."}</span>
                          <button type="button" aria-label="Close invitation status" onClick={() => setDoctorInviteToast(null)} style={{ marginLeft: "auto", border: 0, background: "transparent", color: "#FFFFFF", fontSize: 22, lineHeight: 1, padding: "0 3px", cursor: "pointer", fontWeight: 700 }}>×</button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === "schedule" && (
              <div style={css.card}>
                <h2 style={css.title}>Doctor Duty & Appointment Schedule</h2>
                <p style={css.muted}>ডাক্তার কর্মদিবস ও চেম্বারের সময় নির্ধারণ করবেন। Facility Owner যেকোনো দিন বন্ধ ঘোষণা করতে পারবেন।</p>
                {data.doctors.map(doctor => (
                  <section key={doctor.id} style={{ border: "1px solid #e5e1d7", borderRadius: 12, padding: 14, marginBottom: 16 }}>
                    <h3 style={{ marginTop: 0 }}>{doctor.doctor_name}</h3>
                    {scheduleDays.map((dayName, day) => {
                      const draft = currentScheduleDraft(doctor.id, day);
                      return (
                        <div key={day} style={{ display: "grid", gridTemplateColumns: "minmax(72px,1fr) repeat(3,minmax(70px,1fr)) auto", gap: 7, alignItems: "center", padding: "9px 0", borderBottom: "1px solid #eee" }}>
                          <strong style={{ fontSize: 13 }}>{dayName}</strong>
                          <label style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" checked={draft.is_open} onChange={e => changeScheduleDraft(doctor.id, day, { is_open: e.target.checked })} /> খোলা</label>
                          <input aria-label={dayName + " শুরু"} type="time" style={{ ...css.input, margin: 0, padding: 7, fontSize: 12 }} value={draft.start_time} disabled={!draft.is_open} onChange={e => changeScheduleDraft(doctor.id, day, { start_time: e.target.value })} />
                          <input aria-label={dayName + " শেষ"} type="time" style={{ ...css.input, margin: 0, padding: 7, fontSize: 12 }} value={draft.end_time} disabled={!draft.is_open} onChange={e => changeScheduleDraft(doctor.id, day, { end_time: e.target.value })} />
                          <div style={{ display: "flex", gap: 5, alignItems: "center" }}><input aria-label="প্রতি রোগীর মিনিট" type="number" min="1" style={{ ...css.input, width: 66, margin: 0, padding: 7 }} value={draft.slot_duration_minutes} onChange={e => changeScheduleDraft(doctor.id, day, { slot_duration_minutes: e.target.value })} /><button type="button" style={{ ...css.button, margin: 0, padding: "8px 10px" }} onClick={() => saveDoctorDaySchedule(doctor, day)}>Save</button></div>
                        </div>
                      );
                    })}
                    <div style={{ marginTop: 14, paddingTop: 10, borderTop: "1px solid #eee" }}>
                      <strong>নির্দিষ্ট তারিখে চেম্বার বন্ধ</strong>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}><input type="date" min={today()} style={{ ...css.input, flex: 1, minWidth: 150, margin: 0 }} value={closedDateDrafts[doctor.id] || ""} onChange={e => setClosedDateDrafts(old => ({ ...old, [doctor.id]: e.target.value }))} /><button type="button" style={css.red} onClick={() => addDoctorClosedDate(doctor)}>বন্ধ দিন যোগ করুন</button></div>
                      {data.closed_dates.filter(row => row.doctor_id === doctor.id).map(row => <div key={row.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0" }}><span>{row.closed_date}</span><button type="button" style={{ ...css.red, padding: "6px 10px" }} onClick={() => removeDoctorClosedDate(row)}>Remove</button></div>)}
                    </div>
                  </section>
                ))}
                {data.doctors.length === 0 && <p>আগে Doctor যোগ করুন।</p>}
              </div>
            )}
            {tab === "services" && (
              <div style={css.card}>
                <h2 style={css.title}>Service Management</h2>
                <form onSubmit={addService}>
                  <label style={css.field}>Service Name</label>
                  <input style={css.input} required value={serviceForm.name}
                    onChange={e => setServiceForm({ ...serviceForm, name: e.target.value })}
                    placeholder="যেমন: Orthopedic Specialist" />
                  <label style={css.field}>Category</label>
                  <input style={css.input} value={serviceForm.category}
                    onChange={e => setServiceForm({ ...serviceForm, category: e.target.value })}
                    placeholder="general" />
                  <label style={css.field}>Price</label>
                  <input style={css.input} type="number" min="0" value={serviceForm.price}
                    onChange={e => setServiceForm({ ...serviceForm, price: e.target.value })}
                    placeholder="0" />
                  <button style={css.button} disabled={busy}>{editingServiceId ? "Save Service" : "Add Service"}</button>
                  {editingServiceId && <button type="button" style={{ ...css.button, background: "#687572" }} onClick={() => { setEditingServiceId(null); setServiceForm({ name: "", category: "general", price: "" }); }}>Cancel Edit</button>}
                </form>

                <hr style={{ border: 0, borderTop: "1px solid #eee", margin: "20px 0" }} />
                {data.services.map(s => (
                  <div key={s.id} style={{ padding: 12, borderBottom: "1px solid #eee", display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <strong>{s.name}</strong>
                      <div style={css.muted}>{s.category} · ৳{s.price || 0}</div>
                    </div>
                    <div>
                      <button style={css.button} onClick={() => editService(s)}>Edit</button>
                      <button style={s.is_active ? css.button : css.red} onClick={() => toggleService(s)}>
                        {s.is_active ? "Active" : "Inactive"}
                      </button>
                      <button style={css.red} onClick={() => deleteService(s)}>Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {page === "admin" && !session && (
          <div style={css.card}>
            Admin session পাওয়া যায়নি। <button style={css.button} onClick={() => setPage("login")}>Login করুন</button>
          </div>
        )}

        <footer style={{ textAlign: "center", padding: 20, ...css.muted }}>
          © {new Date().getFullYear()} MediToken · Smart Healthcare Platform
        </footer>
      </div>
    </div>
  );
}

export default App;
