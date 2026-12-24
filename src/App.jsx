import React, {useState} from 'react';
import {supabase} from './supabase';

export default function App() {
  const [name,setName] = useState('');
  const [phone,setPhone] = useState('');
  const [service,setService] = useState('');
  const [date,setDate] = useState('');
  const [msg,setMsg] = useState('');

  async function book(e) {
    e.preventDefault();
    setMsg('');

    if (!name || !phone || !service || !date) {
      setMsg('সব তথ্য পূরণ করুন');
      return;
    }

    setMsg('বুকিং সিস্টেম প্রস্তুত হচ্ছে।');
  }

  return (
    <main style={{maxWidth:450,margin:'30px auto',padding:20,fontFamily:'Arial'}}>
      <h1>MediToken</h1>
      <h2>অ্যাপয়েন্টমেন্ট বুকিং</h2>

      <form onSubmit={book}>
        <p>রোগীর নাম</p>
        <input value={name} onChange={e=>setName(e.target.value)} required />

        <p>মোবাইল নম্বর</p>
        <input value={phone} onChange={e=>setPhone(e.target.value)} required />

        <p>সেবা নির্বাচন</p>
        <select value={service} onChange={e=>setService(e.target.value)} required>
          <option value="">নির্বাচন করুন</option>
          <option>General consultation</option>
          <option>Dental check-up</option>
          <option>Blood test</option>
        </select>

        <p>তারিখ</p>
        <input type="date" value={date} onChange={e=>setDate(e.target.value)} required />

        <p>
          <button type="submit">বুকিং করুন</button>
        </p>
      </form>

      {msg && <p>{msg}</p>}
    </main>
  );
}
