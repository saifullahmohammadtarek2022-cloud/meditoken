
import React, { useState, useEffect } from "react";
import "./style.css";

const FACILITY_ID = "1d869664-9b68-439f-be79-fe01f5400ec1";

function getLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function App() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState("");
  const [date, setDate] = useState("");
  const [services, setServices] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState(null);

  useEffect(() => {
    async function loadServices() {
      try {
        const url = new URL(
          `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/services`
        );

        url.searchParams.set("select", "id,name,category");
        url.searchParams.set("facility_id", `eq.${FACILITY_ID}`);
        url.searchParams.set("is_active", "eq.true");
        url.searchParams.set("order", "name.asc");

        const response = await fetch(url, {
          headers: {
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          },
        });

        if (!response.ok) {
          throw new Error("সার্ভিস লোড করা যায়নি।");
        }

        const data = await response.json();
        setServices(data);
      } catch (error) {
        setMessage(error.message || "সার্ভিস লোড করতে সমস্যা হয়েছে।");
      } finally {
        setServicesLoading(false);
      }
    }

    loadServices();
  }, []);

  async function book(e) {
    e.preventDefault();
    setMessage("");
    setToken(null);

    if (!name.trim() || !phone.trim() || !service || !date) {
      setMessage("সব তথ্য পূরণ করুন।");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/booking`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
          },
          body: JSON.stringify({
            name: name.trim(),
            phone: phone.trim(),
            service,
            date,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "বুকিং করা যায়নি।");
      }

      setToken(result.token);
      setMessage("আপনার বুকিং সফল হয়েছে!");
      setName("");
      setPhone("");
      setService("");
      setDate("");
    } catch (error) {
      setMessage(error.message || "সমস্যা হয়েছে। আবার চেষ্টা করুন।");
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
            onChange={(e) => setName(e.target.value)}
            placeholder="আপনার নাম"
            required
          />

          <label>মোবাইল নম্বর</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="মোবাইল নম্বর"
            required
          />

          <label>সেবা নির্বাচন</label>
          <select
            value={service}
            onChange={(e) => setService(e.target.value)}
            required
            disabled={servicesLoading || services.length === 0}
          >
            <option value="">
              {servicesLoading
                ? "সার্ভিস লোড হচ্ছে..."
                : services.length === 0
                ? "কোনো সার্ভিস পাওয়া যায়নি"
                : "সেবা নির্বাচন করুন"}
            </option>

            {services.map((item) => (
              <option key={item.id} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>

          <label>তারিখ</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min={getLocalDate()}
            required
          />

          <button
            type="submit"
            disabled={loading || servicesLoading || services.length === 0}
          >
            {loading ? "অপেক্ষা করুন..." : "Book Appointment"}
          </button>
        </form>

        {message && <p role="status">{message}</p>}

        {token !== null && (
          <div>
            <h2>আপনার Token Number</h2>
            <h1>{token}</h1>
          </div>
        )}
      </div>
    </main>
  );
}
