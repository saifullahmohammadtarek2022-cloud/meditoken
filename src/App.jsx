import React, { useCallback, useEffect, useMemo, useState } from "react";
import "./style.css";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || "https://wixofcaybivfdxdsrupq.supabase.co").replace(/\/$/, "");
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const FACILITY_ID = "1d869664-9b68-439f-be79-fe01f5400ec1";
const EDGE_URL = `${SUPABASE_URL}/functions/v1/booking`;
const SESSION_KEY = "meditoken_admin_session";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const headers = (token, extra = {}) => ({
  apikey: ANON_KEY,
  Authorization: `Bearer ${token || ANON_KEY}`,
  "Content-Type": "application/json",
  ...extra,
});
async function readJson(response) {
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
  if (!response.ok) throw new Error(data.message || data.error_description || data.error || `Request failed (${response.status})`);
  return data;
}
async function refreshSession(session) {
  if (!session?.refresh_token) return null;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  if (!response.ok) return null;
  const data = await response.json();
  const next = { ...data, user: data.user || session.user };
  localStorage.setItem(SESSION_KEY, JSON.stringify(next));
  return next;
}
async function api(path, session, options = {}, retried = false) {
  if (!ANON_KEY) throw new Error("VITE_SUPABASE_ANON_KEY সেট করা নেই।");
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: headers(session?.access_token, options.headers || {}),
  });
  if (response.status === 401 && !retried && session?.refresh_token) {
    const fresh = await refreshSession(session);
    if (fresh) return api(path, fresh, options, true);
  }
  return readJson(response);
}
function App() {
  const [page, setPage] = useState("booking");
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
  });

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setPage("admin");
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setPage("booking")}><span className="brand-mark">M</span><span>Medi<span>Token</span></span></button>
        <nav>
          <button className={page === "booking" ? "nav-active" : ""} onClick={() => setPage("booking")}>অনলাইন বুকিং</button>
          <button className={page === "admin" ? "nav-active" : ""} onClick={() => setPage("admin")}>অ্যাডমিন</button>
          {session && <button onClick={logout}>লগআউট</button>}
        </nav>
      </header>
      <main>{page === "booking" ? <BookingPage /> : <AdminPage session={session} setSession={setSession} />}</main>
      <footer>MediToken · সহজ স্বাস্থ্যসেবা, সুশৃঙ্খল সিরিয়াল</footer>
    </div>
  );
}

