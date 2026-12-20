"use client";
/* Public landing page (dark "customer vortex" design). Ported from the design canvas. */
import React, { useEffect, useState } from "react";
import { VortexCanvas } from "@followy/ui";

const MONTHS = [38, 46, 52, 63, 78, 96].map((h, i) => ({ h: h + "%", label: ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][i], delay: (0.1 + i * 0.12) + "s", color: i === 5 ? "#F5B841" : "#0E7C6B" }));
const ROWS = [
  { name: "Nadia Rahman", phone: "01711 000111", level: "Priority", levelBg: "#FCEBC2", levelFg: "#7A5410", courier: "Pathao 9/10", due: "Due now", dueColor: "#C2410C" },
  { name: "Tanvir Ahmed", phone: "01811 000222", level: "Special", levelBg: "#E6F4F1", levelFg: "#0A5F52", courier: "RedX 6/7", due: "Tomorrow", dueColor: "#13212E" },
  { name: "Rina Akter", phone: "01911 000333", level: "Regular", levelBg: "#EEF0F2", levelFg: "#3D4A56", courier: "Steadfast 4/5", due: "In 3 days", dueColor: "#13212E" },
  { name: "Unknown buyer", phone: "01611 000444", level: "Alert", levelBg: "#FFE4E0", levelFg: "#9A2A1E", courier: "Pathao 1/4", due: "Ask why", dueColor: "#C2410C" },
].map((r, i) => ({ ...r, delay: (0.15 + i * 0.15) + "s" }));
const WAVE = Array.from({ length: 28 }, (_, i) => ({ h: (30 + ((i * 37) % 70)) + "%", delay: (-(i % 7) * 0.15) + "s" }));
const FEATURES = [
  { title: "Today's call list", text: "One button shows who to call, message or email today. Assign them to agents in bulk.", icon: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11", tint: "#F5B841" },
  { title: "Courier records", text: "Pathao, RedX and Steadfast consignments with dates, kept apart from chat notes.", icon: "M1 3h15v13H1zM16 8h4l3 3v5h-7M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", tint: "#8EE0CF" },
  { title: "Smart follow-ups", text: "New order: check delivery in 3 days. Delivered: ask for feedback in 7. Followy sets the timer.", icon: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2", tint: "#FF6B5B" },
  { title: "Birthdays and special dates", text: "Remember every birthday and anniversary, right inside the reminders.", icon: "M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z", tint: "#F5B841" },
  { title: "Agents with access control", text: "Each agent sees only the customers you give them. Pause or reset anyone in a click.", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8", tint: "#8EE0CF" },
  { title: "Customer timeline", text: "Orders, calls, voice notes and courier records for one customer, in order, on one page.", icon: "M3 12h4l3-8 4 16 3-8h4", tint: "#FF6B5B" },
  { title: "Reports and export", text: "Sales, follow-ups and team results for 7, 30 or 90 days. Export customers to Excel any time.", icon: "M3 3v18h18M7 15l4-4 3 3 5-6", tint: "#8EE0CF" },
  { title: "Works on your phone", text: "Call, update and add orders from any phone. No app to install.", icon: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01", tint: "#F5B841" },
].map((f, i) => ({ ...f, delay: i * 0.08 + "s" }));
const TAB_META = [
  { num: "01", label: "Business growth", sub: "Repeat sales, month by month" },
  { num: "02", label: "Customer data", sub: "Every buyer on one timeline" },
  { num: "03", label: "AI behind it", sub: "Voice notes to next steps" },
];
const WORDS = ["brand", "shop", "Facebook page", "team", "store"];

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

const fmt = (n: number) => n.toLocaleString("en-US");

export function Landing({ base, perAgent, trialDays, vendorUrl }: { base: number; perAgent: number; trialDays: number; vendorUrl: string }) {
  const reduced = useReducedMotion();
  const [word, setWord] = useState(0);
  const [slide, setSlide] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setWord((w) => (w + 1) % WORDS.length), 2400);
    return () => clearInterval(t);
  }, [reduced]);
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setSlide((s) => (s + 1) % 3), 6000);
    return () => clearInterval(t);
  }, [reduced, tick]);
  const playing = !reduced;
  const words = WORDS.map((text, i) => ({ text, show: i === word }));
  const tabs = TAB_META.map((t, i) => ({ ...t, selected: i === slide, showBar: i === slide && playing,
    bg: i === slide ? "#0E7C6B" : "#121C25", fg: "#F7F3EC", border: i === slide ? "#0E7C6B" : "rgba(255,255,255,.1)",
    pick: () => { setSlide(i); setTick((x) => x + 1); } }));
  const months = MONTHS, rows = ROWS, wave = WAVE, features = FEATURES;
  const showGrowth = slide === 0, showData = slide === 1, showAi = slide === 2;
  return (
<div style={{ background: "#0A1118", color: "#F7F3EC", fontFamily: "var(--font-inter), system-ui, sans-serif", overflowX: "hidden" }}>
<section style={{ position: "relative", minHeight: "860px", overflow: "hidden", display: "flex", flexDirection: "column" }}>
<VortexCanvas />
<div aria-hidden="true" style={{ position: "absolute", inset: "0", background: "radial-gradient(ellipse 14% 22% at 50% 62%, rgba(142,224,207,.16), rgba(142,224,207,0) 100%)" }}></div>
<div aria-hidden="true" style={{ position: "absolute", inset: "0", background: "radial-gradient(ellipse 44% 36% at 50% 40%, rgba(10,17,24,.82), rgba(10,17,24,0) 100%)" }}></div>

<nav aria-label="Main" className="m-nav" style={{ position: "relative", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "14px 26px", padding: "18px clamp(16px, 2vw, 28px)" }}>
<img className="m-logo" src="/brand/followy-on-dark.svg" alt="Followy" style={{ height: "30px", width: "auto" }} />
<div className="m-hide" style={{ display: "flex", flexWrap: "wrap", gap: "22px", fontSize: "15px", fontWeight: "600" }}>
<a href="#features" style={{ color: "#E6ECEB", textDecoration: "none" }}>Features</a>
<a href="#showcase" style={{ color: "#E6ECEB", textDecoration: "none" }}>How it works</a>
<a href="#pricing" style={{ color: "#E6ECEB", textDecoration: "none" }}>Pricing</a>
</div>
<div className="m-navbtn" style={{ display: "flex", gap: "8px", marginLeft: "auto" }}>
<a href={`${vendorUrl}/login`} style={{ background: "#1A242D", color: "#FFFFFF", textDecoration: "none", fontWeight: "600", fontSize: "14px", padding: "11px 16px", borderRadius: "10px" }}>Log in</a>
<a href="/signup" style={{ background: "#FFFFFF", color: "#13212E", textDecoration: "none", fontWeight: "700", fontSize: "14px", padding: "11px 16px", borderRadius: "10px" }}>Start free trial</a>
</div>
</nav>

<div style={{ position: "relative", flex: "1", display: "flex", flexDirection: "column", alignItems: "center", padding: "0 20px" }}>
<p className="vx-in m-eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: "10px", margin: "clamp(56px, 9vh, 96px) 0 0", padding: "7px 14px", borderRadius: "999px", background: "rgba(14,124,107,.28)", border: "1px solid rgba(142,224,207,.25)", color: "#8EE0CF", fontSize: "13px", fontWeight: "600" }}><span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#FF6B5B" }}></span>Repeat-customer CRM for Bangladeshi e-commerce</p>
<h1 className="vx-in" style={{ margin: "20px 0 0", maxWidth: "880px", textAlign: "center", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "clamp(36px, 4.6vw, 62px)", lineHeight: "1.08", letterSpacing: "-.025em" }}>Smart follow-ups for every customer of your<br />
{words.map((w, $index) => (<React.Fragment key={$index}>{w.show && (<><span className="vx-word" style={{ display: "inline-block", paddingBottom: ".08em" }}>{w.text}</span></>)}</React.Fragment>))}
</h1>
<p className="vx-in" style={{ margin: "20px 0 0", maxWidth: "620px", textAlign: "center", fontSize: "18px", lineHeight: "1.6", color: "#D3DCDA", animationDelay: ".15s" }}>Followy keeps every customer, order and courier record in one place, tells your team who to call today, and turns voice notes into AI summaries. Grow from the customers you already have.</p>
<div className="vx-in m-cta" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "12px", marginTop: "28px", animationDelay: ".3s" }}>
<a href="/signup" style={{ background: "#0E7C6B", color: "#FFFFFF", textDecoration: "none", fontWeight: "700", fontSize: "16px", padding: "16px 24px", borderRadius: "12px" }}>Start your {trialDays}-day free trial</a>
<a href="#showcase" style={{ color: "#FFFFFF", textDecoration: "none", fontWeight: "600", fontSize: "16px", padding: "15px 22px", border: "1px solid rgba(255,255,255,.22)", borderRadius: "12px", background: "rgba(10,17,24,.65)", backdropFilter: "blur(8px)" }}>Watch it work</a>
</div>
<p className="vx-in" style={{ margin: "16px 0 48px", padding: "6px 12px", borderRadius: "999px", background: "rgba(10,17,24,.75)", textAlign: "center", fontSize: "14px", color: "#C9D3D1", animationDelay: ".4s" }}>Free for {trialDays} days · ৳{fmt(base)} a month after · Bangla voice notes supported</p>
</div>
{/* marquee */}
<div style={{ position: "relative", borderTop: "1px solid rgba(255,255,255,.08)", background: "rgba(10,17,24,.6)", overflow: "hidden", padding: "18px 0" }}>
<div className="fw-marquee" style={{ display: "flex", width: "max-content", gap: "44px", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "700", fontSize: "18px", color: "#9FB0AD", whiteSpace: "nowrap" }}>
<span>Pathao</span><span style={{ color: "#FF6B5B" }}>●</span><span>RedX</span><span style={{ color: "#FF6B5B" }}>●</span><span>Steadfast</span><span style={{ color: "#FF6B5B" }}>●</span><span>Today's call list</span><span style={{ color: "#FF6B5B" }}>●</span><span>AI voice summaries</span><span style={{ color: "#FF6B5B" }}>●</span><span>Birthday reminders</span><span style={{ color: "#FF6B5B" }}>●</span><span>Delivery ratings</span><span style={{ color: "#FF6B5B" }}>●</span><span>Pathao</span><span style={{ color: "#FF6B5B" }}>●</span><span>RedX</span><span style={{ color: "#FF6B5B" }}>●</span><span>Steadfast</span><span style={{ color: "#FF6B5B" }}>●</span><span>Today's call list</span><span style={{ color: "#FF6B5B" }}>●</span><span>AI voice summaries</span><span style={{ color: "#FF6B5B" }}>●</span><span>Birthday reminders</span><span style={{ color: "#FF6B5B" }}>●</span><span>Delivery ratings</span><span style={{ color: "#FF6B5B" }}>●</span>
</div>
</div>
</section>

