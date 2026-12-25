
import React, { useState } from "react";
import "./style.css";

export default function App() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState("");
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState(null);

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
            "apikey": import.meta.env.VITE_SUPABASE_ANON_KEY,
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
          >
            <option value="">সেবা নির্বাচন করুন</option>
            <option value="General consultation">ডাক্তার দেখানো</option>
            <option value="Dental check-up">ডেন্টাল চেকআপ</option>
            <option value="Blood test">রক্ত পরীক্ষা</option>
          </select>

          <label>তারিখ</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min={new Date().toISOString().split("T")[0]}
            required
          />

          <button type="submit" disabled={loading}>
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
