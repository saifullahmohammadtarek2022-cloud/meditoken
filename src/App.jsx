import React,{useState} from 'react';
import {supabase} from './supabase';
const copy={
 en:{tag:'Healthcare booking, made simple',title:'Your care, one token away.',sub:'Book clinic and dental appointments, reserve pathology tests and access reports securely.',clinic:'Clinic',dental:'Dental',pathology:'Pathology',name:'Patient name',phone:'Mobile number',service:'Choose service',date:'Appointment date',book:'Book appointment',demo:'Demo mode',token:'Your token',success:'Booking request saved.',need:'Complete all fields.',lang:'বাংলা',admin:'Facility dashboard',note:'Connect Supabase to save real bookings.'},
 bn:{tag:'সহজ স্বাস্থ্যসেবা বুকিং',title:'আপনার সেবা, একটি টোকেন দূরে।',sub:'ক্লিনিক ও ডেন্টাল অ্যাপয়েন্টমেন্ট বুক করুন, প্যাথলজি টেস্ট নিন এবং নিরাপদে রিপোর্ট দেখুন।',clinic:'ক্লিনিক',dental:'ডেন্টাল',pathology:'প্যাথলজি',name:'রোগীর নাম',phone:'মোবাইল নম্বর',service:'সেবা নির্বাচন করুন',date:'অ্যাপয়েন্টমেন্টের তারিখ',book:'অ্যাপয়েন্টমেন্ট বুক করুন',demo:'ডেমো মোড',token:'আপনার টোকেন',success:'বুকিং অনুরোধ সংরক্ষিত হয়েছে।',need:'সব তথ্য পূরণ করুন।',lang:'English',admin:'প্রতিষ্ঠান ড্যাশবোর্ড',note:'বাস্তব বুকিং সংরক্ষণে Supabase সংযুক্ত করুন।'}
};
export default function App(){
 const [lang,setLang]=useState('bn'),[type,setType]=useState('clinic'),[name,setName]=useState(''),[phone,setPhone]=useState(''),[service,setService]=useState(''),[date,setDate]=useState(''),[msg,setMsg]=useState(''),[token,setToken]=useState('');
 const t=copy[lang];
 async function book(e){e.preventDefault();setMsg('');if(!name.trim()||!phone.trim()||!service||!date){setMsg(t.need);return;}
  const code='MT-'+Math.floor(1000+Math.random()*9000);setToken(code);
  if(supabase){const {error}=await supabase.from('appointments').insert({patient_name:name,phone,facility_type:type,service_name:service,appointment_date:date,token_number:code,status:'pending'});if(error){setMsg(error.message);return;}}
  setMsg(t.success);
 }
 const wa=`https://wa.me/?text=${encodeURIComponent(`MediToken booking: ${name}, ${service}, ${date}, token ${token}`)}`;
 return <main><header><div className="brand"><span className="logo">✚</span><span>MediToken</span></div><button className="lang" onClick={()=>setLang(lang==='bn'?'en':'bn')}>{t.lang}</button></header>
 <section className="hero"><div className="eyebrow">{t.tag}</div><h1>{t.title}</h1><p>{t.sub}</p><div className="chips"><span>✓ Online token</span><span>✓ Secure reports</span><span>✓ PWA ready</span></div></section>
 <section className="panel"><div className="panelhead"><div><small>BOOKING PORTAL</small><h2>Book a visit</h2></div><span className="live">● {t.demo}</span></div>
 <div className="types">{[['clinic',t.clinic],['dental',t.dental],['pathology',t.pathology]].map(([v,l])=><button key={v} className={type===v?'selected':''} onClick={()=>{setType(v);setService('');}}>{l}</button>)}</div>
 <form onSubmit={book}><label>{t.name}<input value={name} onChange={e=>setName(e.target.value)} placeholder={t.name}/></label><label>{t.phone}<input value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" placeholder="+966..."/></label><label>{t.service}<select value={service} onChange={e=>setService(e.target.value)}><option value="">—</option>{(type==='clinic'?['General consultation','Pediatrics','Dermatology']:type==='dental'?['Dental check-up','Cleaning','Tooth pain']:['Blood test','Urine test','Other laboratory test']).map(s=><option key={s}>{s}</option>)}</select></label><label>{t.date}<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className="primary">{t.book} →</button></form>
 {msg&&<div className="message">{msg}{token&&<strong>{t.token}: {token}</strong>}{token&&<a className="wa" href={wa} target="_blank" rel="noreferrer">Send booking via WhatsApp ↗</a>}</div>}
 <p className="hint">{t.note}</p></section><footer>© 2026 MediToken · Healthcare access platform</footer></main>
}