{/* SHOWCASE SLIDER */}
<section id="showcase" style={{ maxWidth: "1240px", margin: "0 auto", padding: "48px 24px 40px" }}>
<div style={{ textAlign: "center", maxWidth: "720px", margin: "0 auto" }}>
<p style={{ margin: "0", fontSize: "13px", fontWeight: "700", letterSpacing: ".12em", color: "#8EE0CF" }}>SEE FOLLOWY WORK</p>
<h2 style={{ margin: "12px 0 0", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "clamp(30px, 3.6vw, 46px)", lineHeight: "1.1" }}>Growth, customer data and AI, working together</h2>
</div>
<div role="tablist" aria-label="Showcase" className="m-tabs" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginTop: "24px" }}>
{tabs.map((t, $index) => (<React.Fragment key={$index}>
<button role="tab" aria-selected={t.selected} onClick={t.pick} style={{ position: "relative", overflow: "hidden", textAlign: "left", cursor: "pointer", border: `1px solid ${t.border}`, background: t.bg, color: t.fg, borderRadius: "16px", padding: "16px 18px", font: "inherit" }}>
<span style={{ display: "block", fontSize: "12px", fontWeight: "700", letterSpacing: ".08em", opacity: ".75" }}>{t.num}</span>
<span className="m-tablabel" style={{ display: "block", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "19px", marginTop: "4px" }}>{t.label}</span>
<span className="m-sub" style={{ display: "block", fontSize: "14px", marginTop: "4px", opacity: ".85" }}>{t.sub}</span>
{t.showBar && (<><span className="fw-bar" style={{ position: "absolute", left: "0", bottom: "0", height: "4px", width: "100%", background: "#F5B841" }}></span></>)}
</button>
</React.Fragment>))}
</div>

