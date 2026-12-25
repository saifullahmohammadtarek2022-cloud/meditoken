
import React, { useState, useEffect } from "react";
import "./style.css";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const FACILITY_ID = "1d869664-9b68-439f-be79-fe01f5400ec1";
const SESSION_KEY = "meditoken_admin_session";

function getLocalDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

async function api(table, session, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    ...options,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Database error ${response.status}: ${details}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

// ======================================
// PUBLIC BOOKING PAGE
// ======================================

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

    async function loadBookingData() {
      try {
        const url = new URL(`${SUPABASE_URL}/functions/v1/booking`);
        url.searchParams.set("facility_id", FACILITY_ID);

        const response = await fetch(url, {
          headers: {
            apikey: ANON_KEY,
          },
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.error || "তথ্য লোড করা যায়নি।");
        }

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

    loadBookingData();

    return () => {
      active = false;
    };
  }, []);

  async function book(e) {
    e.preventDefault();
    setMessage("");
    setBookingResult(null);

    if (
      !name.trim() ||
      !phone.trim() ||
      !service ||
      !doctorId ||
      !date
    ) {
      setMessage("সব তথ্য পূরণ করুন।");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/booking`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: ANON_KEY,
        },
        body: JSON.stringify({
          facility_id: FACILITY_ID,
          name: name.trim(),
          phone: phone.trim(),
          service,
          doctor_id: doctorId,
          date,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "বুকিং করা যায়নি।");
      }

      const selectedDoctor = doctors.find(d => d.id === doctorId);

      setBookingResult({
        token: result.token,
        doctor: selectedDoctor?.doctor_name || "নির্ধারিত ডাক্তার",
        date,
        service,
      });

      setMessage("আপনার বুকিং সফল হয়েছে!");

      setName("");
      setPhone("");
      setService("");
      setDoctorId("");
      setDate("");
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
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="আপনার নাম"
            required
          />

          <label>মোবাইল নম্বর</label>
          <input
            type="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            placeholder="মোবাইল নম্বর"
            required
          />

          <label>সেবা নির্বাচন</label>
          <select
            value={service}
            onChange={e => setService(e.target.value)}
            required
            disabled={dataLoading || services.length === 0}
          >
            <option value="">
              {dataLoading
                ? "সার্ভিস লোড হচ্ছে..."
                : services.length === 0
                ? "কোনো সার্ভিস পাওয়া যায়নি"
                : "সেবা নির্বাচন করুন"}
            </option>

            {services.map(item => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>

          <label>ডাক্তার নির্বাচন</label>
          <select
            value={doctorId}
            onChange={e => setDoctorId(e.target.value)}
            required
            disabled={dataLoading || doctors.length === 0}
          >
            <option value="">
              {dataLoading
                ? "ডাক্তার লোড হচ্ছে..."
                : doctors.length === 0
                ? "কোনো ডাক্তার পাওয়া যায়নি"
                : "ডাক্তার নির্বাচন করুন"}
            </option>

            {doctors.map(item => (
              <option key={item.id} value={item.id}>
                {item.doctor_name}
                {item.specialty ? ` - ${item.specialty}` : ""}
              </option>
            ))}
          </select>

          <label>তারিখ</label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            min={getLocalDate()}
            required
          />

          <button
            type="submit"
            disabled={
              loading ||
              dataLoading ||
              services.length === 0 ||
              doctors.length === 0
            }
          >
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

        <p className="admin-link">
          <a href="/admin">Admin Login</a>
        </p>
      </div>
    </main>
  );
}

// ======================================
// ADMIN DASHBOARD
// ======================================

function AdminPage() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  });

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // প্রত্যেক ডাক্তারের Queue আলাদাভাবে Busy থাকবে।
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

  // ADMIN LOGIN
  async function login(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
        {
          method: "POST",
          headers: {
            apikey: ANON_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error_description ||
          result.msg ||
          result.message ||
          JSON.stringify(result)
        );
      }

      const newSession = {
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        user: result.user,
      };

      const url = new URL(`${SUPABASE_URL}/rest/v1/facilities`);

      url.searchParams.set("select", "id,name,facility_type,owner_id");
      url.searchParams.set("id", `eq.${FACILITY_ID}`);

      const check = await fetch(url, {
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${newSession.access_token}`,
        },
      });

      const checkText = await check.text();

      if (!check.ok) {
        throw new Error(`Facility check error ${check.status}: ${checkText}`);
      }

      const facilities = JSON.parse(checkText);

      if (!facilities.length) {
        throw new Error("Facility পাওয়া যায়নি।");
      }

      if (facilities[0].owner_id !== result.user.id) {
        throw new Error(
          "এই Facility-এর Owner ID আপনার User ID-এর সঙ্গে মিলছে না।"
        );
      }

      setFacility(facilities[0]);

      localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));

      setSession(newSession);
      setPassword("");
      setMessage("Admin Login সফল হয়েছে।");
    } catch (error) {
      setMessage(error.message || "লগইন করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }

  // LOAD DASHBOARD DATA
  async function loadDashboard(activeSession) {
    if (!activeSession?.access_token) return;

    setLoading(true);
    setMessage("");

    try {
      const q = `?select=*&facility_id=eq.${FACILITY_ID}`;

      const [a, d, s, t] = await Promise.all([
        api(`appointments${q}&order=created_at.desc`, activeSession),
        api(`doctors${q}&order=doctor_name.asc`, activeSession),
        api(`services${q}&order=name.asc`, activeSession),
        api(`tokens${q}&order=token_date.desc`, activeSession),
      ]);

      setAppointments(a || []);
      setDoctors(d || []);
      setServices(s || []);
      setTokens(t || []);

      const patientIds = [
        ...new Set(
          (a || []).map(item => item.patient_id).filter(Boolean)
        ),
      ];

      if (patientIds.length > 0) {
        const patientUrl = new URL(`${SUPABASE_URL}/rest/v1/patients`);

        patientUrl.searchParams.set("select", "id,patient_name,phone");
        patientUrl.searchParams.set("facility_id", `eq.${FACILITY_ID}`);
        patientUrl.searchParams.set(
          "id",
          `in.(${patientIds.join(",")})`
        );

        const pResponse = await fetch(patientUrl, {
          headers: {
            apikey: ANON_KEY,
            Authorization: `Bearer ${activeSession.access_token}`,
          },
        });

        if (!pResponse.ok) {
          throw new Error(
            `Patient data error ${pResponse.status}: ${await pResponse.text()}`
          );
        }

        setPatients(await pResponse.json());
      } else {
        setPatients([]);
      }
    } catch (error) {
      setMessage(error.message || "Dashboard লোড করা যায়নি।");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session?.access_token) {
      loadDashboard(session);
    }
  }, [session]);

  // LOGOUT
  async function logout() {
    try {
      await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
        method: "POST",
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${session.access_token}`,
        },
      });
    } catch (error) {
      // Local logout continues.
    }

    localStorage.removeItem(SESSION_KEY);

    setSession(null);
    setFacility(null);
    setAppointments([]);
    setPatients([]);
    setDoctors([]);
    setServices([]);
    setTokens([]);
    setMessage("");
  }

  // UPDATE APPOINTMENT STATUS
  async function updateStatus(id, status) {
    try {
      await api(
        `appointments?id=eq.${id}&facility_id=eq.${FACILITY_ID}`,
        session,
        {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status }),
        }
      );

      setAppointments(old =>
        old.map(item =>
          item.id === id ? { ...item, status } : item
        )
      );

      setMessage("বুকিংয়ের Status আপডেট হয়েছে।");
    } catch (error) {
      setMessage(error.message);
    }
  }

  // SAFE QUEUE STATUS TRANSITION
  async function transitionQueueStatus(id, fromStatus, toStatus) {
    const result = await api(
      `appointments?id=eq.${id}&facility_id=eq.${FACILITY_ID}&status=eq.${fromStatus}`,
      session,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: toStatus }),
      }
    );

    if (!result || result.length === 0) {
      throw new Error(
        "এই বুকিংয়ের Status ইতিমধ্যে পরিবর্তন হয়েছে। Refresh করে আবার চেষ্টা করুন।"
      );
    }

    const updated = result[0];

    setAppointments(old =>
      old.map(item =>
        item.id === id ? { ...item, ...updated } : item
      )
    );

    return updated;
  }

  // ADD SERVICE
  async function addService(e) {
    e.preventDefault();
    if (!serviceName.trim()) return;

    try {
      await api("services", session, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          facility_id: FACILITY_ID,
          name: serviceName.trim(),
          category: serviceCategory.trim() || "general",
          is_active: true,
        }),
      });

      setServiceName("");
      await loadDashboard(session);
      setMessage("নতুন সার্ভিস যোগ হয়েছে।");
    } catch (error) {
      setMessage(error.message);
    }
  }

  // ENABLE / DISABLE SERVICE
  async function toggleService(item) {
    try {
      await api(
        `services?id=eq.${item.id}&facility_id=eq.${FACILITY_ID}`,
        session,
        {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            is_active: !item.is_active,
          }),
        }
      );

      setServices(old =>
        old.map(s =>
          s.id === item.id
            ? { ...s, is_active: !s.is_active }
            : s
        )
      );

      setMessage("সার্ভিসের অবস্থা পরিবর্তন হয়েছে।");
    } catch (error) {
      setMessage(error.message);
    }
  }

  // ADD DOCTOR
  async function addDoctor(e) {
    e.preventDefault();
    if (!doctorName.trim()) return;

    try {
      await api("doctors", session, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          facility_id: FACILITY_ID,
          doctor_name: doctorName.trim(),
          specialty: specialty.trim(),
          available: true,
        }),
      });

      setDoctorName("");
      setSpecialty("");

      await loadDashboard(session);
      setMessage("নতুন ডাক্তার যোগ হয়েছে।");
    } catch (error) {
      setMessage(error.message);
    }
  }

  // LOGIN SCREEN
  if (!session) {
    return (
      <main className="booking-page">
        <div className="booking-card admin-login">
          <h1>MediToken</h1>
          <h2>Admin Login</h2>
          <p>আপনার Facility পরিচালনা করতে লগইন করুন।</p>

          <form onSubmit={login}>
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="আপনার ইমেইল"
              required
            />

            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="আপনার পাসওয়ার্ড"
              required
            />

            <button disabled={loading}>
              {loading ? "অপেক্ষা করুন..." : "Login"}
            </button>
          </form>

          {message && <p role="alert">{message}</p>}

          <p className="admin-link">
            <a href="/">Booking Page</a>
          </p>
        </div>
      </main>
    );
  }

  // DATA LOOKUPS
  const patientById = Object.fromEntries(
    patients.map(p => [p.id, p])
  );

  const doctorById = Object.fromEntries(
    doctors.map(d => [d.id, d])
  );

  const tokenByAppointment = Object.fromEntries(
    tokens.map(t => [t.appointment_id, t])
  );

  const appointmentById = Object.fromEntries(
    appointments.map(a => [a.id, a])
  );

  // ======================================
  // DOCTOR-WISE SMART TOKEN QUEUE
  // ======================================

  const today = getLocalDate();

  const todayTokens = tokens
    .filter(item =>
      String(item.token_date || "").slice(0, 10) === today
    )
    .sort((a, b) =>
      Number(a.token_number) - Number(b.token_number)
    );

  const todayAppointments = appointments.filter(item =>
    String(item.appointment_date || "").slice(0, 10) === today
  );

  // প্রত্যেক ডাক্তারের জন্য আলাদা Queue তৈরি
  const doctorQueues = doctors.map(doctor => {
    const doctorTokens = todayTokens.filter(
      token => token.doctor_id === doctor.id
    );

    const doctorWaiting = doctorTokens.filter(token => {
      const appointment = appointmentById[token.appointment_id];

      return (
        appointment &&
        appointment.doctor_id === doctor.id &&
        String(appointment.status || "").toLowerCase() === "confirmed"
      );
    });

    const doctorServing = todayAppointments
      .filter(item =>
        item.doctor_id === doctor.id &&
        String(item.status || "").toLowerCase() === "in_progress"
      )
      .sort((a, b) => {
        const tokenA = Number(
          tokenByAppointment[a.id]?.token_number || 999999
        );

        const tokenB = Number(
          tokenByAppointment[b.id]?.token_number || 999999
        );

        return tokenA - tokenB;
      });

    const currentAppointment = doctorServing[0] || null;

    const currentToken = currentAppointment
      ? tokenByAppointment[currentAppointment.id]
      : null;

    const currentPatient = currentAppointment
      ? patientById[currentAppointment.patient_id]
      : null;

    const nextToken = doctorWaiting[0] || null;

    const nextAppointment = nextToken
      ? appointmentById[nextToken.appointment_id]
      : null;

    const nextPatient = nextAppointment
      ? patientById[nextAppointment.patient_id]
      : null;

    const completed = todayAppointments.filter(item =>
      item.doctor_id === doctor.id &&
      String(item.status || "").toLowerCase() === "completed"
    );

    return {
      doctor,
      doctorTokens,
      doctorWaiting,
      doctorServing,
      currentAppointment,
      currentToken,
      currentPatient,
      nextToken,
      nextAppointment,
      nextPatient,
      completed,
    };
  });

  const totalWaiting = doctorQueues.reduce(
    (sum, queue) => sum + queue.doctorWaiting.length,
    0
  );

  const totalServing = doctorQueues.reduce(
    (sum, queue) => sum + queue.doctorServing.length,
    0
  );

  const completedToday = todayAppointments.filter(
    item => String(item.status || "").toLowerCase() === "completed"
  );

  const cancelledToday = todayAppointments.filter(
    item => String(item.status || "").toLowerCase() === "cancelled"
  );

  const pendingToday = todayAppointments.filter(
    item => String(item.status || "").toLowerCase() === "pending"
  );

  // CALL NEXT PATIENT FOR SELECTED DOCTOR
  async function callNextPatient(doctorId) {
    if (queueBusy[doctorId]) return;

    const queue = doctorQueues.find(
      item => item.doctor.id === doctorId
    );

    if (!queue) return;

    if (queue.doctorServing.length > 0) {
      setMessage(
        `${queue.doctor.doctor_name}: আগের রোগীকে Complete করুন।`
      );
      return;
    }

    if (!queue.nextToken || !queue.nextAppointment) {
      setMessage("এই ডাক্তারের কোনো অপেক্ষমাণ রোগী নেই।");
      return;
    }

    setQueueBusy(old => ({
      ...old,
      [doctorId]: true,
    }));

    setMessage("");

    try {
      await transitionQueueStatus(
        queue.nextAppointment.id,
        "confirmed",
        "in_progress"
      );

      setMessage(
        `${queue.doctor.doctor_name}: Token #${queue.nextToken.token_number} এখন Now Serving।`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setQueueBusy(old => ({
        ...old,
        [doctorId]: false,
      }));
    }
  }

  // COMPLETE PATIENT FOR SELECTED DOCTOR
  async function completeCurrentPatient(doctorId) {
    if (queueBusy[doctorId]) return;

    const queue = doctorQueues.find(
      item => item.doctor.id === doctorId
    );

    if (!queue?.currentAppointment) return;

    setQueueBusy(old => ({
      ...old,
      [doctorId]: true,
    }));

    setMessage("");

    try {
      const tokenNumber = queue.currentToken?.token_number || "—";

      await transitionQueueStatus(
        queue.currentAppointment.id,
        "in_progress",
        "completed"
      );

      setMessage(
        `${queue.doctor.doctor_name}: Token #${tokenNumber} Completed হয়েছে।`
      );
    } catch (error) {
      setMessage(error.message);
    } finally {
      setQueueBusy(old => ({
        ...old,
        [doctorId]: false,
      }));
    }
  }

  // ======================================
  // ADMIN DASHBOARD
  // ======================================

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <h1>MediToken Admin</h1>
          <p>{facility?.name || "আপনার Facility"}</p>
        </div>

        <div>
          <button
            className="secondary-button"
            onClick={() => loadDashboard(session)}
            disabled={loading}
          >
            {loading ? "লোড হচ্ছে..." : "Refresh"}
          </button>

          <button
            className="secondary-button"
            onClick={logout}
          >
            Logout
          </button>
        </div>
      </header>

      <section className="admin-stats">
        <div>
          <strong>{appointments.length}</strong>
          <span>মোট বুকিং</span>
        </div>

        <div>
          <strong>{doctors.length}</strong>
          <span>ডাক্তার</span>
        </div>

        <div>
          <strong>{services.length}</strong>
          <span>সার্ভিস</span>
        </div>

        <div>
          <strong>{tokens.length}</strong>
          <span>মোট টোকেন</span>
        </div>
      </section>

      {/* DOCTOR-WISE SMART QUEUE */}
      <section className="admin-panel">
        <h2>আজকের Smart Token Queue</h2>
        <p>তারিখ: {today}</p>

        <section className="admin-stats">
          <div>
            <strong>{todayTokens.length}</strong>
            <span>আজকের টোকেন</span>
          </div>

          <div>
            <strong>{totalWaiting}</strong>
            <span>Waiting</span>
          </div>

          <div>
            <strong>{totalServing}</strong>
            <span>Now Serving</span>
          </div>

          <div>
            <strong>{completedToday.length}</strong>
            <span>Completed</span>
          </div>

          <div>
            <strong>{cancelledToday.length}</strong>
            <span>Cancelled</span>
          </div>
        </section>

        <h3>ডাক্তার অনুযায়ী আলাদা Queue</h3>

        {doctorQueues.length === 0 ? (
          <p>এখনো কোনো ডাক্তার যোগ করা হয়নি।</p>
        ) : (
          doctorQueues.map(queue => {
            const doctor = queue.doctor;
            const busy = !!queueBusy[doctor.id];

            return (
              <section
                className="admin-item"
                key={doctor.id}
              >
                <h2>{doctor.doctor_name}</h2>

                <p>
                  {doctor.specialty || "বিশেষত্ব উল্লেখ নেই"}
                </p>

                <p>
                  আজকের টোকেন: {queue.doctorTokens.length}
                </p>

                <div className="admin-stats">
                  <div>
                    <strong>{queue.doctorWaiting.length}</strong>
                    <span>Waiting</span>
                  </div>

                  <div>
                    <strong>{queue.doctorServing.length}</strong>
                    <span>Serving</span>
                  </div>

                  <div>
                    <strong>{queue.completed.length}</strong>
                    <span>Completed</span>
                  </div>
                </div>

                {/* CURRENT PATIENT */}
                <div className="admin-item">
                  <h3>🔔 Now Serving</h3>

                  {queue.currentAppointment ? (
                    <>
                      <h2>
                        Token #{queue.currentToken?.token_number ?? "—"}
                      </h2>

                      <p>
                        রোগী:{" "}
                        {queue.currentPatient?.patient_name || "নাম পাওয়া যায়নি"}
                      </p>

                      <p>
                        মোবাইল: {queue.currentPatient?.phone || "—"}
                      </p>

                      <p>
                        সেবা: {queue.currentAppointment.service_name || "—"}
                      </p>

                      {queue.doctorServing.length > 1 && (
                        <p role="alert">
                          সতর্কতা: এই ডাক্তারের একাধিক In Progress বুকিং রয়েছে।
                        </p>
                      )}

                      <button
                        onClick={() =>
                          completeCurrentPatient(doctor.id)
                        }
                        disabled={busy}
                      >
                        {busy ? "অপেক্ষা করুন..." : "Complete Patient"}
                      </button>
                    </>
                  ) : (
                    <p>এই ডাক্তার এখন কোনো রোগী দেখছেন না।</p>
                  )}
                </div>

                {/* NEXT PATIENT */}
                <div className="admin-item">
                  <h3>⏭️ Next Patient</h3>

                  {queue.nextToken ? (
                    <>
                      <h2>
                        Token #{queue.nextToken.token_number}
                      </h2>

                      <p>
                        রোগী:{" "}
                        {queue.nextPatient?.patient_name || "নাম পাওয়া যায়নি"}
                      </p>

                      <p>
                        মোবাইল: {queue.nextPatient?.phone || "—"}
                      </p>

                      <p>
                        সেবা: {queue.nextAppointment?.service_name || "—"}
                      </p>

                      <button
                        onClick={() => callNextPatient(doctor.id)}
                        disabled={
                          busy ||
                          queue.doctorServing.length > 0 ||
                          !doctor.available
                        }
                      >
                        {busy
                          ? "অপেক্ষা করুন..."
                          : queue.doctorServing.length > 0
                          ? "আগের রোগী শেষ করুন"
                          : !doctor.available
                          ? "ডাক্তার Unavailable"
                          : "Call Next Patient"}
                      </button>
                    </>
                  ) : (
                    <p>এই ডাক্তারের কোনো Confirmed অপেক্ষমাণ রোগী নেই।</p>
                  )}
                </div>

                {/* WAITING QUEUE */}
                <h3>Waiting Queue</h3>

                {queue.doctorWaiting.length === 0 ? (
                  <p>এই ডাক্তারের Waiting Queue খালি।</p>
                ) : (
                  queue.doctorWaiting.map(item => {
                    const appointment =
                      appointmentById[item.appointment_id];

                    const patient =
                      patientById[appointment?.patient_id];

                    return (
                      <article
                        className="admin-item"
                        key={item.id}
                      >
                        <h3>Token #{item.token_number}</h3>

                        <p>
                          রোগী: {patient?.patient_name || "নাম পাওয়া যায়নি"}
                        </p>

                        <p>
                          মোবাইল: {patient?.phone || "—"}
                        </p>

                        <p>
                          সেবা: {appointment?.service_name || "—"}
                        </p>

                        <p>Status: Waiting</p>
                      </article>
                    );
                  })
                )}
              </section>
            );
          })
        )}

        <h3>আজকের Completed রোগী</h3>

        {completedToday.length === 0 ? (
          <p>আজ এখনো কোনো রোগী দেখা শেষ হয়নি।</p>
        ) : (
          completedToday.map(item => (
            <article className="admin-item" key={item.id}>
              <h3>
                Token #{tokenByAppointment[item.id]?.token_number ?? "—"}
              </h3>

              <p>
                রোগী:{" "}
                {patientById[item.patient_id]?.patient_name || "নাম পাওয়া যায়নি"}
              </p>

              <p>
                ডাক্তার:{" "}
                {doctorById[item.doctor_id]?.doctor_name || "—"}
              </p>

              <p>সেবা: {item.service_name || "—"}</p>
              <p>Status: Completed</p>
            </article>
          ))
        )}

        <h3>Pending Confirmation</h3>
        <p>
          {pendingToday.length}টি বুকিং এখনো Confirmed হয়নি।
        </p>

        <p className="admin-message">
          Queue নিয়ম: প্রতিটি ডাক্তারের সিরিয়াল আলাদা।
          Pending বুকিং Confirm না করা পর্যন্ত Waiting Queue-তে আসবে না।
        </p>
      </section>

      {/* ADMIN TABS */}
      <nav className="admin-tabs">
        {[
          ["appointments", "বুকিং"],
          ["doctors", "ডাক্তার"],
          ["services", "সার্ভিস"],
          ["tokens", "টোকেন"],
        ].map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? "active" : ""}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {message && (
        <p className="admin-message" role="status">
          {message}
        </p>
      )}

      {loading && <p>তথ্য লোড হচ্ছে...</p>}

      {/* APPOINTMENTS */}
      {tab === "appointments" && (
        <section className="admin-panel">
          <h2>Appointment Management</h2>

          {appointments.length === 0 ? (
            <p>এখনো কোনো বুকিং নেই।</p>
          ) : (
            appointments.map(item => {
              const patient = patientById[item.patient_id];
              const doctor = doctorById[item.doctor_id];
              const tokenItem = tokenByAppointment[item.id];

              return (
                <article className="admin-item" key={item.id}>
                  <h3>
                    {patient?.patient_name || "রোগীর নাম পাওয়া যায়নি"}
                  </h3>

                  <p>মোবাইল: {patient?.phone || "—"}</p>
                  <p>সেবা: {item.service_name || "—"}</p>
                  <p>তারিখ: {item.appointment_date || "—"}</p>
                  <p>ডাক্তার: {doctor?.doctor_name || "নির্ধারিত নয়"}</p>
                  <p>টোকেন: {tokenItem?.token_number ?? "—"}</p>

                  <label>Status</label>

                  <select
                    value={item.status || "pending"}
                    onChange={e =>
                      updateStatus(item.id, e.target.value)
                    }
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed / Waiting</option>
                    <option value="in_progress">Now Serving</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* SERVICES */}
      {tab === "services" && (
        <section className="admin-panel">
          <h2>Service Management</h2>

          <form onSubmit={addService} className="admin-form">
            <label>সার্ভিসের নাম</label>

            <input
              value={serviceName}
              onChange={e => setServiceName(e.target.value)}
              placeholder="যেমন: সাধারণ চিকিৎসা"
              required
            />

            <label>Category</label>

            <input
              value={serviceCategory}
              onChange={e => setServiceCategory(e.target.value)}
              placeholder="general"
            />

            <button>সার্ভিস যোগ করুন</button>
          </form>

          {services.map(item => (
            <article className="admin-item" key={item.id}>
              <strong>{item.name}</strong>

              <p>
                {item.category} · {item.is_active ? "Active" : "Inactive"}
              </p>

              <button
                className="secondary-button"
                onClick={() => toggleService(item)}
              >
                {item.is_active ? "বন্ধ করুন" : "চালু করুন"}
              </button>
            </article>
          ))}
        </section>
      )}

      {/* DOCTORS */}
      {tab === "doctors" && (
        <section className="admin-panel">
          <h2>Doctor Management</h2>

          <form onSubmit={addDoctor} className="admin-form">
            <label>ডাক্তারের নাম</label>

            <input
              value={doctorName}
              onChange={e => setDoctorName(e.target.value)}
              placeholder="ডাক্তারের নাম"
              required
            />

            <label>বিশেষত্ব</label>

            <input
              value={specialty}
              onChange={e => setSpecialty(e.target.value)}
              placeholder="যেমন: Medicine"
            />

            <button>ডাক্তার যোগ করুন</button>
          </form>

          {doctors.map(item => (
            <article className="admin-item" key={item.id}>
              <strong>{item.doctor_name}</strong>

              <p>{item.specialty || "বিশেষত্ব উল্লেখ নেই"}</p>

              <p>
                {item.available ? "Available" : "Unavailable"}
              </p>
            </article>
          ))}
        </section>
      )}

      {/* TOKENS */}
      {tab === "tokens" && (
        <section className="admin-panel">
          <h2>Token Management</h2>

          {tokens.length === 0 ? (
            <p>কোনো টোকেন নেই।</p>
          ) : (
            tokens
              .slice()
              .sort((a, b) => {
                const dateCompare = String(b.token_date).localeCompare(
                  String(a.token_date)
                );

                if (dateCompare !== 0) return dateCompare;

                const doctorCompare = String(a.doctor_id).localeCompare(
                  String(b.doctor_id)
                );

                if (doctorCompare !== 0) return doctorCompare;

                return Number(a.token_number) - Number(b.token_number);
              })
              .map(item => {
                const appointment =
                  appointmentById[item.appointment_id];

                const patient =
                  patientById[appointment?.patient_id];

                const doctor =
                  doctorById[item.doctor_id];

                return (
                  <article className="admin-item" key={item.id}>
                    <h3>Token #{item.token_number}</h3>

                    <p>তারিখ: {item.token_date}</p>

                    <p>
                      ডাক্তার: {doctor?.doctor_name || "—"}
                    </p>

                    <p>
                      রোগী: {patient?.patient_name || "নাম পাওয়া যায়নি"}
                    </p>

                    <p>সেবা: {appointment?.service_name || "—"}</p>

                    <p>Status: {appointment?.status || "—"}</p>
                  </article>
                );
              })
          )}
        </section>
      )}

      <p className="admin-link">
        <a href="/">Booking Page</a>
      </p>
    </main>
  );
}

// ======================================
// APP ROUTING
// ======================================

export default function App() {
  const isAdmin =
    window.location.pathname.replace(/\/+$/, "") === "/admin";

  return isAdmin ? <AdminPage /> : <BookingPage />;
}