function BookingPage() {
  const [catalog, setCatalog] = useState({ doctors: [], services: [] });
  const [form, setForm] = useState({ patient_name: "", phone: "", service: "", doctor_id: "", appointment_date: today() });
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    let active = true;
    fetch(`${EDGE_URL}?facility_id=${FACILITY_ID}`, { headers: { apikey: ANON_KEY } })
      .then(readJson)
      .then(data => {
        if (!active) return;
        const doctors = data.doctors || [];
        const services = data.services || [];
        setCatalog({ doctors, services });
        setForm(old => ({
          ...old,
          doctor_id: old.doctor_id || doctors[0]?.id || "",
          service: old.service || services[0]?.name || "",
        }));
      })
      .catch(e => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const update = e => setForm({ ...form, [e.target.name]: e.target.value });
  const submit = async e => {
    e.preventDefault();
    setError(""); setResult(null); setSending(true);
    try {
      const response = await fetch(EDGE_URL, {
        method: "POST",
        headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({
          facility_id: FACILITY_ID,
          name: form.patient_name.trim(),
          phone: form.phone.trim(),
          service: form.service,
          doctor_id: form.doctor_id,
          date: form.appointment_date,
        }),
      });
      const data = await readJson(response);
      if (!data.success) throw new Error(data.message || "বুকিং সম্পন্ন হয়নি।");
      setResult(data);
      setForm(old => ({ ...old, patient_name: "", phone: "" }));
    } catch (e2) { setError(e2.message); }
    finally { setSending(false); }
  };

  return (
    <section className="hero-grid">
      <div className="hero-copy">
        <p className="eyebrow">SMART HEALTHCARE BOOKING</p>
        <h1>চিকিৎসার সিরিয়াল<br /><em>এখন আরও সহজ।</em></h1>
        <p className="muted">ডাক্তার ও সেবা নির্বাচন করে অনলাইনে সিরিয়াল নিন। আপনার টোকেন নম্বর বুকিংয়ের পর দেখানো হবে।</p>
        <div className="trust-row"><span>✓ সহজ বুকিং</span><span>✓ ডিজিটাল টোকেন</span><span>✓ দ্রুত সেবা</span></div>
      </div>
      <section className="panel booking-panel">
        <div className="panel-heading"><div><p className="eyebrow">BOOK APPOINTMENT</p><h2>সিরিয়াল বুক করুন</h2></div><span className="round-icon">✚</span></div>
        {loading ? <p className="muted">ডাক্তার ও সেবার তথ্য লোড হচ্ছে…</p> : (
          <form onSubmit={submit} className="form-stack">
            <label>রোগীর নাম<input name="patient_name" value={form.patient_name} onChange={update} required minLength="2" placeholder="আপনার পূর্ণ নাম" /></label>
            <label>মোবাইল নম্বর<input name="phone" value={form.phone} onChange={update} required inputMode="tel" placeholder="01XXXXXXXXX" /></label>
            <label>সেবা নির্বাচন<select name="service" value={form.service} onChange={update} required>{catalog.services.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}</select></label>
            <label>ডাক্তার নির্বাচন<select name="doctor_id" value={form.doctor_id} onChange={update} required>{catalog.doctors.filter(d => d.available).map(d => <option key={d.id} value={d.id}>{d.doctor_name} · {d.specialty}</option>)}</select></label>
            <label>তারিখ<input type="date" name="appointment_date" min={today()} value={form.appointment_date} onChange={update} required /></label>
            <button className="primary-btn" disabled={sending || !catalog.doctors.some(d => d.available) || !catalog.services.length}>{sending ? "বুকিং হচ্ছে…" : "সিরিয়াল নিশ্চিত করুন"}</button>
          </form>
        )}
        {catalog.doctors.length === 0 && !loading && <p className="notice">এই মুহূর্তে কোনো ডাক্তার পাওয়া যাচ্ছে না।</p>}
        {error && <p className="error-msg">{error}</p>}
        {result && <div className="success-card"><p>আপনার বুকিং সফল হয়েছে!</p><strong>টোকেন #{result.token}</strong><small>বুকিং আইডি: {result.appointment_id}</small></div>}
      </section>
    </section>
  );
}

function AdminPage({ session, setSession }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [facility, setFacility] = useState(null);
  const [tab, setTab] = useState("queue");
  const [data, setData] = useState({ appointments: [], doctors: [], services: [], tokens: [], patients: [] });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [servicePrice, setServicePrice] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [doctorSpecialty, setDoctorSpecialty] = useState("");
  const [editingDoctor, setEditingDoctor] = useState(null);

  const loadDashboard = useCallback(async (activeSession = session) => {
    if (!activeSession) return;
    setBusy(true); setError("");
    try {
      const [appointments, doctors, services, tokens, patients, facilities] = await Promise.all([
        api(`appointments?facility_id=eq.${FACILITY_ID}&select=*&order=created_at.desc`, activeSession),
        api(`doctors?facility_id=eq.${FACILITY_ID}&select=*&order=doctor_name.asc`, activeSession),
        api(`services?facility_id=eq.${FACILITY_ID}&select=*&order=name.asc`, activeSession),
        api(`tokens?facility_id=eq.${FACILITY_ID}&select=*&order=token_number.asc`, activeSession),
        api(`patients?facility_id=eq.${FACILITY_ID}&select=*`, activeSession),
        api(`facilities?id=eq.${FACILITY_ID}&select=*`, activeSession),
      ]);
      const ownerFacility = facilities?.[0];
      if (!ownerFacility || ownerFacility.owner_id !== activeSession.user?.id) throw new Error("এই অ্যাকাউন্টের এই প্রতিষ্ঠানের অ্যাডমিন অনুমতি নেই।");
      setFacility(ownerFacility);
      setData({ appointments: appointments || [], doctors: doctors || [], services: services || [], tokens: tokens || [], patients: patients || [] });
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }, [session]);

  useEffect(() => { if (session) loadDashboard(session); }, [session, loadDashboard]);

  const login = async e => {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      if (!ANON_KEY) throw new Error("VITE_SUPABASE_ANON_KEY সেট করা নেই।");
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await readJson(response);
      localStorage.setItem(SESSION_KEY, JSON.stringify(result));
      setSession(result); setPassword("");
    } catch (e2) { setError(e2.message); }
    finally { setBusy(false); }
  };

  const patchAppointment = async (appointment, status, allowedFrom) => {
    setError(""); setMessage("");
    try {
      const query = `appointments?id=eq.${appointment.id}&facility_id=eq.${FACILITY_ID}${allowedFrom ? `&status=eq.${allowedFrom}` : ""}`;
      const updated = await api(query, session, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status }),
      });
      if (!updated?.length) throw new Error("স্ট্যাটাস পরিবর্তন হয়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।");
      setMessage("স্ট্যাটাস আপডেট হয়েছে।"); await loadDashboard();
    } catch (e) { setError(e.message); }
  };

  const callNext = async doctor => {
    const doctorId = doctor.id;
    const serving = data.appointments.filter(a => a.doctor_id === doctorId && a.appointment_date === today() && a.status === "in_progress");
    if (serving.length) { setError("এই ডাক্তারের একজন রোগী ইতিমধ্যে Serving-এ আছেন।"); return; }
    const waiting = data.tokens.filter(t => t.doctor_id === doctorId && t.token_date === today())
      .map(t => ({ token: t, appointment: data.appointments.find(a => a.id === t.appointment_id) }))
      .filter(x => x.appointment?.status === "confirmed")
      .sort((a, b) => a.token.token_number - b.token.token_number);
    if (!waiting.length) { setError("এই ডাক্তারের কোনো Waiting রোগী নেই।"); return; }
    await patchAppointment(waiting[0].appointment, "in_progress", "confirmed");
  };

  const completePatient = async doctor => {
    const current = data.appointments.filter(a => a.doctor_id === doctor.id && a.appointment_date === today() && a.status === "in_progress")
      .sort((a, b) => {
        const ta = data.tokens.find(t => t.appointment_id === a.id)?.token_number || 999999;
        const tb = data.tokens.find(t => t.appointment_id === b.id)?.token_number || 999999;
        return ta - tb;
      })[0];
    if (current) await patchAppointment(current, "completed", "in_progress");
  };

  const addService = async e => {
    e.preventDefault(); setError(""); setMessage("");
    try {
      await api("services", session, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ facility_id: FACILITY_ID, name: serviceName.trim(), price: Number(servicePrice || 0), category: "general", is_active: true }) });
      setServiceName(""); setServicePrice(""); setMessage("নতুন সেবা যোগ হয়েছে।"); await loadDashboard();
    } catch (e2) { setError(e2.message); }
  };
  const toggleService = async service => {
    try {
      await api(`services?id=eq.${service.id}&facility_id=eq.${FACILITY_ID}`, session, { method: "PATCH", body: JSON.stringify({ is_active: !service.is_active }) });
      await loadDashboard();
    } catch (e) { setError(e.message); }
  };
  const saveDoctor = async e => {
    e.preventDefault(); setError(""); setMessage("");
    try {
      const body = { doctor_name: doctorName.trim(), specialty: doctorSpecialty.trim(), facility_id: FACILITY_ID, available: editingDoctor ? editingDoctor.available : true };
      if (editingDoctor) {
        await api(`doctors?id=eq.${editingDoctor.id}&facility_id=eq.${FACILITY_ID}`, session, { method: "PATCH", body: JSON.stringify(body) });
      } else {
        await api("doctors", session, { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(body) });
      }
      setDoctorName(""); setDoctorSpecialty(""); setEditingDoctor(null); setMessage("ডাক্তারের তথ্য সংরক্ষিত হয়েছে।"); await loadDashboard();
    } catch (e2) { setError(e2.message); }
  };
  const toggleDoctor = async doctor => {
    try {
      await api(`doctors?id=eq.${doctor.id}&facility_id=eq.${FACILITY_ID}`, session, { method: "PATCH", body: JSON.stringify({ available: !doctor.available }) });
      await loadDashboard();
    } catch (e) { setError(e.message); }
  };
  const deleteDoctor = async doctor => {
    const hasAppointments = data.appointments.some(a => a.doctor_id === doctor.id);
    if (hasAppointments) { setError("এই ডাক্তারের অ্যাপয়েন্টমেন্ট আছে, তাই নিরাপত্তার জন্য Delete করা যাবে না। Available বন্ধ করে দিন।"); return; }
    if (!window.confirm(`${doctor.doctor_name} মুছে ফেলবেন?`)) return;
    try {
      await api(`doctors?id=eq.${doctor.id}&facility_id=eq.${FACILITY_ID}`, session, { method: "DELETE" });
      await loadDashboard();
    } catch (e) { setError(e.message); }
  };

  const todayAppointments = useMemo(() => data.appointments.filter(a => a.appointment_date === today()), [data.appointments]);
  const count = status => todayAppointments.filter(a => a.status === status).length;

  if (!session) return (
    <section className="login-wrap"><form className="panel login-panel form-stack" onSubmit={login}>
      <p className="eyebrow">ADMIN PORTAL</p><h2>অ্যাডমিন লগইন</h2>
      <label>ইমেইল<input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="admin@example.com" /></label>
      <label>পাসওয়ার্ড<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
      <button className="primary-btn" disabled={busy}>{busy ? "লগইন হচ্ছে…" : "লগইন"}</button>
      {error && <p className="error-msg">{error}</p>}
    </form></section>
  );

  return (
    <section className="admin-layout">
      <div className="admin-head"><div><p className="eyebrow">CONTROL CENTER</p><h1>{facility?.name || "MediToken Admin"}</h1><p className="muted">আজকের তারিখ: {today()}</p></div><button className="secondary-btn" onClick={() => loadDashboard()}>↻ Refresh</button></div>
      <div className="stats-grid">
        <Stat label="আজকের মোট" value={todayAppointments.length} /><Stat label="Waiting" value={count("confirmed")} /><Stat label="Serving" value={count("in_progress")} /><Stat label="Completed" value={count("completed")} />
      </div>
      <div className="tabs">
        {[["queue","টোকেন Queue"],["appointments","Appointments"],["services","Services"],["doctors","Doctors"]].map(([id,label]) => <button key={id} className={tab === id ? "tab-active" : ""} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {error && <p className="error-msg">{error}</p>}{message && <p className="success-msg">{message}</p>}{busy && <p className="muted">তথ্য লোড হচ্ছে…</p>}
      {tab === "queue" && <div className="queue-grid">{data.doctors.map(doctor => {
        const doctorTokens = data.tokens.filter(t => t.doctor_id === doctor.id && t.token_date === today()).sort((a,b) => a.token_number-b.token_number);
        const serving = todayAppointments.filter(a => a.doctor_id === doctor.id && a.status === "in_progress").sort((a,b) => (doctorTokens.find(t=>t.appointment_id===a.id)?.token_number||9999)-(doctorTokens.find(t=>t.appointment_id===b.id)?.token_number||9999));
        const waiting = doctorTokens.map(t => ({t, a:data.appointments.find(a=>a.id===t.appointment_id)})).filter(x=>x.a?.status==="confirmed");
        const current = serving[0];
        return <article className="panel queue-card" key={doctor.id}>
          <div className="queue-title"><div><h3>{doctor.doctor_name}</h3><p className="muted">{doctor.specialty}</p></div><span className={doctor.available ? "status-pill good" : "status-pill off"}>{doctor.available ? "Available" : "Unavailable"}</span></div>
          <div className="token-current"><small>NOW SERVING</small><strong>{current ? `#${doctorTokens.find(t=>t.appointment_id===current.id)?.token_number ?? "—"}` : "—"}</strong><span>{current ? data.patients.find(p=>p.id===current.patient_id)?.patient_name || "রোগী" : "কেউ Serving-এ নেই"}</span></div>
          <p className="queue-waiting">Waiting: <b>{waiting.length}</b>{waiting[0] ? ` · Next #${waiting[0].t.token_number}` : ""}</p>
          <div className="button-row"><button className="primary-btn" disabled={!doctor.available || !!serving.length || !waiting.length || busy} onClick={()=>callNext(doctor)}>Call Next</button><button className="secondary-btn" disabled={!current || busy} onClick={()=>completePatient(doctor)}>Complete</button></div>
          <div className="mini-list">{waiting.slice(0,5).map(x=><div key={x.t.id}>#{x.t.token_number} · {data.patients.find(p=>p.id===x.a.patient_id)?.patient_name || x.a.service_name}</div>)}</div>
        </article>;
      })}{!data.doctors.length && <p className="muted">কোনো ডাক্তার যোগ করা হয়নি।</p>}</div>}
      {tab === "appointments" && <div className="panel table-panel"><h2>Appointment Management</h2><div className="table-scroll"><table><thead><tr><th>রোগী</th><th>সেবা</th><th>তারিখ</th><th>ডাক্তার</th><th>স্ট্যাটাস</th></tr></thead><tbody>{data.appointments.map(a=><tr key={a.id}><td>{data.patients.find(p=>p.id===a.patient_id)?.patient_name || "—"}</td><td>{a.service_name}</td><td>{a.appointment_date}</td><td>{data.doctors.find(d=>d.id===a.doctor_id)?.doctor_name || "—"}</td><td><span className="status-pill">{a.status}</span></td></tr>)}</tbody></table></div></div>}
      {tab === "services" && <div className="panel table-panel"><h2>Service Management</h2><form className="inline-form" onSubmit={addService}><input value={serviceName} onChange={e=>setServiceName(e.target.value)} required placeholder="সেবার নাম" /><input type="number" min="0" value={servicePrice} onChange={e=>setServicePrice(e.target.value)} placeholder="মূল্য" /><button className="primary-btn">সেবা যোগ করুন</button></form>{data.services.map(s=><div className="manage-row" key={s.id}><div><b>{s.name}</b><small>{s.price ?? 0} টাকা</small></div><button className="secondary-btn" onClick={()=>toggleService(s)}>{s.is_active ? "Deactivate" : "Activate"}</button></div>)}</div>}
      {tab === "doctors" && <div className="panel table-panel"><h2>Doctor Management</h2><form className="inline-form" onSubmit={saveDoctor}><input value={doctorName} onChange={e=>setDoctorName(e.target.value)} required placeholder="ডাক্তারের নাম" /><input value={doctorSpecialty} onChange={e=>setDoctorSpecialty(e.target.value)} required placeholder="Specialty" /><button className="primary-btn">{editingDoctor ? "Update Doctor" : "Add Doctor"}</button>{editingDoctor && <button type="button" className="secondary-btn" onClick={()=>{setEditingDoctor(null);setDoctorName("");setDoctorSpecialty("");}}>Cancel</button>}</form>{data.doctors.map(d=><div className="manage-row" key={d.id}><div><b>{d.doctor_name}</b><small>{d.specialty}</small></div><div className="button-row"><button className="secondary-btn" onClick={()=>{setEditingDoctor(d);setDoctorName(d.doctor_name);setDoctorSpecialty(d.specialty);}}>Edit</button><button className="secondary-btn" onClick={()=>toggleDoctor(d)}>{d.available ? "Set Unavailable" : "Set Available"}</button><button className="danger-btn" onClick={()=>deleteDoctor(d)}>Delete</button></div></div>)}</div>}
    </section>
  );
}
function Stat({ label, value }) { return <div className="panel stat-card"><span>{label}</span><strong>{value}</strong></div>; }
export default App;
