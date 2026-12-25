import React, { useState, useEffect, useCallback } from "react";
import "./style.css";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const FACILITY_ID = "1d869664-9b68-439f-be79-fe01f5400ec1";
const SESSION_KEY = "meditoken_admin_session";

function getLocalDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

let refreshPromise = null;

async function refreshSession(currentSession) {
  if (!currentSession?.refresh_token) throw new Error("Session শেষ হয়েছে। আবার Login করুন।");
  if (!refreshPromise) {
    refreshPromise = fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: currentSession.refresh_token }),
    }).then(async response => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error_description || result.msg || "Session Refresh করা যায়নি।");
      return { access_token: result.access_token, refresh_token: result.refresh_token, user: result.user || currentSession.user };
    }).finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

async function api(table, session, options = {}, onSession) {
  async function request(activeSession) {
    return fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
      ...options,
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${activeSession.access_token}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  }

  let response = await request(session);
  if (response.status === 401 && session?.refresh_token) {
    const updated = await refreshSession(session);
    localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
    onSession?.(updated);b
    response = await request(updated);
  }
  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Database error ${response.status}: ${details}`);
  }
  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// PUBLIC BOOKING
function BookingPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState("");
  const [services, setServices] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [bookingResult, setBookingResult] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const url = new URL(`${SUPABASE_URL}/functions/v1/booking`);
        url.searchParams.set("facility_id", FACILITY_ID);
        const response = await fetch(url, { headers: { apikey: ANON_KEY } });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || "তথ্য লোড করা যায়নি।");
        if (active) {
          setServices(result.services || []);
          setDoctors(result.doctors || []);
        }
      } catch (error) {
        if (active) setMessage(error.message);
      } finally {
        if (active) setDataLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  async function book(e) {
    e.preventDefault();
    setMessage("");
    setBookingResult(null);
    if (!name.trim() || !phone.trim() || !service || !doctorId || !date) {
      setMessage("সব তথ্য পূরণ করুন।");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: ANON_KEY },
        body: JSON.stringify({
          facility_id: FACILITY_ID, name: name.trim(), phone: phone.trim(),
          service, doctor_id: doctorId, date,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "বুকিং করা যায়নি।");
      const selectedDoctor = doctors.find(d => d.id === doctorId);
      setBookingResult({
        token: result.token, doctor: selectedDoctor?.doctor_name || "নির্ধারিত ডাক্তার",
        date, service,
      });
      setMessage("আপনার বুকিং সফল হয়েছে!");
      setName(""); setPhone(""); setService(""); setDoctorId(""); setDate("");
    } catch (error) {
      setMessage(error.message || "আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="booking-page">
      <div className="booking-card">
        <h1>MediToken</h1>
        <h2>Book Your Appointment</h2>
        <p>সহজেই আপনার অ্যাপয়েন্টমেন্ট বুক করুন।</p>
        <form onSubmit={book}>
          <label>রোগীর নাম</label>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="আপনার নাম" required />
          <label>মোবাইল নম্বর</label>
          <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="মোবাইল নম্বর" required />
          <label>সেবা নির্বাচন</label>
          <select value={service} onChange={e => setService(e.target.value)} required disabled={dataLoading || !services.length}>
            <option value="">{dataLoading ? "সার্ভিস লোড হচ্ছে..." : !services.length ? "কোনো সার্ভিস পাওয়া যায়নি" : "সেবা নির্বাচন করুন"}</option>
            {services.map(item => <option key={item.id} value={item.name}>{item.name}</option>)}
          </select>
          <label>ডাক্তার নির্বাচন</label>
          <select value={doctorId} onChange={e => setDoctorId(e.target.value)} required disabled={dataLoading || !doctors.length}>
            <option value="">{dataLoading ? "ডাক্তার লোড হচ্ছে..." : !doctors.length ? "কোনো ডাক্তার পাওয়া যায়নি" : "ডাক্তার নির্বাচন করুন"}</option>
            {doctors.map(item => <option key={item.id} value={item.id}>{item.doctor_name}{item.specialty ? ` - ${item.specialty}` : ""}</option>)}
          </select>
          <label>তারিখ</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} min={getLocalDate()} required />
          <button type="submit" disabled={loading || dataLoading || !services.length || !doctors.length}>
            {loading ? "অপেক্ষা করুন..." : "Book Appointment"}
          </button>
        </form>
        {message && <p role="status">{message}</p>}
        {bookingResult && (
          <div className="admin-item">
            <h2>আপনার বুকিং সফল হয়েছে!</h2>
            <h1>Token #{bookingResult.token}</h1>
            <p>ডাক্তার: {bookingResult.doctor}</p>
            <p>সেবা: {bookingResult.service}</p>
            <p>তারিখ: {bookingResult.date}</p>
            <p>অনুগ্রহ করে আপনার Token Number সংরক্ষণ করুন।</p>
          </div>
        )}
        <p className="admin-link"><a href="/admin">Admin Login</a></p>
      </div>
    </main>
  );
}

// ADMIN
function AdminPage() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; }
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [queueBusy, setQueueBusy] = useState({});
  const [tab, setTab] = useState("appointments");
  const [facility, setFacility] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [services, setServices] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [serviceName, setServiceName] = useState("");
  const [serviceCategory, setServiceCategory] = useState("general");
  const [doctorName, setDoctorName] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [editDoctorName, setEditDoctorName] = useState("");
  const [editSpecialty, setEditSpecialty] = useState("");

  const db = useCallback((table, options = {}, activeSession = session) =>
    api(table, activeSession, options, setSession), [session]);

  async function login(e) {
    e.preventDefault();
    setLoading(true); setMessage("");
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error_description || result.msg || result.message || JSON.stringify(result));
      const newSession = { access_token: result.access_token, refresh_token: result.refresh_token, user: result.user };
      const facilities = await api(`facilities?select=id,name,facility_type,owner_id&id=eq.${FACILITY_ID}`, newSession, {});
      if (!facilities?.length) throw new Error("Facility পাওয়া যায়নি।");
      if (facilities[0].owner_id !== result.user.id) throw new Error("এই Facility-এর Owner ID আপনার User ID-এর সঙ্গে মিলছে না।");
      setFacility(facilities[0]);
      localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
      setSession(newSession); setPassword(""); setMessage("Admin Login সফল হয়েছে।");
    } catch (error) { setMessage(error.message || "লগইন করা যায়নি।"); }
    finally { setLoading(false); }
  }

  const loadDashboard = useCallback(async (activeSession = session) => {
    if (!activeSession?.access_token) return;
    setLoading(true); setMessage("");
    try {
      const q = `?select=*&facility_id=eq.${FACILITY_ID}`;
      const [a, d, s, t] = await Promise.all([
        db(`appointments${q}&order=created_at.desc`, {}, activeSession),
        db(`doctors${q}&order=doctor_name.asc`, {}, activeSession),
        db(`services${q}&order=name.asc`, {}, activeSession),
        db(`tokens${q}&order=token_date.desc`, {}, activeSession),
      ]);
      setAppointments(a || []); setDoctors(d || []); setServices(s || []); setTokens(t || []);
      const ids = [...new Set((a || []).map(x => x.patient_id).filter(Boolean))];
      if (ids.length) {
        const p = await db(`patients?select=id,patient_name,phone&facility_id=eq.${FACILITY_ID}&id=in.(${ids.join(",")})`, {}, activeSession);
        setPatients(p || []);
      } else setPatients([]);
    } catch (error) { setMessage(error.message || "Dashboard লোড করা যায়নি।"); }
    finally { setLoading(false); }
  }, [db, session]);

  useEffect(() => {
    if (session?.access_token) loadDashboard(session);
  }, [session?.access_token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function logout() {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: "POST",
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}` },
      });
    } catch {}
    localStorage.removeItem(SESSION_KEY);
    setSession(null); setFacility(null); setAppointments([]); setPatients([]);
    setDoctors([]); setServices([]); setTokens([]); setMessage("");
  }

  async function updateStatus(id, status) {
    if (status === "in_progress") {
      setMessage("Now Serving করতে Queue-এর Call Next Patient বাটন ব্যবহার করুন।");
      return;
    }
    const current = appointments.find(x => x.id === id);
    if (current?.status === "in_progress") {
      setMessage("Serving রোগীর Status Queue-এর Complete Patient বাটন দিয়ে পরিবর্তন করুন।");
      return;
    }
    try {
      const result = await db(`appointments?id=eq.${id}&facility_id=eq.${FACILITY_ID}`, {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status }),
      });
      if (!result?.length) throw new Error("Status পরিবর্তন হয়নি। Refresh করে আবার চেষ্টা করুন।");
      setAppointments(old => old.map(x => x.id === id ? { ...x, ...result[0] } : x));
      setMessage("বুকিংয়ের Status আপডেট হয়েছে।");
    } catch (error) { setMessage(error.message); }
  }

  async function transitionQueueStatus(id, fromStatus, toStatus) {
    const result = await db(`appointments?id=eq.${id}&facility_id=eq.${FACILITY_ID}&status=eq.${fromStatus}`, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status: toStatus }),
    });
    if (!result?.length) throw new Error("এই বুকিংয়ের Status ইতিমধ্যে পরিবর্তন হয়েছে। Refresh করে আবার চেষ্টা করুন।");
    setAppointments(old => old.map(x => x.id === id ? { ...x, ...result[0] } : x));
    return result[0];
  }

  async function addService(e) {
    e.preventDefault();
    if (!serviceName.trim()) return;
    try {
      await db("services", { method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ facility_id: FACILITY_ID, name: serviceName.trim(), category: serviceCategory.trim() || "general", is_active: true }) });
      setServiceName(""); await loadDashboard(); setMessage("নতুন সার্ভিস যোগ হয়েছে।");
    } catch (error) { setMessage(error.message); }
  }

  async function toggleService(item) {
    try {
      const result = await db(`services?id=eq.${item.id}&facility_id=eq.${FACILITY_ID}`, {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      setServices(old => old.map(x => x.id === item.id ? { ...x, ...(result?.[0] || { is_active: !item.is_active }) } : x));
      setMessage("সার্ভিসের অবস্থা পরিবর্তন হয়েছে।");
    } catch (error) { setMessage(error.message); }
  }

  async function addDoctor(e) {
    e.preventDefault();
    if (!doctorName.trim()) return;
    try {
      await db("doctors", { method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ facility_id: FACILITY_ID, doctor_name: doctorName.trim(), specialty: specialty.trim(), available: true }) });
      setDoctorName(""); setSpecialty(""); await loadDashboard(); setMessage("নতুন ডাক্তার যোগ হয়েছে।");
    } catch (error) { setMessage(error.message); }
  }

  function beginEditDoctor(item) {
    setEditingDoctor(item.id); setEditDoctorName(item.doctor_name || ""); setEditSpecialty(item.specialty || "");
  }

  async function saveDoctor(id) {
    if (!editDoctorName.trim()) { setMessage("ডাক্তারের নাম লিখুন।"); return; }
    try {
      const result = await db(`doctors?id=eq.${id}&facility_id=eq.${FACILITY_ID}`, {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ doctor_name: editDoctorName.trim(), specialty: editSpecialty.trim() }),
      });
      setDoctors(old => old.map(x => x.id === id ? { ...x, ...(result?.[0] || { doctor_name: editDoctorName.trim(), specialty: editSpecialty.trim() }) } : x));
      setEditingDoctor(null); setMessage("ডাক্তারের তথ্য আপডেট হয়েছে।");
    } catch (error) { setMessage(error.message); }
  }

  async function toggleDoctor(item) {
    try {
      const result = await db(`doctors?id=eq.${item.id}&facility_id=eq.${FACILITY_ID}`, {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ available: !item.available }),
      });
      setDoctors(old => old.map(x => x.id === item.id ? { ...x, ...(result?.[0] || { available: !item.available }) } : x));
      setMessage(item.available ? "ডাক্তারকে Unavailable করা হয়েছে।" : "ডাক্তারকে Available করা হয়েছে।");
    } catch (error) { setMessage(error.message); }
  }

  async function deleteDoctor(item) {
    const hasAppointments = appointments.some(a => a.doctor_id === item.id);
    const hasTokens = tokens.some(t => t.doctor_id === item.id);
    if (hasAppointments || hasTokens) {
      setMessage("এই ডাক্তারের বুকিং বা টোকেন আছে। Delete না করে Unavailable করুন।");
      return;
    }
    if (!window.confirm(`${item.doctor_name} ডিলিট করবেন?`)) return;
    try {
      await db(`doctors?id=eq.${item.id}&facility_id=eq.${FACILITY_ID}`, { method: "DELETE" });
      setDoctors(old => old.filter(x => x.id !== item.id));
      setMessage("ডাক্তার Delete হয়েছে।");
    } catch (error) { setMessage(error.message); }
  }

  if (!session) {
    return (
      <main className="booking-page"><div className="booking-card admin-login">
        <h1>MediToken</h1><h2>Admin Login</h2><p>আপনার Facility পরিচালনা করতে লগইন করুন।</p>
        <form onSubmit={login}>
          <label>Email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="আপনার ইমেইল" required />
          <label>Password</label><input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="আপনার পাসওয়ার্ড" required />
          <button disabled={loading}>{loading ? "অপেক্ষা করুন..." : "Login"}</button>
        </form>
        {message && <p role="alert">{message}</p>}
        <p className="admin-link"><a href="/">Booking Page</a></p>
      </div></main>
    );
  }

  const patientById = Object.fromEntries(patients.map(p => [p.id, p]));
  const doctorById = Object.fromEntries(doctors.map(d => [d.id, d]));
  const tokenByAppointment = Object.fromEntries(tokens.map(t => [t.appointment_id, t]));
  const appointmentById = Object.fromEntries(appointments.map(a => [a.id, a]));
  const today = getLocalDate();
  const todayTokens = tokens.filter(x => String(x.token_date || "").slice(0, 10) === today)
    .sort((a, b) => Number(a.token_number) - Number(b.token_number));
  const todayAppointments = appointments.filter(x => String(x.appointment_date || "").slice(0, 10) === today);

  const doctorQueues = doctors.map(doctor => {
    const doctorTokens = todayTokens.filter(t => t.doctor_id === doctor.id);
    const doctorWaiting = doctorTokens.filter(t => {
      const a = appointmentById[t.appointment_id];
      return a && a.doctor_id === doctor.id && String(a.status).toLowerCase() === "confirmed";
    });
    const doctorServing = todayAppointments.filter(a =>
      a.doctor_id === doctor.id && String(a.status).toLowerCase() === "in_progress"
    ).sort((a, b) => Number(tokenByAppointment[a.id]?.token_number || 999999) - Number(tokenByAppointment[b.id]?.token_number || 999999));
    const currentAppointment = doctorServing[0] || null;
    const currentToken = currentAppointment ? tokenByAppointment[currentAppointment.id] : null;
    const currentPatient = currentAppointment ? patientById[currentAppointment.patient_id] : null;
    const nextToken = doctorWaiting[0] || null;
    const nextAppointment = nextToken ? appointmentById[nextToken.appointment_id] : null;
    const nextPatient = nextAppointment ? patientById[nextAppointment.patient_id] : null;
    const completed = todayAppointments.filter(a => a.doctor_id === doctor.id && String(a.status).toLowerCase() === "completed");
    return { doctor, doctorTokens, doctorWaiting, doctorServing, currentAppointment, currentToken, currentPatient, nextToken, nextAppointment, nextPatient, completed };
  });

  const totalWaiting = doctorQueues.reduce((n, q) => n + q.doctorWaiting.length, 0);
  const totalServing = doctorQueues.filter(q => q.doctorServing.length > 0).length;
  const completedToday = todayAppointments.filter(a => String(a.status).toLowerCase() === "completed");
  const cancelledToday = todayAppointments.filter(a => String(a.status).toLowerCase() === "cancelled");
  const pendingToday = todayAppointments.filter(a => String(a.status).toLowerCase() === "pending");

  async function callNextPatient(doctorId) {
    if (queueBusy[doctorId]) return;
    const queue = doctorQueues.find(q => q.doctor.id === doctorId);
    if (!queue) return;
    if (queue.doctorServing.length) { setMessage(`${queue.doctor.doctor_name}: আগের রোগীকে Complete করুন।`); return; }
    if (!queue.nextToken || !queue.nextAppointment) { setMessage("এই ডাক্তারের কোনো অপেক্ষমাণ রোগী নেই।"); return; }
    setQueueBusy(old => ({ ...old, [doctorId]: true })); setMessage("");
    try {
      await transitionQueueStatus(queue.nextAppointment.id, "confirmed", "in_progress");
      setMessage(`${queue.doctor.doctor_name}: Token #${queue.nextToken.token_number} এখন Now Serving।`);
    } catch (error) { setMessage(error.message); }
    finally { setQueueBusy(old => ({ ...old, [doctorId]: false })); }
  }

  async function completeCurrentPatient(doctorId) {
    if (queueBusy[doctorId]) return;
    const queue = doctorQueues.find(q => q.doctor.id === doctorId);
    if (!queue?.currentAppointment) return;
    if (queue.doctorServing.length > 1) {
      setMessage("একাধিক Serving পাওয়া গেছে। Refresh করে ডুপ্লিকেট Serving যাচাই করুন; প্রথম রোগী ছাড়া অন্য কাউকে স্বয়ংক্রিয়ভাবে Complete করা হয়নি।");
    }
    setQueueBusy(old => ({ ...old, [doctorId]: true }));
    try {
      const tokenNumber = queue.currentToken?.token_number || "—";
      await transitionQueueStatus(queue.currentAppointment.id, "in_progress", "completed");
      setMessage(`${queue.doctor.doctor_name}: Token #${tokenNumber} Completed হয়েছে।`);
    } catch (error) { setMessage(error.message); }
    finally { setQueueBusy(old => ({ ...old, [doctorId]: false })); }
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div><h1>MediToken Admin</h1><p>{facility?.name || "আপনার Facility"}</p></div>
        <div>
          <button className="secondary-button" onClick={() => loadDashboard()} disabled={loading}>{loading ? "লোড হচ্ছে..." : "Refresh"}</button>
          <button className="secondary-button" onClick={logout}>Logout</button>
        </div>
      </header>

      <section className="admin-stats">
        <div><strong>{appointments.length}</strong><span>মোট বুকিং</span></div>
        <div><strong>{doctors.length}</strong><span>ডাক্তার</span></div>
        <div><strong>{services.length}</strong><span>সার্ভিস</span></div>
        <div><strong>{tokens.length}</strong><span>মোট টোকেন</span></div>
      </section>

      <section className="admin-panel">
        <h2>আজকের Smart Token Queue</h2><p>তারিখ: {today}</p>
        <section className="admin-stats">
          <div><strong>{todayTokens.length}</strong><span>আজকের টোকেন</span></div>
          <div><strong>{totalWaiting}</strong><span>Waiting</span></div>
          <div><strong>{totalServing}</strong><span>ডাক্তার Serving</span></div>
          <div><strong>{completedToday.length}</strong><span>Completed</span></div>
          <div><strong>{cancelledToday.length}</strong><span>Cancelled</span></div>
        </section>
        <h3>ডাক্তার অনুযায়ী আলাদা Queue</h3>
        {!doctorQueues.length ? <p>এখনো কোনো ডাক্তার যোগ করা হয়নি।</p> : doctorQueues.map(queue => {
          const doctor = queue.doctor;
          const busy = !!queueBusy[doctor.id];
          return (
            <section className="admin-item" key={doctor.id}>
              <h2>{doctor.doctor_name}</h2><p>{doctor.specialty || "বিশেষত্ব উল্লেখ নেই"}</p>
              <p>আজকের টোকেন: {queue.doctorTokens.length}</p>
              <section className="admin-stats">
                <div><strong>{queue.doctorWaiting.length}</strong><span>Waiting</span></div>
                <div><strong>{queue.doctorServing.length}</strong><span>Serving</span></div>
                <div><strong>{queue.completed.length}</strong><span>Completed</span></div>
              </section>
              {queue.doctorServing.length > 1 && <p role="alert">সতর্কতা: এই ডাক্তারের একাধিক Serving বুকিং আছে। Call Next বন্ধ রাখা হয়েছে; ডুপ্লিকেটগুলো যাচাই করুন।</p>}
              <div className="admin-item">
                <h3>🔔 Now Serving</h3>
                {queue.currentAppointment ? <>
                  <h2>Token #{queue.currentToken?.token_number ?? "—"}</h2>
                  <p>রোগী: {queue.currentPatient?.patient_name || "নাম পাওয়া যায়নি"}</p>
                  <p>মোবাইল: {queue.currentPatient?.phone || "—"}</p>
                  <p>সেবা: {queue.currentAppointment.service_name || "—"}</p>
                  <button onClick={() => completeCurrentPatient(doctor.id)} disabled={busy}>{busy ? "অপেক্ষা করুন..." : "Complete Patient"}</button>
                </> : <p>এই ডাক্তার এখন কোনো রোগী দেখছেন না।</p>}
              </div>
              <div className="admin-item">
                <h3>⏭️ Next Patient</h3>
                {queue.nextToken ? <>
                  <h2>Token #{queue.nextToken.token_number}</h2>
                  <p>রোগী: {queue.nextPatient?.patient_name || "নাম পাওয়া যায়নি"}</p>
                  <p>মোবাইল: {queue.nextPatient?.phone || "—"}</p>
                  <p>সেবা: {queue.nextAppointment?.service_name || "—"}</p>
                  <button onClick={() => callNextPatient(doctor.id)} disabled={busy || queue.doctorServing.length > 0 || !doctor.available}>
                    {busy ? "অপেক্ষা করুন..." : queue.doctorServing.length ? "আগের রোগী শেষ করুন" : !doctor.available ? "ডাক্তার Unavailable" : "Call Next Patient"}
                  </button>
                </> : <p>এই ডাক্তারের কোনো Confirmed অপেক্ষমাণ রোগী নেই।</p>}
              </div>
              <h3>Waiting Queue</h3>
              {!queue.doctorWaiting.length ? <p>এই ডাক্তারের Waiting Queue খালি।</p> : queue.doctorWaiting.map(token => {
                const a = appointmentById[token.appointment_id];
                const patient = patientById[a?.patient_id];
                return <article className="admin-item" key={token.id}>
                  <h3>Token #{token.token_number}</h3><p>রোগী: {patient?.patient_name || "নাম পাওয়া যায়নি"}</p>
                  <p>মোবাইল: {patient?.phone || "—"}</p><p>সেবা: {a?.service_name || "—"}</p><p>Status: Waiting</p>
                </article>;
              })}
            </section>;
        })}
        <h3>আজকের Completed রোগী</h3>
        {!completedToday.length ? <p>আজ এখনো কোনো রোগী দেখা শেষ হয়নি।</p> : completedToday.map(item => <article className="admin-item" key={item.id}>
          <h3>Token #{tokenByAppointment[item.id]?.token_number ?? "—"}</h3>
          <p>রোগী: {patientById[item.patient_id]?.patient_name || "নাম পাওয়া যায়নি"}</p>
          <p>ডাক্তার: {doctorById[item.doctor_id]?.doctor_name || "—"}</p><p>সেবা: {item.service_name || "—"}</p><p>Status: Completed</p>
        </article>)}
        <h3>Pending Confirmation</h3><p>{pendingToday.length}টি বুকিং এখনো Confirmed হয়নি।</p>
        <p className="admin-message">Queue নিয়ম: প্রতিটি ডাক্তারের সিরিয়াল আলাদা। Pending বুকিং Confirm না করা পর্যন্ত Waiting Queue-তে আসবে না।</p>
      </section>

      <nav className="admin-tabs">
        {[["appointments", "বুকিং"], ["doctors", "ডাক্তার"], ["services", "সার্ভিস"], ["tokens", "টোকেন"]].map(([key, label]) =>
          <button key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</button>
        )}
      </nav>
      {message && <p className="admin-message" role="status">{message}</p>}
      {loading && <p>তথ্য লোড হচ্ছে...</p>}

      {tab === "appointments" && <section className="admin-panel">
        <h2>Appointment Management</h2>
        {!appointments.length ? <p>এখনো কোনো বুকিং নেই।</p> : appointments.map(item => {
          const patient = patientById[item.patient_id];
          const doctor = doctorById[item.doctor_id];
          const token = tokenByAppointment[item.id];
          return <article className="admin-item" key={item.id}>
            <h3>{patient?.patient_name || "রোগীর নাম পাওয়া যায়নি"}</h3>
            <p>মোবাইল: {patient?.phone || "—"}</p><p>সেবা: {item.service_name || "—"}</p>
            <p>তারিখ: {item.appointment_date || "—"}</p><p>ডাক্তার: {doctor?.doctor_name || "নির্ধারিত নয়"}</p>
            <p>টোকেন: {token?.token_number ?? "—"}</p><label>Status</label>
            <select value={item.status || "pending"} disabled={item.status === "in_progress"} onChange={e => updateStatus(item.id, e.target.value)}>
              <option value="pending">Pending</option><option value="confirmed">Confirmed / Waiting</option>
              <option value="completed" disabled>Completed (Queue থেকে)</option><option value="cancelled">Cancelled</option>
            </select>
            {item.status === "in_progress" && <p>Serving অবস্থায় আছে—Queue-এর Complete Patient ব্যবহার করুন।</p>}
          </article>;
        })}
      </section>}

      {tab === "services" && <section className="admin-panel">
        <h2>Service Management</h2>
        <form onSubmit={addService} className="admin-form">
          <label>সার্ভিসের নাম</label><input value={serviceName} onChange={e => setServiceName(e.target.value)} placeholder="যেমন: সাধারণ চিকিৎসা" required />
          <label>Category</label><input value={serviceCategory} onChange={e => setServiceCategory(e.target.value)} placeholder="general" />
          <button>সার্ভিস যোগ করুন</button>
        </form>
        {services.map(item => <article className="admin-item" key={item.id}>
          <strong>{item.name}</strong><p>{item.category} · {item.is_active ? "Active" : "Inactive"}</p>
          <button className="secondary-button" onClick={() => toggleService(item)}>{item.is_active ? "বন্ধ করুন" : "চালু করুন"}</button>
        </article>)}
      </section>}

      {tab === "doctors" && <section className="admin-panel">
        <h2>Doctor Management</h2>
        <form onSubmit={addDoctor} className="admin-form">
          <label>ডাক্তারের নাম</label><input value={doctorName} onChange={e => setDoctorName(e.target.value)} placeholder="ডাক্তারের নাম" required />
          <label>বিশেষত্ব</label><input value={specialty} onChange={e => setSpecialty(e.target.value)} placeholder="যেমন: Medicine" />
          <button>ডাক্তার যোগ করুন</button>
        </form>
        {doctors.map(item => <article className="admin-item" key={item.id}>
          {editingDoctor === item.id ? <>
            <label>ডাক্তারের নাম</label><input value={editDoctorName} onChange={e => setEditDoctorName(e.target.value)} />
            <label>বিশেষত্ব</label><input value={editSpecialty} onChange={e => setEditSpecialty(e.target.value)} />
            <button onClick={() => saveDoctor(item.id)}>Save Changes</button>
            <button className="secondary-button" onClick={() => setEditingDoctor(null)}>Cancel</button>
          </> : <>
            <strong>{item.doctor_name}</strong><p>{item.specialty || "বিশেষত্ব উল্লেখ নেই"}</p>
            <p>{item.available ? "Available" : "Unavailable"}</p>
            <button onClick={() => beginEditDoctor(item)}>Edit</button>
            <button className="secondary-button" onClick={() => toggleDoctor(item)}>{item.available ? "Unavailable করুন" : "Available করুন"}</button>
            <button className="secondary-button" onClick={() => deleteDoctor(item)}>Delete</button>
          </>}
        </article>)}
      </section>}

      {tab === "tokens" && <section className="admin-panel">
        <h2>Token Management</h2>
        {!tokens.length ? <p>কোনো টোকেন নেই।</p> : tokens.slice().sort((a, b) => {
          const dateCompare = String(b.token_date).localeCompare(String(a.token_date));
          if (dateCompare) return dateCompare;
          const doctorCompare = String(a.doctor_id).localeCompare(String(b.doctor_id));
          return doctorCompare || Number(a.token_number) - Number(b.token_number);
        }).map(item => {
          const appointment = appointmentById[item.appointment_id];
          const patient = patientById[appointment?.patient_id];
          const doctor = doctorById[item.doctor_id];
          return <article className="admin-item" key={item.id}>
            <h3>Token #{item.token_number}</h3><p>তারিখ: {item.token_date}</p>
            <p>ডাক্তার: {doctor?.doctor_name || "—"}</p><p>রোগী: {patient?.patient_name || "নাম পাওয়া যায়নি"}</p>
            <p>সেবা: {appointment?.service_name || "—"}</p><p>Status: {appointment?.status || "—"}</p>
          </article>;
        })}
      </section>}
      <p className="admin-link"><a href="/">Booking Page</a></p>
    </main>
  );
}

export default function App() {
  const isAdmin = window.location.pathname.replace(/\/+$/, "") === "/admin";
  return isAdmin ? <AdminPage /> : <BookingPage />;
}