<div style={{ marginTop: "14px", background: "#111B24", border: "1px solid rgba(255,255,255,.08)", color: "#F7F3EC", borderRadius: "24px", padding: "clamp(18px, 3vw, 30px)", minHeight: "400px", boxSizing: "border-box" }}>

{showGrowth && (<>
<div style={{ display: "flex", flexWrap: "wrap", gap: "40px", alignItems: "center" }}>
<div className="fw-in" style={{ flex: "1 1 300px", minWidth: "0" }}>
<h3 style={{ margin: "0", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "32px", lineHeight: "1.15" }}>Watch repeat sales climb</h3>
<p style={{ margin: "14px 0 0", fontSize: "17px", lineHeight: "1.6", color: "#C9D3D1" }}>Every follow-up, every delivered order and every return lands in one report. See which month, which agent and which customers bring sales back.</p>
<ul style={{ margin: "20px 0 0", padding: "0", listStyle: "none", display: "grid", gap: "10px", fontSize: "15px" }}>
<li>✓ Ordered vs delivered amount, per customer</li><li>✓ Team table: who called, who sold</li><li>✓ 7, 30 and 90-day views</li>
</ul>
</div>
<div style={{ flex: "1.3 1 420px", minWidth: "0", background: "#1B2C3A", borderRadius: "18px", padding: "22px" }}>
<div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#9FB0AD" }}><span>Delivered amount by month</span><span>Example data</span></div>
<div style={{ display: "flex", alignItems: "flex-end", gap: "14px", height: "240px", marginTop: "18px" }}>
{months.map((m, $index) => (<React.Fragment key={$index}>
<div style={{ flex: "1", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", height: "100%", justifyContent: "flex-end" }}>
<div className="fw-rise" style={{ width: "100%", height: m.h, background: m.color, borderRadius: "8px 8px 4px 4px", animationDelay: m.delay }}></div>
<span style={{ fontSize: "12px", color: "#9FB0AD" }}>{m.label}</span>
</div>
</React.Fragment>))}
</div>
</div>
</div>
</>)}

{showData && (<>
<div style={{ display: "flex", flexWrap: "wrap", gap: "40px", alignItems: "center" }}>
<div className="fw-in" style={{ flex: "1 1 300px", minWidth: "0" }}>
<h3 style={{ margin: "0", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "32px", lineHeight: "1.15" }}>Know every customer at a glance</h3>
<p style={{ margin: "14px 0 0", fontSize: "17px", lineHeight: "1.6", color: "#C9D3D1" }}>Phone or email becomes the customer ID, duplicates merge by themselves, and every order, courier record and follow-up sits on one timeline.</p>
<ul style={{ margin: "20px 0 0", padding: "0", listStyle: "none", display: "grid", gap: "10px", fontSize: "15px" }}>
<li>✓ Priority, Special, Regular, Alert and Fake levels</li><li>✓ Delivery rating from real delivered vs returned</li><li>✓ Red timer the moment a follow-up is due</li>
</ul>
</div>
<div style={{ flex: "1.3 1 420px", minWidth: "0", background: "#FFFFFF", color: "#13212E", borderRadius: "18px", padding: "8px 0", overflowX: "auto" }}>
<div style={{ minWidth: "520px" }}>
<div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 1.1fr", gap: "12px", padding: "12px 18px", fontSize: "12px", fontWeight: "700", color: "#5B6B78", borderBottom: "1px solid #E8E1D6" }}><span>Customer</span><span>Level</span><span>Courier record</span><span>Next follow-up</span></div>
{rows.map((r, $index) => (<React.Fragment key={$index}>
<div className="fw-in" style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr 1.1fr", gap: "12px", alignItems: "center", padding: "13px 18px", borderBottom: "1px solid #F0EAE0", fontSize: "14px", animationDelay: r.delay }}>
<span><strong style={{ display: "block" }}>{r.name}</strong><span style={{ color: "#5B6B78", fontSize: "13px" }}>{r.phone}</span></span>
<span><span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "999px", fontSize: "12px", fontWeight: "700", background: r.levelBg, color: r.levelFg }}>{r.level}</span></span>
<span style={{ fontWeight: "600" }}>{r.courier}</span>
<span style={{ fontWeight: "700", color: r.dueColor }}>{r.due}</span>
</div>
</React.Fragment>))}
</div>
</div>
</div>
</>)}

{showAi && (<>
<div style={{ display: "flex", flexWrap: "wrap", gap: "40px", alignItems: "center" }}>
<div className="fw-in" style={{ flex: "1 1 300px", minWidth: "0" }}>
<h3 style={{ margin: "0", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "32px", lineHeight: "1.15" }}>AI listens, so your team can sell</h3>
<p style={{ margin: "14px 0 0", fontSize: "17px", lineHeight: "1.6", color: "#C9D3D1" }}>Record a voice note after the call, in Bangla or English. Followy writes a short summary on the customer's timeline, reads the mood and suggests the next call.</p>
</div>
<div style={{ flex: "1.3 1 420px", minWidth: "0", display: "grid", gap: "14px" }}>
<div style={{ background: "#1B2C3A", borderRadius: "18px", padding: "18px 20px", display: "flex", alignItems: "center", gap: "16px" }}>
<span className="fw-pulse" style={{ flex: "none", width: "46px", height: "46px", borderRadius: "50%", background: "#FF6B5B", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#13212E" strokeWidth="2" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v5" /></svg></span>
<div aria-hidden="true" style={{ flex: "1", display: "flex", alignItems: "center", gap: "4px", height: "46px" }}>
{wave.map((w, $index) => (<React.Fragment key={$index}><span className="fw-wave" style={{ flex: "1", height: w.h, background: "#8EE0CF", borderRadius: "3px", animationDelay: w.delay }}></span></React.Fragment>))}
</div>
<span style={{ fontSize: "13px", color: "#9FB0AD" }}>0:42</span>
</div>
<div className="fw-in" style={{ background: "#F7F3EC", color: "#13212E", borderRadius: "18px", padding: "20px", animationDelay: ".4s" }}>
<div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", fontSize: "12px", fontWeight: "700", color: "#0A5F52" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" /></svg>AI SUMMARY<span style={{ marginLeft: "auto", background: "#E6F4F1", padding: "4px 10px", borderRadius: "999px" }}>Mood: Happy</span></div>
<p style={{ margin: "10px 0 0", fontSize: "16px", lineHeight: "1.55" }}>Received the kurti, loves the fabric. Wants the same design in blue for Eid and asked about a bundle price.</p>
</div>
<div className="fw-in" style={{ background: "#0E7C6B", color: "#FFFFFF", borderRadius: "18px", padding: "16px 20px", display: "flex", alignItems: "center", gap: "12px", animationDelay: ".8s" }}>
<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
<span style={{ fontWeight: "600" }}>Next call: Sunday, 5 PM · share the blue design and bundle offer</span>
</div>
</div>
</div>
</>)}
</div>
</section>

{/* FEATURES */}
<section id="features" style={{ background: "#0D161E", borderTop: "1px solid rgba(255,255,255,.06)", borderBottom: "1px solid rgba(255,255,255,.06)" }}>
<div style={{ maxWidth: "1240px", margin: "0 auto", padding: "44px 24px" }}>
<h2 style={{ margin: "0", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "clamp(22px, 2.5vw, 32px)", lineHeight: "1.2" }}>Everything a repeat-sales team needs, nothing it doesn't</h2>
<div className="m-feat" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "14px", marginTop: "22px" }}>
{features.map((f, $index) => (<React.Fragment key={$index}>
<div className="fw-in m-card" style={{ border: "1px solid rgba(255,255,255,.08)", borderRadius: "18px", padding: "20px", background: "#121C25", animationDelay: f.delay }}>
<span style={{ width: "44px", height: "44px", borderRadius: "12px", background: f.tint, display: "flex", alignItems: "center", justifyContent: "center", color: "#13212E" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={f.icon} /></svg></span>
<h3 style={{ margin: "16px 0 0", fontSize: "18px", fontWeight: "700" }}>{f.title}</h3>
<p style={{ margin: "8px 0 0", fontSize: "15px", lineHeight: "1.55", color: "#AEBAB8" }}>{f.text}</p>
</div>
</React.Fragment>))}
</div>
</div>
</section>

{/* PRIVACY + PRICING */}
<section id="pricing" style={{ maxWidth: "1240px", margin: "0 auto", padding: "44px 24px", display: "flex", flexWrap: "wrap", gap: "16px" }}>
<div style={{ flex: "1 1 420px", minWidth: "0", background: "#121C25", border: "1px solid rgba(255,255,255,.08)", color: "#F7F3EC", borderRadius: "24px", padding: "28px", position: "relative", overflow: "hidden" }}>
<svg aria-hidden="true" width="180" height="180" viewBox="0 0 24 24" fill="none" stroke="rgba(142,224,207,.12)" strokeWidth="1.2" style={{ position: "absolute", right: "-24px", bottom: "-24px" }}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
<p style={{ margin: "0", fontSize: "13px", fontWeight: "700", letterSpacing: ".12em", color: "#8EE0CF" }}>YOUR DATA STAYS YOURS</p>
<h2 style={{ margin: "12px 0 0", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "32px", lineHeight: "1.15" }}>Even we can't read your customer list</h2>
<p style={{ margin: "14px 0 0", fontSize: "17px", lineHeight: "1.6", color: "#C9D3D1", maxWidth: "460px" }}>Each brand's data is locked with its own key and kept apart from every other brand. The Followy team only sees how many customers you have, never who they are.</p>
</div>
<div style={{ flex: "1 1 360px", minWidth: "0", background: "linear-gradient(180deg, #13262A, #121C25)", border: "2px solid #0E7C6B", borderRadius: "24px", padding: "28px", display: "flex", flexDirection: "column", gap: "14px" }}>
<p style={{ margin: "0", fontSize: "13px", fontWeight: "700", letterSpacing: ".12em", color: "#8EE0CF" }}>ONE SIMPLE PLAN</p>
<div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}><span style={{ fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "54px" }}>৳{fmt(base)}</span><span style={{ color: "#AEBAB8" }}>/ month</span></div>
<p style={{ margin: "0", fontSize: "16px", color: "#C9D3D1" }}>plus ৳{fmt(perAgent)} a month for each agent. First {trialDays} days free.</p>
<a href="/signup" style={{ marginTop: "8px", background: "#FF6B5B", color: "#13212E", textDecoration: "none", fontWeight: "700", textAlign: "center", padding: "16px 20px", borderRadius: "12px" }}>Start free trial</a>
</div>
</section>

{/* FINAL CTA */}
<section style={{ maxWidth: "1240px", margin: "0 auto", padding: "0 24px 44px" }}>
<div className="m-ctabox" style={{ background: "#121C25", border: "1px solid rgba(255,255,255,.1)", borderRadius: "24px", padding: "30px 32px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "20px", boxShadow: "0 30px 60px rgba(0,0,0,.35)" }}>
<div style={{ flex: "1 1 520px", minWidth: "0" }}>
<h2 style={{ margin: "0", fontFamily: "var(--font-montserrat), sans-serif", fontWeight: "800", fontSize: "clamp(24px, 2.6vw, 34px)", lineHeight: "1.15" }}>Your next sale is a customer you already have.</h2>
<p style={{ margin: "8px 0 0", fontSize: "16px", color: "#AEBAB8" }}>Free for {trialDays} days, then ৳{fmt(base)} a month plus ৳{fmt(perAgent)} per agent.</p>
</div>
<a href="/signup" style={{ background: "#0E7C6B", color: "#FFFFFF", textDecoration: "none", fontWeight: "700", fontSize: "17px", padding: "17px 26px", borderRadius: "12px" }}>Open your Followy account</a>
</div>
</section>
<footer style={{ position: "relative", background: "#05090D", color: "#AEBAB8", overflow: "hidden" }}>
<div className="ft-stars" aria-hidden="true" style={{ position: "relative", height: "clamp(340px, 34vw, 500px)", overflow: "hidden" }}>
<div aria-hidden="true" style={{ position: "absolute", left: "50%", top: "clamp(120px, 12vw, 170px)", width: "max(1500px, 150%)", aspectRatio: "1", transform: "translateX(-50%)", borderRadius: "50%", boxShadow: "0 0 140px 40px rgba(142,224,207,.32), 0 0 50px 8px rgba(160,240,225,.65)" }}></div>
<div className="ft-earth" aria-hidden="true" style={{ position: "absolute", left: "50%", top: "clamp(120px, 12vw, 170px)", width: "max(1500px, 150%)", aspectRatio: "1", transform: "translateX(-50%)", borderRadius: "50%", backgroundColor: "#0A3A42" }}></div>
<div aria-hidden="true" style={{ position: "absolute", left: "50%", top: "clamp(120px, 12vw, 170px)", width: "max(1500px, 150%)", aspectRatio: "1", transform: "translateX(-50%)", borderRadius: "50%", background: "radial-gradient(circle at 50% 8%, rgba(142,224,207,.35), rgba(14,124,107,.12) 14%, rgba(5,9,13,0) 26%), radial-gradient(circle at 50% 50%, rgba(5,9,13,0) 58%, rgba(5,9,13,.55) 68%)", boxShadow: "inset 0 18px 50px rgba(180,255,240,.45)" }}></div>
<div aria-hidden="true" style={{ position: "absolute", left: "0", right: "0", bottom: "0", height: "45%", background: "linear-gradient(180deg, rgba(5,9,13,0), #05090D)" }}></div>
<div className="ft-cards" style={{ position: "absolute", left: "50%", bottom: "clamp(24px, 4vw, 56px)", transform: "translateX(-50%)", width: "min(1000px, calc(100% - 32px))", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px" }}>
<div style={{ background: "rgba(6,30,38,.55)", border: "1px solid rgba(142,224,207,.4)", borderRadius: "14px", padding: "14px 12px", textAlign: "center", backdropFilter: "blur(8px)" }}><div style={{ color: "#FFFFFF", fontWeight: "700", fontSize: "16px" }}>{trialDays} days free</div><div style={{ fontSize: "12.5px", marginTop: "4px", color: "#B9C9C6" }}>Try every feature first</div></div>
<div style={{ background: "rgba(6,30,38,.55)", border: "1px solid rgba(142,224,207,.4)", borderRadius: "14px", padding: "14px 12px", textAlign: "center", backdropFilter: "blur(8px)" }}><div style={{ color: "#FFFFFF", fontWeight: "700", fontSize: "16px" }}>৳{fmt(base)} a month</div><div style={{ fontSize: "12.5px", marginTop: "4px", color: "#B9C9C6" }}>plus ৳{fmt(perAgent)} per agent</div></div>
<div style={{ background: "rgba(6,30,38,.55)", border: "1px solid rgba(142,224,207,.4)", borderRadius: "14px", padding: "14px 12px", textAlign: "center", backdropFilter: "blur(8px)" }}><div style={{ color: "#FFFFFF", fontWeight: "700", fontSize: "16px" }}>Pathao · RedX · Steadfast</div><div style={{ fontSize: "12.5px", marginTop: "4px", color: "#B9C9C6" }}>Courier records in one place</div></div>
<div style={{ background: "rgba(6,30,38,.55)", border: "1px solid rgba(142,224,207,.4)", borderRadius: "14px", padding: "14px 12px", textAlign: "center", backdropFilter: "blur(8px)" }}><div style={{ color: "#FFFFFF", fontWeight: "700", fontSize: "16px" }}>Bangla &amp; English</div><div style={{ fontSize: "12.5px", marginTop: "4px", color: "#B9C9C6" }}>Voice notes to AI summaries</div></div>
</div>
</div>

<div style={{ maxWidth: "1000px", margin: "0 auto", padding: "36px 20px 28px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "24px", fontSize: "14px" }}>
<div><div style={{ color: "#FFFFFF", fontWeight: "700", marginBottom: "12px" }}>Product</div><div style={{ display: "grid", gap: "10px" }}><a href="#features" style={{ color: "#AEBAB8", textDecoration: "none" }}>Features</a><a href="#showcase" style={{ color: "#AEBAB8", textDecoration: "none" }}>See it work</a><a href="#pricing" style={{ color: "#AEBAB8", textDecoration: "none" }}>Pricing</a></div></div>
<div><div style={{ color: "#FFFFFF", fontWeight: "700", marginBottom: "12px" }}>Get started</div><div style={{ display: "grid", gap: "10px" }}><a href="/signup" style={{ color: "#AEBAB8", textDecoration: "none" }}>Start free trial</a><a href={`${vendorUrl}/login`} style={{ color: "#AEBAB8", textDecoration: "none" }}>Log in</a></div></div>
<div><div style={{ color: "#FFFFFF", fontWeight: "700", marginBottom: "12px" }}>Your data</div><div style={{ display: "grid", gap: "10px" }}><span>Locked per brand</span><span>Only you can read it</span></div></div>
<div><div style={{ color: "#FFFFFF", fontWeight: "700", marginBottom: "12px" }}>Legal</div><div style={{ display: "grid", gap: "10px" }}><a href="/terms" style={{ color: "#AEBAB8", textDecoration: "none" }}>Terms</a><a href="/privacy" style={{ color: "#AEBAB8", textDecoration: "none" }}>Privacy</a></div></div>
</div>
<div style={{ borderTop: "1px solid rgba(255,255,255,.07)" }}>
<div style={{ maxWidth: "1000px", margin: "0 auto", padding: "18px 20px", display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "10px", fontSize: "13px" }}>
<a href="/terms" style={{ color: "#C9D3D1", textDecoration: "none" }}>Terms</a><span>© 2026 Followy</span><a href="/privacy" style={{ color: "#C9D3D1", textDecoration: "none" }}>Privacy</a>
</div>
</div>
<div aria-hidden="true" style={{ position: "relative", height: "clamp(110px, 17vw, 250px)", overflow: "hidden" }}>
<div style={{ position: "absolute", left: "0", right: "0", bottom: "-40%", height: "120%", background: "radial-gradient(ellipse 65% 75% at 50% 100%, rgba(30,190,150,.85), rgba(14,124,107,0) 70%)" }}></div>
<img className="ft-word" src="/brand/followy-wordmark-white.svg" alt="" style={{ position: "absolute", left: "50%", bottom: "-12%", transform: "translateX(-50%)", width: "min(1100px, 92%)", height: "auto", opacity: ".5" }} />
</div>
</footer>
</div>
  );
}
