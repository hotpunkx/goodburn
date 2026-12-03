"use client";

/* GoodBurn / BillSwipe — Human Crowd Requester Hero
   Open Peeps (CC0) walking crowd + canvas settlement beams.
   When a requester's bill signal pops over them, the GoodBurn engine targets
   their distress request, types their 280-char story, beams USDC along an arc
   to their wallet on Arc Blockchain, and the cleared bill confirmation flips open. */
import React, { useEffect, useRef } from "react";
import { animate, stagger } from "motion";
import { ArrowRight, FileText, Receipt, Sparkles } from "lucide-react";
import { PEEP_COUNT, placePeep, stepPeep } from "./peep-movement";

const DEFAULT_MARK = "/goodburn-icon-white.svg";
const DEFAULT_LOGO = "/goodburn-icon-primary.svg";

export type Reach = {
  tag: string;
  tc: "caution" | "route" | "plain";
  signal: string;
  lab: string;
  line: string;
  rtag: string;
  rc: "caution" | "route" | "plain";
  reply: string;
};

export const GOODBURN_REQUESTER_DATA: Reach[] = [
  {
    tag: "Rent",
    tc: "caution",
    signal: "Past-due lease notice — $650 due",
    lab: "280-char story · Pitch",
    line: "Single mother of two, waiting on overtime check before eviction notice —",
    rtag: "100% Cleared",
    rc: "route",
    reply: "Full 650 USDC sent via Arc Blockchain direct settlement!",
  },
  {
    tag: "Medical",
    tc: "route",
    signal: "Maple Vet emergency dog surgery — $340",
    lab: "280-char story · Pitch",
    line: "Rescue pup swallowed a rubber toy, urgent surgery required today —",
    rtag: "Funded",
    rc: "route",
    reply: "340 USDC funded! Receipt verified on-chain.",
  },
  {
    tag: "Tuition",
    tc: "caution",
    signal: "Final semester nursing tuition hold — $480",
    lab: "280-char story · Pitch",
    line: "Senior student finishing clinical hours, financial aid gap —",
    rtag: "Relief",
    rc: "caution",
    reply: "Settled by @whale_0x7b · 480 USDC disbursed",
  },
  {
    tag: "Utilities",
    tc: "route",
    signal: "Winter heating & electric shutoff — $185",
    lab: "280-char story · Pitch",
    line: "Freeze warning tonight, heat shutoff notice arrived yesterday —",
    rtag: "Settled",
    rc: "route",
    reply: "185 USDC transfer confirmed on Arc block #49281!",
  },
  {
    tag: "Groceries",
    tc: "plain",
    signal: "Family pantry & infant formula — $120",
    lab: "280-char story · Pitch",
    line: "Diapers and infant formula for newborn twins for the week —",
    rtag: "Paid",
    rc: "plain",
    reply: "120 USDC cleared directly with zero custody fees.",
  },
  {
    tag: "Dental",
    tc: "caution",
    signal: "Emergency molar extraction — $220",
    lab: "280-char story · Pitch",
    line: "Severe tooth infection, uninsured freelancer needing extraction —",
    rtag: "Relief",
    rc: "route",
    reply: "Settled on Arc Testnet · Zero platform cut",
  },
];

/* ── Rich Bill Requests for the Walking Crowd (Interactive Demo) ── */
export const INTERACTIVE_BILLS = [
  {
    tag: "Vet",
    tc: "route" as const,
    title: "Emergency surgery for rescue dog",
    amount: "$340",
    pitch: "Rescue terrier swallowed a squeaker toy, emergency clinic surgery needed tonight.",
    settledMsg: "340 USDC received! Maple Vet clinic confirms surgery funded.",
  },
  {
    tag: "Rent",
    tc: "caution" as const,
    title: "Past-due apartment lease notice",
    amount: "$650",
    pitch: "Single mother of two, waiting on delayed paycheck before eviction deadline.",
    settledMsg: "650 USDC beamed! Landlord direct payment verified on Arc.",
  },
  {
    tag: "Tuition",
    tc: "caution" as const,
    title: "Nursing final semester exam fee",
    amount: "$420",
    pitch: "Clinical hours completed, tuition balance hold blocking graduation diploma.",
    settledMsg: "420 USDC cleared! Graduation clearance unlocked.",
  },
  {
    tag: "Utilities",
    tc: "route" as const,
    title: "Winter heating & electric shutoff",
    amount: "$185",
    pitch: "Subzero warning tonight, emergency disconnect notice arrived yesterday.",
    settledMsg: "185 USDC direct settle! Heat stays on tonight.",
  },
  {
    tag: "Groceries",
    tc: "plain" as const,
    title: "Infant formula & pantry staples",
    amount: "$120",
    pitch: "Special dietary formula for newborn twins, budget exhausted after layoff.",
    settledMsg: "120 USDC disbursed! Baby formula secured.",
  },
  {
    tag: "Dental",
    tc: "caution" as const,
    title: "Infected root canal emergency",
    amount: "$290",
    pitch: "Severe dental abscess causing fever, uninsured freelancer needing urgent extraction.",
    settledMsg: "290 USDC paid! Dental clinic confirmed appointment.",
  },
  {
    tag: "Car repair",
    tc: "route" as const,
    title: "Brake pads & rotor replacement",
    amount: "$260",
    pitch: "Only vehicle to get to hospital nursing shifts, grinding metal on front brakes.",
    settledMsg: "260 USDC sent! Commute safe for evening shift.",
  },
  {
    tag: "Medical",
    tc: "route" as const,
    title: "Monthly insulin copay refill",
    amount: "$150",
    pitch: "Type-1 diabetic, insurance coverage gap between freelance design contracts.",
    settledMsg: "150 USDC covered! Pharmacy prescription pickup ready.",
  },
  {
    tag: "Childcare",
    tc: "caution" as const,
    title: "Daycare balance before shift",
    amount: "$310",
    pitch: "Night shift nurse needing childcare deposit to keep hospital schedule.",
    settledMsg: "310 USDC paid! Daycare spot preserved.",
  },
  {
    tag: "Internet",
    tc: "plain" as const,
    title: "Broadband for remote school",
    amount: "$85",
    pitch: "Two kids taking remote classes, internet shutoff scheduled for tomorrow.",
    settledMsg: "85 USDC transferred! High-speed link active.",
  },
  {
    tag: "Vet",
    tc: "route" as const,
    title: "Senior cat kidney medication",
    amount: "$195",
    pitch: "12-year-old rescue cat diagnosed with kidney infection, medicine needed.",
    settledMsg: "195 USDC funded! Prescription meds picked up.",
  },
  {
    tag: "Books",
    tc: "plain" as const,
    title: "Engineering textbooks & lab code",
    amount: "$175",
    pitch: "First-gen college sophomore needing Pearson lab access code for midterm.",
    settledMsg: "175 USDC settled! Lab access enabled.",
  },
  {
    tag: "Hospital",
    tc: "caution" as const,
    title: "Emergency room triage copay",
    amount: "$500",
    pitch: "Stitched up deep cut from kitchen prep job, hospital copay due.",
    settledMsg: "500 USDC sent directly to hospital billing office.",
  },
  {
    tag: "Plumbing",
    tc: "route" as const,
    title: "Burst kitchen pipe emergency",
    amount: "$230",
    pitch: "Water valve flooded apartment floor, emergency plumber called.",
    settledMsg: "230 USDC covered! Pipe repaired.",
  },
];

const CSS = `/* Hallmark v2.0.0 | requester | Warm Generosity / Billionaires Club */
/* Critique: let copy and controls determine the scene position. */


.rch {
  --base: var(--background);
  --c1: var(--accent-subtle);
  --c2: var(--surface-muted);
  --c3: var(--success-bg);
  --c4: var(--surface-raised);
  --panel: var(--surface);
  --ink: var(--text-primary);
  --ink2: var(--text-secondary);
  --muted: var(--text-secondary);
  --route: var(--primary);
  --route2: var(--primary-hover);
  --rline: color-mix(in srgb, var(--primary) 28%, transparent);
  --tint: var(--accent-subtle);
  --border-dark: var(--border-strong);
  --ac: 185, 71, 52;
}

[data-theme="dark"] .rch {
  --ac: 201, 167, 107;
}

.rch, .rch * { box-sizing: border-box; }
.rch {
  --beacon-top: 418px;
  position: relative;
  width: 100%;
  container-type: inline-size;
  min-height: 100vh;
  min-height: 100dvh;
  overflow: hidden;
  background: var(--base);
  color: var(--ink);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
  border: none;
  border-radius: 0;
  box-shadow: none;
}
.rch a { color: inherit; text-decoration: none; }
.rch .bg { position: absolute; inset: 0; overflow: hidden; background: var(--base); }
.rch .bg i { position: absolute; border-radius: 50%; filter: blur(80px); opacity: 0.28; will-change: transform; }
.rch .b1 { left: -14%; top: 48%; width: 58%; height: 84%; background: var(--c1); animation: rch-d1 24s ease-in-out infinite alternate; }
.rch .b2 { left: 24%; top: 58%; width: 54%; height: 76%; background: var(--c2); animation: rch-d2 28s ease-in-out infinite alternate; }
.rch .b3 { right: -16%; top: 42%; width: 56%; height: 88%; background: var(--c3); animation: rch-d3 26s ease-in-out infinite alternate; }
.rch .b4 { left: 52%; top: 52%; width: 26%; height: 36%; background: var(--c4); animation: rch-d2 20s ease-in-out infinite alternate-reverse; }
.rch .dome {
  position: absolute;
  left: -28%;
  right: -28%;
  top: -52%;
  height: 112%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(255,255,255,0.7) 64%, rgba(255,255,255,0.4) 78%, rgba(255,255,255,0) 100%);
}
[data-theme="dark"] .rch .dome {
  background: radial-gradient(closest-side, rgba(30,28,24,0.7) 64%, rgba(30,28,24,0.4) 78%, rgba(30,28,24,0) 100%);
}
.rch .grain { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.05; }
@keyframes rch-d1 { to { transform: translate(9%, -7%) scale(1.08); } }
@keyframes rch-d2 { to { transform: translate(-8%, -5%) scale(1.1); } }
@keyframes rch-d3 { to { transform: translate(-7%, 6%) scale(1.06); } }

.rch .fx { position: absolute; z-index: 3; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }
.rch .nav { position: absolute; z-index: 10; top: 0; left: 0; right: 0; height: 68px; }
.rch .nav .in {
  max-width: 1240px;
  height: 100%;
  margin: 0 auto;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.rch .brand { display: inline-flex; align-items: center; gap: 8px; font-size: 20px; font-weight: 700; font-family: var(--font-display); letter-spacing: -0.02em; }
.rch .brand img { width: 26px; height: 26px; display: block; }
.rch .links { display: flex; gap: 26px; font-size: 13.5px; color: var(--ink2); font-weight: 600; }
.rch .links a { opacity: 0.85; transition: opacity 0.2s; }
.rch .links a:hover { opacity: 1; }
.rch .acts { display: flex; align-items: center; gap: 8px; }

.rch .btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 42px;
  padding: 0 16px;
  border-radius: 9px;
  border: 1.5px solid var(--border-dark);
  background: var(--panel);
  box-shadow: 2px 2px 0 var(--border-dark);
  color: var(--ink);
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s, background 0.15s;
}
.rch .btn:hover { transform: translateY(-1px); box-shadow: 3px 3px 0 var(--border-dark); }
.rch .btn.ghost { border-color: transparent; background: transparent; box-shadow: none; }
.rch .btn.ghost:hover { background: rgba(0,0,0,0.05); }
.rch .btn.pri {
  background: var(--route);
  color: var(--on-primary);
  border-color: #181715;
  box-shadow: 3px 3px 0 #181715;
}
.rch .btn.pri:hover {
  background: var(--primary-hover);
  transform: translateY(-1px);
  box-shadow: 4px 4px 0 #181715;
}

.rch .hero {
  position: absolute;
  z-index: 6;
  left: 0;
  right: 0;
  top: 52px;
  text-align: center;
  padding: 0 16px;
}
.rch .hero-top-badges {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
}
.rch .kick {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--ink2);
  background: var(--panel);
  border: 1.5px solid var(--border-dark);
  padding: 4px 12px;
  border-radius: 99px;
  box-shadow: 2px 2px 0 var(--border-dark);
}
.rch .kick i { width: 7px; height: 7px; border-radius: 50%; background: var(--route); }

.rch .stats-strip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ink2);
}
.rch .stats-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 99px;
  background: var(--panel);
  border: 1.5px solid var(--border-dark);
  box-shadow: 2px 2px 0 var(--border-dark);
  font-family: "JetBrains Mono", monospace;
  font-weight: 700;
  font-size: 11px;
}

.rch h1 {
  margin: 14px auto 0;
  max-width: 860px;
  font-family: var(--font-display);
  font-size: var(--text-display-xl);
  line-height: 1.08;
  letter-spacing: -0.025em;
  font-weight: 700;
  color: var(--ink);
}
.rch h1 .w { display: inline-block; }
.rch h1 .headline-accent { font-style: normal; color: var(--route); }
.rch .ph { position: relative; white-space: nowrap; }
.rch .ph::after {
  content: "";
  position: absolute;
  z-index: -1;
  left: -0.04em;
  right: -0.04em;
  bottom: 0.08em;
  height: 0.32em;
  border-radius: 0.08em;
  background: var(--rline);
  transform: scaleX(0);
  transform-origin: 0 50%;
  opacity: 0;
}
.rch .ph.hit::after { animation: rch-mark 1.8s cubic-bezier(0.5, 0, 0.2, 1); }
.rch .ph.lit::after { transform: none; opacity: 1; }
@keyframes rch-mark {
  0% { transform: scaleX(0); opacity: 1; }
  28% { transform: scaleX(1); opacity: 1; }
  76% { transform: scaleX(1); opacity: 1; }
  100% { transform: scaleX(1); opacity: 0; }
}

.rch .lead {
  max-width: 700px;
  margin: 12px auto 0;
  font-size: clamp(14px, 1.8vw, 16px);
  line-height: 1.55;
  color: var(--muted);
}
.rch .ctas {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 18px;
}
.rch button:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 3px; }
.rch button:active { translate: 0 1px; }
.rch button:disabled { opacity: .55; cursor: default; }
.rch .ctas .btn { height: 44px; padding: 0 18px; border-radius: 10px; font-size: 14px; }

/* Keep the donor beside the existing console and outside the crowd's hit area. */
.rch .requester-donor {
  position: absolute;
  z-index: 4;
  top: calc(var(--beacon-top) - 105px);
  right: calc(50% + 131px);
  width: 260px;
  pointer-events: none;
}
.rch .requester-donor img {
  display: block;
  width: 100%;
  height: auto;
  transform-origin: 50% 90%;
  animation: rch-donor-idle 9s ease-in-out infinite;
}
@keyframes rch-donor-idle {
  0%, 24%, 82%, 100% { transform: rotate(0); }
  44%, 62% { transform: rotate(1.25deg); }
}
.rch .requester-donor-route {
  position: absolute;
  left: 68%;
  top: 34%;
  width: 34%;
  overflow: visible;
  color: var(--route);
}
.rch .requester-donor-ray { stroke-dasharray: 3 4; }
.rch .requester-donor-route-narrow { display: none; }

/* ── The Billionaire's Luxury Handheld Console / Device ── */
.rch .beacon {
  position: absolute;
  z-index: 5;
  left: 50%;
  top: var(--beacon-top);
  width: 284px;
  height: 80px;
  margin-left: -142px;
  pointer-events: auto;
  cursor: pointer;
  transition: transform 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.rch .beacon:hover {
  transform: translateY(-2px);
}

.rch .phone-chassis {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 18px;
  background: #181715;
  padding: 3.5px;
  border: 2px solid #181715;
  box-shadow:
    0 16px 36px -10px rgba(0, 0, 0, 0.45),
    3px 4px 0 #181715,
    inset 0 1px 1px rgba(255, 255, 255, 0.4);
}

.rch .phone-emitter {
  position: absolute;
  top: -8px;
  left: 50%;
  transform: translateX(-50%);
  width: 24px;
  height: 8px;
  background: #181715;
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.rch .emitter-jewel {
  width: 12px;
  height: 5px;
  border-radius: 3px;
  background: var(--route);
  box-shadow: 0 0 10px var(--route);
}

.rch .phone-screen {
  width: 100%;
  height: 100%;
  border-radius: 13px;
  background: linear-gradient(165deg, #2a251e 0%, #161412 100%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 6px 11px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  color: #fff;
  overflow: hidden;
  position: relative;
}
.rch .phone-screen::before {
  content: "";
  position: absolute;
  top: 0;
  left: -50%;
  width: 200%;
  height: 40%;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0.12), transparent);
  pointer-events: none;
  transform: rotate(-12deg);
}

.rch .phone-status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: "JetBrains Mono", monospace;
  font-size: 10px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.65);
  border-bottom: 1px dashed rgba(255, 255, 255, 0.12);
  padding-bottom: 3px;
}
.rch .phone-brand-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--route);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.rch .phone-net-badge {
  color: #4ade80;
  font-size: 9.5px;
}

.rch .phone-content-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 1px;
}

.rch .phone-avatar-box {
  width: 12px;
  height: 12px;
  border-radius: 4px;
  background: var(--route);
  overflow: hidden;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  box-shadow: 0 2px 8px rgba(var(--ac), 0.35);
}
.rch .phone-avatar-box::before {
  content: "";
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #181715;
}

.rch .phone-info {
  flex: 1;
  min-width: 0;
  text-align: left;
}
.rch .phone-owner {
  font-family: var(--font-display);
  font-size: 16px;
  line-height: 1.1;
  font-weight: 700;
  color: #f7f5ee;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: -0.01em;
}
.rch .phone-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-family: "JetBrains Mono", monospace;
  color: rgba(255, 255, 255, 0.82);
}
.rch .phone-indicator {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 6px #4ade80;
}

.rch .phone-swipe-chip {
  background: rgba(234, 106, 50, 0.22);
  border: 1px solid rgba(234, 106, 50, 0.55);
  color: #f47d47;
  font-family: "JetBrains Mono", monospace;
  font-size: 9px;
  font-weight: 800;
  padding: 3px 6px;
  border-radius: 6px;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.rch .compose {
  position: absolute;
  z-index: 5;
  left: 50%;
  top: 504px;
  pointer-events: none;
}
.rch .cen { position: absolute; left: 0; top: 0; transform: translateX(-50%); width: max-content; }
.rch .cbox {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 14px 0 6px;
  border-radius: 999px;
  background: var(--panel);
  border: 1.5px solid var(--border-dark);
  box-shadow: 0 12px 24px -10px rgba(24, 23, 21, 0.35);
  font-size: 12.5px;
  white-space: nowrap;
  transform: scale(0);
  transform-origin: 50% 0;
  color: var(--ink);
}
.rch .cbox .lab {
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--tint);
  color: var(--route2);
  font: 700 11px/20px "JetBrains Mono", ui-monospace, monospace;
}
.rch .caret {
  width: 2px;
  height: 14px;
  margin-left: -4px;
  background: var(--route);
  animation: rch-blink 1s steps(1) infinite;
}
@keyframes rch-blink { 50% { opacity: 0; } }

.rch .crowd {
  position: absolute;
  z-index: 2;
  left: 0;
  right: 0;
  top: 520px;
  height: 330px;
  pointer-events: none;
}
.rch .pw { position: absolute; left: 0; pointer-events: none; }
.rch .pe {
  width: 100%;
  height: 100%;
  will-change: transform;
  transform-origin: 50% 88%;
  pointer-events: auto;
  cursor: pointer;
}
.rch .hp { position: relative; width: 100%; height: 100%; }
.rch .pw img {
  display: block;
  width: 100%;
  height: 100%;
  transition: filter 0.35s ease, transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.rch .pe:hover img {
  filter: drop-shadow(0 0 16px rgba(234, 106, 50, 0.95)) drop-shadow(0 0 4px #181715) !important;
  transform: scale(1.08) !important;
}
.rch .ok {
  position: absolute;
  left: 64%;
  top: 8%;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #2b7a4b;
  box-shadow: 0 0 0 2px #fff, 0 6px 12px -4px rgba(43, 122, 75, 0.6);
  display: grid;
  place-items: center;
  transform: scale(0);
  transition: transform 0.45s cubic-bezier(0.3, 1.7, 0.5, 1);
}
.rch .ok svg { width: 13px; height: 13px; }
.rch .pw.done .ok { transform: scale(1); }

/* ── Interactive Crowd Peep Tooltip & Demo Pill ── */
.rch .crowd-demo-hint {
  position: absolute;
  z-index: 5;
  left: 50%;
  transform: translateX(-50%);
  top: 508px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 13px;
  border-radius: 99px;
  background: var(--panel);
  color: var(--ink);
  border: 1.5px solid var(--border-dark);
  box-shadow: 2px 2px 0 var(--border-dark);
  font-family: "JetBrains Mono", monospace;
  font-size: 11px;
  font-weight: 700;
  pointer-events: none;
  white-space: nowrap;
}
@keyframes rch-pulse-dot {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
.rch .cdh-dot {
  width: 6px;
  height: 6px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--route);
  box-shadow: 0 0 6px var(--route);
  animation: rch-pulse-dot 1.6s ease-in-out infinite;
}

.rch .interactive-tooltip {
  position: absolute;
  z-index: 25;
  left: 0;
  top: 0;
  pointer-events: auto;
  transform: translate(-50%, -100%);
  will-change: transform, opacity;
}
.rch .ibc-card {
  width: 284px;
  background: var(--panel);
  border: 2px solid var(--border-dark);
  border-radius: 14px;
  padding: 12px 14px;
  box-shadow: 4px 4px 0 var(--border-dark), 0 14px 28px -10px rgba(24, 23, 21, 0.35);
  font-family: var(--font-body);
  color: var(--ink);
  position: relative;
}
.rch .ibc-card::after {
  content: "";
  position: absolute;
  bottom: -7px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
  width: 12px;
  height: 12px;
  background: var(--panel);
  border-right: 2px solid var(--border-dark);
  border-bottom: 2px solid var(--border-dark);
}
.rch .ibc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.rch .ibc-tag-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
}
.rch .ibc-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 99px;
  font: 700 10.5px "JetBrains Mono", monospace;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  background: rgba(234, 106, 50, 0.12);
  color: #ea6a32;
  border: 1px solid rgba(234, 106, 50, 0.35);
}
.rch .ibc-tag.route {
  background: rgba(43, 122, 75, 0.12);
  color: #2b7a4b;
  border-color: rgba(43, 122, 75, 0.35);
}
.rch .ibc-tag.caution {
  background: rgba(234, 106, 50, 0.12);
  color: #ea6a32;
  border-color: rgba(234, 106, 50, 0.35);
}
.rch .ibc-tag.plain {
  background: rgba(0, 0, 0, 0.06);
  color: var(--ink);
  border-color: rgba(0, 0, 0, 0.15);
}
.rch .ibc-tag.settled {
  background: rgba(43, 122, 75, 0.15);
  color: #2b7a4b;
  border-color: rgba(43, 122, 75, 0.4);
}
.rch .ibc-amt {
  font-family: "JetBrains Mono", monospace;
  font-weight: 800;
  font-size: 13px;
  color: var(--ink);
}
.rch .ibc-status {
  font-family: "JetBrains Mono", monospace;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.rch .ibc-title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 14.5px;
  line-height: 1.25;
  color: var(--ink);
  margin-bottom: 5px;
}
.rch .ibc-pitch {
  font-size: 12px;
  line-height: 1.45;
  color: var(--muted);
  margin: 0 0 10px;
  font-style: italic;
}
.rch .ibc-settle-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 36px;
  border-radius: 8px;
  background: var(--route);
  color: var(--on-primary);
  border: 1.5px solid var(--border-dark);
  box-shadow: 2px 2px 0 var(--border-dark);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.12s, box-shadow 0.12s, background 0.12s;
}
.rch .ibc-settle-btn:hover {
  background: var(--primary-hover);
  transform: translateY(-1px);
  box-shadow: 3px 3px 0 var(--border-dark);
}
.rch .ibc-settle-btn:active {
  transform: translateY(1px);
  box-shadow: 1px 1px 0 var(--border-dark);
}
.rch .ibc-beaming-pill {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  border-radius: 8px;
  background: rgba(234, 106, 50, 0.14);
  border: 1.5px solid #ea6a32;
  color: #ea6a32;
  font-family: "JetBrains Mono", monospace;
  font-size: 11.5px;
  font-weight: 700;
}
.rch .ibc-spin-icon {
  display: inline-block;
  animation: rch-spin 1s linear infinite;
}
@keyframes rch-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.rch .ibc-settled-pill {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  border-radius: 8px;
  background: rgba(43, 122, 75, 0.12);
  border: 1.5px solid #2b7a4b;
  color: #2b7a4b;
  font-family: "JetBrains Mono", monospace;
  font-size: 11.5px;
  font-weight: 700;
}

.rch .tip { position: absolute; z-index: 4; left: 0; top: 0; pointer-events: none; will-change: transform; }
.rch .tip .cen { top: auto; bottom: 0; }
.rch .tbox {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 13px 0 7px;
  border-radius: 12px;
  background: var(--panel);
  border: 1.5px solid var(--border-dark);
  box-shadow: 3px 4px 0 var(--border-dark), 0 18px 40px -16px rgba(24, 23, 21, 0.35);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  transform: scale(0);
  transform-origin: 50% 100%;
  color: var(--ink);
}
.rch .tbox::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -6px;
  width: 10px;
  height: 10px;
  margin-left: -5px;
  background: var(--panel);
  border-right: 1.5px solid var(--border-dark);
  border-bottom: 1.5px solid var(--border-dark);
  transform: rotate(45deg);
}
.rch .tbox.reply { font-weight: 600; }
.rch .tg {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  font-family: "JetBrains Mono", monospace;
  text-transform: uppercase;
}
.rch .tg.caution { color: #853710; background: #fae4d6; border: 1px solid #e59770; }
.rch .tg.route { color: #1c5232; background: #d7ede0; border: 1px solid #8ecaa6; }
.rch .tg.plain { color: #37352f; background: #eeebe3; border: 1px solid #ccc7bd; }

.rch .stats-strip {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
  margin-top: 18px;
  font-size: 12px;
  color: var(--ink2);
}
.rch .stats-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 99px;
  background: var(--panel);
  border: 1px solid var(--border-dark);
  font-family: "JetBrains Mono", monospace;
  font-weight: 600;
}

@media (max-width: 768px) {
  .rch { --beacon-top: 342px; min-height: max(calc(100dvh - 58px), 700px); border-radius: 0; }
  .rch .hero { top: 18px; }
  .rch .nav { display: none; }
  .rch h1 { font-size: clamp(40px, 11vw, 56px); margin-top: 12px; }
  .rch .lead { font-size: 13px; margin-top: 8px; line-height: 1.45; }
  .rch .ctas { margin-top: 12px; gap: 8px; }
  .rch .ctas .btn { height: 38px; padding: 0 13px; font-size: 12.5px; }
  .rch .beacon {
    width: min(268px, calc(100vw - 24px));
    height: 74px;
    left: 0;
    right: 0;
    margin-left: auto;
    margin-right: auto;
  }
  .rch .beacon:hover { transform: translateY(-2px); }
  .rch .phone-owner { font-size: 11.5px; }
  .rch .phone-swipe-chip { font-size: 8.5px; padding: 2px 5px; }
  .rch .crowd-demo-hint {
    top: 424px;
    font-size: 10px;
    padding: 4px 12px;
    max-width: calc(100vw - 24px);
    white-space: nowrap;
  }
  .rch .compose { top: 424px; }
  .rch .crowd { top: 468px; bottom: 0; height: auto; }
  .rch .tbox {
    height: auto;
    min-height: 26px;
    font-size: 10.5px;
    line-height: 1.25;
    padding: 4px 9px 4px 6px;
    max-width: min(252px, calc(100vw - 24px));
    white-space: normal;
  }
  .rch .ok { width: 16px; height: 16px; }
  .rch .ok svg { width: 9px; height: 9px; }
}


@container (max-width: 740px) {
  .rch .requester-donor {
    top: calc(var(--beacon-top) - 100px);
    right: calc(50% - 47px);
    width: 144px;
  }
  .rch .requester-donor-route-wide { display: none; }
  .rch .requester-donor-route-narrow { display: initial; }
}

@media (prefers-reduced-motion: reduce) {
  .rch * { animation: none !important; transition: none !important; }
}

/* Hallmark / Impeccable: the mobile scene follows the request actions in document flow. */
@media (max-width: 768px) {
  .rch { display: flex; flex-direction: column; align-items: center; }
  .rch .hero { position: relative; inset: auto; width: min(100%, 35rem); padding: 18px 18px 0; order: 0; }
  .rch h1 { font-size: clamp(31px, 9.5vw, 54px); line-height: 1.02; overflow-wrap: break-word; min-width: 0; }
  .rch .ph { white-space: normal; }
  .rch .lead { max-width: 37ch; font-size: 14px; line-height: 1.5; margin-top: 12px; }
  .rch .ctas { margin-top: 16px; }
  .rch .ctas .btn { min-height: 44px; height: auto; }
  .rch .ctas .ghost { flex-basis: 100%; justify-content: center; }
  .rch .requester-donor { position: relative; inset: auto; order: 1; width: 144px; margin: 2px auto 0; }
  .rch .beacon { position: relative; inset: auto; order: 2; width: min(268px, calc(100% - 32px)); margin: 0 auto; flex: none; }
  .rch .crowd-demo-hint {
    position: relative; inset: auto; order: 3; transform: none;
    margin: 10px auto 0; max-width: calc(100% - 32px); white-space: normal; text-align: center;
  }
  .rch .compose { display: none; }
  .rch .crowd { position: relative; inset: auto; order: 4; width: 100%; min-height: 232px; flex: 1 0 232px; }
}
`;

export interface ColdEmailCrowdHeroProps {
  brand?: string;
  kick?: string;
  headlinePre?: string;
  headlineLit1?: string;
  headlineMid?: string;
  headlineLit2?: string;
  lead?: string;
  primaryCta?: {
    label: string;
    onClick?: () => void;
  };
  secondaryCta?: {
    label: string;
    onClick?: () => void;
  };
  switchRoleCta?: {
    label: string;
    onClick?: () => void;
  };
  stats?: {
    totalPaid?: string;
    billsCleared?: number;
    billsOpen?: number;
  };
  showNav?: boolean;
  data?: Reach[];
  className?: string;
}

export function ColdEmailCrowdHero({
  brand = "GoodBurn",
  kick = "Arc Blockchain · Zero-Custody Relief",
  headlinePre = "Rent due.",
  headlineLit1 = "Vet bill waiting.",
  headlineMid = "",
  headlineLit2 = "Put it in his phone.",
  lead = "Publish your invoice in 30 seconds with a 280-character pitch. Bored patrons settle directly in USDC on Arc Blockchain with no middleman custody.",
  primaryCta,
  secondaryCta,
  switchRoleCta,
  stats,
  showNav = false,
  data = GOODBURN_REQUESTER_DATA,
  className = "",
}: ColdEmailCrowdHeroProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const $ = (s: string) => root.querySelector(s) as HTMLElement;
    const frozen = !!navigator.webdriver || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const A: typeof animate | null = frozen ? null : animate;
    let seed = frozen ? 11 : (Math.random() * 1e9) | 0;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

    const fx = $(".fx") as HTMLCanvasElement,
      g = fx.getContext("2d")!,
      dpr = Math.min(devicePixelRatio || 1, 2);
    let W = root.clientWidth,
      H = root.clientHeight,
      lastBucket = W < 520 ? 0 : W < 820 ? 1 : 2;
    const size = () => {
      W = root.clientWidth;
      H = root.clientHeight;
      fx.width = W * dpr;
      fx.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bucket = W < 520 ? 0 : W < 820 ? 1 : 2;
      if (bucket !== lastBucket && P.length) {
        lastBucket = bucket;
        for (const p of P) placePeep(p, true, W, rnd);
      }
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(root);

    /* Terracotta accent from theme */
    const AC = getComputedStyle(root).getPropertyValue("--ac").trim() || "234, 106, 50",
      COL = `rgb(${AC})`,
      al = (o: number) => `rgba(${AC},${o})`;

    const getLayout = () =>
      W <= 768
        ? { BY: beacon.offsetTop, TOP: crowd.offsetTop, BH: crowd.clientHeight || 240 }
        : { BY: 416, TOP: 520, BH: crowd.clientHeight || 330 };

    /* Crowd: real people walking */
    const beacon = $(".beacon"),
      crowd = $(".crowd"),
      P: any[] = [];
    crowd.innerHTML = "";

    const head = (p: any) => {
      const { TOP, BH } = getLayout();
      return [p.px, TOP + (BH * p.t) / 100 - p.h / 2 + p.h * 0.3 + p.bob];
    };

    /* ── Interactive Person Hover Card ── */
    const hoverTip = document.createElement("div");
    hoverTip.className = "interactive-tooltip";
    hoverTip.style.display = "none";
    hoverTip.innerHTML = `
      <div class="ibc-card">
        <div class="ibc-header">
          <div class="ibc-tag-wrap">
            <span class="ibc-tag"></span>
            <span class="ibc-amt"></span>
          </div>
          <span class="ibc-status">LIVE REQUEST</span>
        </div>
        <div class="ibc-title"></div>
        <p class="ibc-pitch"></p>
        <div class="ibc-action-wrap">
          <button type="button" class="ibc-settle-btn">

            <span class="ibc-btn-txt">Settle this bill (Demo)</span>
          </button>
        </div>
      </div>
    `;
    root.appendChild(hoverTip);

    let hoveredP: any = null;
    let hoverTimeout: any = null;
    let isHoveringTip = false;
    const activeUserBeams: any[] = [];

    const showTipForPerson = (p: any) => {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
        hoverTimeout = null;
      }
      if (hoveredP && hoveredP !== p) {
        hoveredP.hovered = false;
      }
      hoveredP = p;
      p.hovered = true;

      const tagEl = hoverTip.querySelector(".ibc-tag") as HTMLElement;
      const amtEl = hoverTip.querySelector(".ibc-amt") as HTMLElement;
      const titleEl = hoverTip.querySelector(".ibc-title") as HTMLElement;
      const pitchEl = hoverTip.querySelector(".ibc-pitch") as HTMLElement;
      const actionWrap = hoverTip.querySelector(".ibc-action-wrap") as HTMLElement;
      const statusEl = hoverTip.querySelector(".ibc-status") as HTMLElement;

      if (p.isSettled) {
        tagEl.className = "ibc-tag settled";
        tagEl.textContent = "✓ 100% Cleared";
        amtEl.textContent = `${p.bill.amount} USDC`;
        statusEl.textContent = "PAID ON-CHAIN";
        statusEl.style.color = "#2b7a4b";
        titleEl.innerHTML = `<s style="opacity:0.75">${p.bill.title}</s>`;
        pitchEl.textContent = `“${p.bill.settledMsg}”`;
        pitchEl.style.color = "#2b7a4b";
        actionWrap.innerHTML = `
          <div class="ibc-settled-pill">
            <span>✓ Settled by Patron Demo</span>
          </div>
        `;
      } else {
        tagEl.className = `ibc-tag ${p.bill.tc}`;
        tagEl.textContent = p.bill.tag;
        amtEl.textContent = `${p.bill.amount} USDC`;
        statusEl.textContent = "LIVE REQUEST";
        statusEl.style.color = "var(--muted)";
        titleEl.textContent = p.bill.title;
        pitchEl.textContent = `“${p.bill.pitch}”`;
        pitchEl.style.color = "var(--muted)";
        actionWrap.innerHTML = `
          <button type="button" class="ibc-settle-btn">

            <span class="ibc-btn-txt">Settle this bill (Demo)</span>
          </button>
        `;

        const settleBtn = actionWrap.querySelector(".ibc-settle-btn") as HTMLButtonElement;
        if (settleBtn) {
          settleBtn.onclick = (e) => {
            e.stopPropagation();
            triggerUserSettle(p);
          };
        }
      }

      hoverTip.style.display = "block";
      const [hx, hy] = head(p);
      hoverTip.style.left = `${hx.toFixed(1)}px`;
      hoverTip.style.top = `${(hy - 24).toFixed(1)}px`;
    };

    const hideTip = () => {
      if (hoverTimeout) clearTimeout(hoverTimeout);
      hoverTimeout = setTimeout(() => {
        if (!isHoveringTip) {
          if (hoveredP) {
            hoveredP.hovered = false;
            hoveredP = null;
          }
          hoverTip.style.display = "none";
        }
      }, 200);
    };

    hoverTip.onmouseenter = () => {
      isHoveringTip = true;
      if (hoverTimeout) clearTimeout(hoverTimeout);
    };
    hoverTip.onmouseleave = () => {
      isHoveringTip = false;
      hideTip();
    };

    const triggerUserSettle = (p: any) => {
      if (p.isSettled) return;
      p.isSettled = true;

      bump(1.28);
      if (phoneStatusText) phoneStatusText.textContent = `${p.bill.tag} · Demo Settle!`;
      if (phoneSwipeChip) phoneSwipeChip.textContent = "SWIPE RIGHT ➔";
      if (phoneIndicator) (phoneIndicator as HTMLElement).style.background = "#ea6a32";

      comp = {
        d: {
          lab: "DEMO SETTLE",
          line: `Swiped right: ${p.bill.title} — ${p.bill.amount} USDC beamed!`,
        },
        t0: performance.now() / 1000,
        n: -1,
      };
      if (clab) clab.textContent = "DEMO SETTLE";
      if (ctxt) ctxt.textContent = "";
      if (cbox) pop(cbox, true);

      const actionWrap = hoverTip.querySelector(".ibc-action-wrap");
      if (actionWrap) {
        actionWrap.innerHTML = `
          <div class="ibc-beaming-pill">
            <span class="ibc-spin-icon">✦</span>
            <span>Beaming ${p.bill.amount} USDC from Phone...</span>
          </div>
        `;
      }

      activeUserBeams.push({
        p,
        bill: p.bill,
        t0: performance.now() / 1000,
        duration: 1.35,
        hitDone: false,
        sparks: [] as any[],
      });
    };

    for (let i = 0; i < PEEP_COUNT; i++) {
      const el = document.createElement("div");
      el.innerHTML =
        '<div class="pe"><div class="hp"><img alt="" draggable="false" decoding="async"><i class="ok"><svg viewBox="0 0 24 24"><path fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg></i></div></div>';
      crowd.appendChild(el);
      const bill = INTERACTIVE_BILLS[i % INTERACTIVE_BILLS.length];
      const p: any = {
        el,
        pe: el.firstChild as HTMLElement,
        hp: el.firstChild!.firstChild as HTMLElement,
        img: el.querySelector("img")!,
        bill,
        isSettled: false,
        hovered: false,
      };
      placePeep(p, true, W, rnd);
      P.push(p);

      p.pe.addEventListener("pointerenter", () => {
        showTipForPerson(p);
      });
      p.pe.addEventListener("pointerleave", () => {
        hideTip();
      });
      p.pe.addEventListener("click", (e: MouseEvent) => {
        e.stopPropagation();
        showTipForPerson(p);
        if (!p.isSettled) {
          triggerUserSettle(p);
        }
      });
    }

    /* Three reach signals active */
    const S: any[] = [0, 1, 2].map(() => {
      const tip = document.createElement("div");
      tip.className = "tip";
      tip.innerHTML = '<div class="cen"><div class="tbox"></div></div>';
      root.appendChild(tip);
      return { tip, box: tip.querySelector(".tbox"), p: null };
    });

    const btile = $(".beacon"),
      phoneStatusText = $(".phone-status-text"),
      phoneSwipeChip = $(".phone-swipe-text"),
      phoneIndicator = $(".phone-indicator"),
      cbox = $(".cbox"),
      clab = $(".cbox .lab"),
      ctxt = $(".cbox .txt");
    let comp: any = null;

    const pop = (el: HTMLElement, on: boolean) => {
      if (A)
        A(
          el,
          { scale: on ? [0, 1] : [1, 0], opacity: on ? [0, 1] : [1, 0] },
          on ? { type: "spring", stiffness: 420, damping: 22 } : { duration: 0.2 },
        );
      else {
        el.style.transform = `scale(${on ? 1 : 0})`;
        el.style.opacity = on ? "1" : "0";
      }
    };

    const flip = (s: any) => {
      const d = s.d,
        set = () => {
          s.box.className = "tbox reply";
          s.box.innerHTML = `<span class="tg ${d.rc}">${d.rtag}</span>“${d.reply}”`;
        };
      if (A)
        A(s.box, { rotateX: [0, 90] }, { duration: 0.14, ease: "easeIn" }).then(() => {
          set();
          A(s.box, { rotateX: [-90, 0] }, { type: "spring", stiffness: 480, damping: 20 });
        });
      else set();
    };

    const hop = (p: any) => {
      if (A) A(p.hp, { y: [0, -26, 0], scale: [1, 1.06, 1] }, { duration: 0.6, ease: [0.3, 0, 0.3, 1] });
    };

    const bump = (k: number) => {
      if (A) A(btile, { scale: [1, k, 1] }, { duration: 0.45, ease: [0.3, 0, 0.2, 1] });
    };

    const hit = (c: string) => {
      if (frozen) return;
      const e = $("." + c);
      if (!e) return;
      e.classList.remove("hit");
      void e.offsetWidth;
      e.classList.add("hit");
    };

    let side = 1,
      di = 0,
      nextAt = 0.6;

    function pick() {
      const act = S.filter((s) => s.p).map((s) => s.p.px),
        cx = W / 2,
        minCx = W < 640 ? 34 : 120,
        minGap = W < 640 ? 110 : 380;
      const ok = (p: any) => {
        if (p.state !== "walk" || p.reached || p.t < 42) return false;
        const f = p.px + ((p.dir * p.speed) / 100) * W * 2.4;
        return (
          p.px > W * 0.1 &&
          p.px < W * 0.9 &&
          f > W * 0.08 &&
          f < W * 0.92 &&
          Math.abs(p.px - cx) > minCx &&
          act.every((a) => Math.abs(a - p.px) > minGap)
        );
      };
      let c = P.filter(ok);
      const pref = c.filter((p) => (p.px - cx) * side > 0);
      if (pref.length) c = pref;
      if (!c.length) return null;
      side = -side;
      return c[(rnd() * c.length) | 0];
    }

    function start(now: number) {
      const s = S.find((s) => !s.p);
      if (!s) {
        nextAt = now + 0.2;
        return;
      }
      const p = pick();
      if (!p) {
        nextAt = now + 0.3;
        return;
      }
      s.p = p;
      s.d = data[di++ % data.length];
      s.t0 = now;
      s.st = 0;
      s.ly = 0;
      nextAt = now + 2.5;
      p.state = "locked";
      p.el.style.zIndex = 200;
      p.img.style.filter = "none";
      p.img.style.transform = `scaleX(${p.dir}) scale(1.07)`;
    }

    /* USDC ticket flying token */
    const envelope = (x: number, y: number, rot: number, sc: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(sc, sc);
      g.globalAlpha = 1;
      g.setLineDash([]);
      g.shadowColor = al(0.65);
      g.shadowBlur = 16;
      g.fillStyle = "#fff8ed";
      g.strokeStyle = "#181715";
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      g.roundRect(-16, -11, 32, 22, 5);
      g.fill();
      g.shadowBlur = 0;
      g.stroke();
      g.fillStyle = COL;
      g.beginPath();
      g.arc(0, 0, 5.5, 0, 6.2832);
      g.fill();
      g.fillStyle = "#ffffff";
      g.font = "bold 8px monospace";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("$", 0, 0.5);
      g.restore();
    };

    function drawReach(s: any, a: number, now: number, hx: number, hy: number) {
      const p = s.p,
        { BY } = getLayout(),
        P0 = [W / 2, BY],
        P1 = [(P0[0] + hx) / 2, Math.min(BY, hy) - (26 + Math.abs(hx - P0[0]) * 0.07)];
      const B = (u: number) => {
        const v = 1 - u;
        return [
          v * v * P0[0] + 2 * v * u * P1[0] + u * u * hx,
          v * v * P0[1] + 2 * v * u * P1[1] + u * u * hy,
        ];
      };
      const seg = (u0: number, u1: number, n: number) => {
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const q = B(u0 + ((u1 - u0) * i) / n);
          i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
        }
        g.stroke();
      };
      g.strokeStyle = COL;
      g.lineCap = "round";

      if (a < 3.75) {
        /* Targeting ring locks onto requester head */
        const R = p.w * 0.27,
          k = Math.min(1, a / 0.5),
          e = 1 - Math.pow(1 - k, 3);
        g.save();
        g.translate(hx, hy);
        g.rotate(now * 1.2);
        g.globalAlpha = 0.9 * k;
        g.lineWidth = 2;
        g.setLineDash([R * 0.5, R * 0.285]);
        g.beginPath();
        g.arc(0, 0, R * (2.2 - 1.2 * e), 0, 6.2832);
        g.stroke();
        g.restore();
      }

      if (a < 6.2) {
        /* Dashed alignment beam */
        g.save();
        g.lineWidth = 1.3;
        if (a < 3.75) {
          g.globalAlpha = 0.55;
          g.setLineDash([4, 6]);
          g.lineDashOffset = -now * 24;
          seg(0, Math.min(1, a / 0.6), 28);
        } else {
          g.globalAlpha = 0.35 * Math.min(1, (6.2 - a) / 0.4);
          seg(0, 1, 28);
        }
        g.restore();
      }

      if (a >= 2.9 && a < 3.75) {
        /* USDC payment ticket flies along the arc */
        const u = ease((a - 2.9) / 0.85);
        g.save();
        g.shadowColor = al(0.8);
        g.shadowBlur = 14;
        for (let i = 0; i < 14; i++) {
          const u1 = u - (0.46 * i) / 14,
            u0 = u - (0.46 * (i + 1)) / 14;
          if (u1 <= 0) break;
          const f = 1 - i / 14;
          g.globalAlpha = f * 0.22;
          g.lineWidth = 16 * f;
          seg(Math.max(0, u0), u1, 3);
          g.globalAlpha = f * 0.95;
          g.lineWidth = 6 * f + 1;
          seg(Math.max(0, u0), u1, 3);
        }
        g.restore();
        const q = B(u),
          q2 = B(Math.min(1, u + 0.02)),
          dx = q2[0] - q[0];
        envelope(
          q[0],
          q[1],
          Math.atan2(q2[1] - q[1], Math.abs(dx) || 1e-6) * (dx >= 0 ? 1 : -1) * 0.6,
          Math.min(1, (a - 2.9) / 0.15),
        );
      }

      if (a >= 3.75 && a < 4.4) {
        /* Settlement hits & bursts */
        const k = (a - 3.75) / 0.65,
          e = 1 - Math.pow(1 - k, 3);
        g.save();
        g.globalAlpha = 1 - k;
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(hx, hy, p.w * 0.2 + e * p.w * 0.32, 0, 6.2832);
        g.stroke();
        g.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const an = (i / 10) * 6.2832 + s.t0,
            r0 = p.w * 0.3 + e * p.w * 0.22,
            r1 = r0 + 12 * (1 - k);
          g.beginPath();
          g.moveTo(hx + Math.cos(an) * r0, hy + Math.sin(an) * r0);
          g.lineTo(hx + Math.cos(an) * r1, hy + Math.sin(an) * r1);
          g.stroke();
        }
        g.restore();
      }

      if (a >= 5.3 && a < 6) {
        /* Relief receipt travels back to the ledger */
        const u = 1 - ease((a - 5.3) / 0.7);
        g.save();
        for (let i = 0; i < 8; i++) {
          const u0 = u + (0.22 * i) / 8,
            u1 = u + (0.22 * (i + 1)) / 8;
          if (u0 >= 1) break;
          g.globalAlpha = (1 - i / 8) * 0.7;
          g.lineWidth = 3 * (1 - i / 10);
          seg(u0, Math.min(1, u1), 3);
        }
        const q = B(u);
        g.globalAlpha = 1;
        g.shadowColor = al(0.8);
        g.shadowBlur = 12;
        g.fillStyle = COL;
        g.beginPath();
        g.arc(q[0], q[1], 6, 0, 6.2832);
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(q[0], q[1], 2.4, 0, 6.2832);
        g.fill();
        g.restore();
      }
    }

    let mx = 0,
      tmx = 0;
    const onMove = (e: PointerEvent) => {
      tmx = (e.clientX - root.getBoundingClientRect().left) / W - 0.5;
    };
    addEventListener("pointermove", onMove);

    function tick(now: number, dt: number, draw: boolean) {
      mx += (tmx - mx) * Math.min(1, dt * 4);
      for (const p of P) stepPeep(p, now, dt, W, mx, rnd, draw);

      if (hoveredP && hoverTip && hoverTip.style.display !== "none") {
        const [hx, hy] = head(hoveredP);
        hoverTip.style.left = `${hx.toFixed(1)}px`;
        hoverTip.style.top = `${(hy - 24).toFixed(1)}px`;
      }

      if (now >= nextAt) start(now);
      if (draw) g.clearRect(0, 0, W, H);

      for (const s of S) {
        if (!s.p) continue;
        const a = now - s.t0,
          p = s.p,
          d = s.d;
        if (s.st < 1 && a >= 0.9) {
          s.st = 1;
          s.box.className = "tbox";
          s.box.innerHTML = `<span class="tg ${d.tc}">${d.tag}</span>${d.signal}`;
          pop(s.box, true);
        }
        if (s.st < 2 && a >= 1.8) {
          s.st = 2;
          comp = { d, t0: now, n: -1 };
          clab.textContent = d.lab;
          ctxt.textContent = "";
          pop(cbox, true);
          if (phoneStatusText) phoneStatusText.textContent = `${d.tag} · Reviewing`;
          if (phoneSwipeChip) phoneSwipeChip.textContent = "TARGETING ➔";
          if (phoneIndicator) (phoneIndicator as HTMLElement).style.background = "var(--route)";
        }
        if (s.st < 3 && a >= 2.9) {
          s.st = 3;
          if (comp && comp.d === d) {
            pop(cbox, false);
            comp = null;
          }
          bump(1.16);
          hit("p1");
          if (phoneStatusText) phoneStatusText.textContent = `Swiped Right · Paid!`;
          if (phoneSwipeChip) phoneSwipeChip.textContent = "USDC SENT ✓";
          if (phoneIndicator) (phoneIndicator as HTMLElement).style.background = "#4ade80";
        }
        if (s.st < 4 && a >= 3.75) {
          s.st = 4;
          p.state = "read";
          p.reached = true;
          p.img.style.filter = `drop-shadow(0 0 14px ${al(0.6)})`;
          hop(p);
        }
        if (s.st < 5 && a >= 4.45) {
          s.st = 5;
          flip(s);
          hit("p2");
        }
        if (s.st < 6 && a >= 6) {
          s.st = 6;
          bump(1.1);
          p.el.classList.add("done");
          if (phoneStatusText) phoneStatusText.textContent = `100% Cleared`;
          if (phoneSwipeChip) phoneSwipeChip.textContent = "CONFIRMED ✓";
        }
        if (s.st < 7 && a >= 6.7) {
          s.st = 7;
          pop(s.box, false);
          p.state = "walk";
          p.el.style.zIndex = p.t | 0;
          p.img.style.transform = `scaleX(${p.dir})`;
          p.img.style.filter = `drop-shadow(0 0 8px ${al(0.45)})`;
          if (phoneStatusText) phoneStatusText.textContent = `Swipe Active`;
          if (phoneSwipeChip) phoneSwipeChip.textContent = "SWIPE ➔";
        }
        if (a >= 7.1) {
          s.p = null;
          continue;
        }
        if (draw) {
          const [hx, hy] = head(p);
          s.hx = hx;
          s.ty = hy - p.h * 0.21 - 14;
          let lift = 0;
          for (const o of S)
            if (o !== s && o.p && o.t0 < s.t0 && Math.abs(o.hx - hx) < 350 && Math.abs(o.ty - s.ty) < 46)
              lift = -46;
          s.ly += (lift - s.ly) * Math.min(1, dt * 8);
          const tipX = W < 640 ? Math.max(134, Math.min(W - 134, hx)) : hx;
          s.tip.style.transform = `translate(${tipX.toFixed(1)}px,${(s.ty + s.ly).toFixed(1)}px)`;
          drawReach(s, a, now, hx, hy);
        }
      }

      /* ── Draw Active Interactive Demo Settle Beams ── */
      if (draw) {
        for (let i = activeUserBeams.length - 1; i >= 0; i--) {
          const beam = activeUserBeams[i];
          const a = now - beam.t0;
          const p = beam.p;
          const [hx, hy] = head(p);

          // Settle impact event at 0.60s: person hops, checkmark pops, phone updates!
          if (a >= 0.60 && !beam.hitDone) {
            beam.hitDone = true;
            hop(p);
            p.el.classList.add("done");
            bump(1.2);
            hit("p1");
            if (phoneStatusText) phoneStatusText.textContent = `100% Cleared ✓`;
            if (phoneSwipeChip) phoneSwipeChip.textContent = "USDC SENT ✓";
            if (phoneIndicator) (phoneIndicator as HTMLElement).style.background = "#4ade80";

            // Spawn celebration sparkles radiating from head
            for (let k = 0; k < 18; k++) {
              const angle = (k / 18) * Math.PI * 2 + Math.random() * 0.3;
              const spd = 65 + Math.random() * 95;
              beam.sparks.push({
                x: hx,
                y: hy,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd - 35,
                color: k % 2 === 0 ? "#ea6a32" : "#f5dc91",
                size: 2.5 + Math.random() * 3,
                alpha: 1,
              });
            }

            // Update tooltip card if this person is currently hovered
            if (hoveredP === p) {
              showTipForPerson(p);
            }
          }

          const { BY } = getLayout();
          const P0 = [W / 2, BY];
          const P1 = [(P0[0] + hx) / 2, Math.min(BY, hy) - (35 + Math.abs(hx - P0[0]) * 0.08)];
          const B = (u: number) => {
            const v = 1 - u;
            return [
              v * v * P0[0] + 2 * v * u * P1[0] + u * u * hx,
              v * v * P0[1] + 2 * v * u * P1[1] + u * u * hy,
            ];
          };

          // Targeting crosshair on head
          if (a < 0.60) {
            const R = p.w * 0.28;
            const progress = Math.min(1, a / 0.22);
            g.save();
            g.translate(hx, hy);
            g.rotate(now * 4);
            g.strokeStyle = "#ea6a32";
            g.shadowColor = "rgba(234, 106, 50, 0.85)";
            g.shadowBlur = 14;
            g.lineWidth = 2.5;
            g.setLineDash([R * 0.45, R * 0.25]);
            g.beginPath();
            g.arc(0, 0, R * (1.8 - 0.8 * progress), 0, Math.PI * 2);
            g.stroke();
            g.restore();

            // Laser guide alignment line
            g.save();
            g.strokeStyle = "#ea6a32";
            g.lineWidth = 2;
            g.shadowColor = "rgba(234, 106, 50, 0.75)";
            g.shadowBlur = 10;
            g.setLineDash([5, 5]);
            g.lineDashOffset = -now * 32;
            g.beginPath();
            for (let step = 0; step <= 24; step++) {
              const q = B((step / 24) * Math.min(1, a / 0.22));
              step === 0 ? g.moveTo(q[0], q[1]) : g.lineTo(q[0], q[1]);
            }
            g.stroke();
            g.restore();
          }

          // Flying USDC ticket packet along arc
          if (a >= 0.16 && a < 0.60) {
            const u = ease((a - 0.16) / 0.44);
            const q = B(u);
            const q2 = B(Math.min(1, u + 0.02));
            const dx = q2[0] - q[0];
            const rot = Math.atan2(q2[1] - q[1], Math.abs(dx) || 1e-6) * (dx >= 0 ? 1 : -1) * 0.6;

            // Golden blazing glow tail
            g.save();
            g.shadowColor = "rgba(234, 106, 50, 0.95)";
            g.shadowBlur = 18;
            g.strokeStyle = "#ea6a32";
            g.lineWidth = 6;
            g.beginPath();
            for (let step = 0; step <= 12; step++) {
              const trailU = Math.max(0, u - step * 0.025);
              const tq = B(trailU);
              step === 0 ? g.moveTo(tq[0], tq[1]) : g.lineTo(tq[0], tq[1]);
            }
            g.stroke();
            g.restore();

            envelope(q[0], q[1], rot, Math.min(1.25, (a - 0.16) / 0.1));
          }

          // Expanding shockwave & flying celebration sparks
          if (a >= 0.60 && a < 1.35) {
            const shockK = (a - 0.60) / 0.6;
            const shockR = p.w * 0.22 + shockK * p.w * 0.42;
            g.save();
            g.globalAlpha = Math.max(0, 1 - shockK);
            g.strokeStyle = "#ea6a32";
            g.lineWidth = 3 * (1 - shockK);
            g.beginPath();
            g.arc(hx, hy, shockR, 0, Math.PI * 2);
            g.stroke();
            g.restore();

            for (const spark of beam.sparks) {
              spark.x += spark.vx * dt;
              spark.y += spark.vy * dt;
              spark.vy += 130 * dt;
              spark.alpha = Math.max(0, 1 - (a - 0.60) / 0.65);

              g.save();
              g.globalAlpha = spark.alpha;
              g.fillStyle = spark.color;
              g.beginPath();
              g.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
              g.fill();
              g.restore();
            }
          }

          // Cleanup completed beam
          if (a >= 1.35) {
            activeUserBeams.splice(i, 1);
            if (activeUserBeams.length === 0) {
              if (phoneStatusText) phoneStatusText.textContent = "Swipe Active";
              if (phoneSwipeChip) phoneSwipeChip.textContent = "SWIPE ➔";
            }
          }
        }
      }

      if (comp) {
        const L = comp.d.line,
          n = Math.ceil(Math.min(1, (now - comp.t0) / 0.8) * L.length);
        if (n !== comp.n) {
          comp.n = n;
          ctxt.textContent = L.slice(0, n);
        }
      }
    }

    let raf = 0;
    if (frozen) {
      let i = 0;
      for (; i < 1500; i++) {
        tick(i / 60, 1 / 60, false);
        if (
          i > 420 &&
          S.filter((s) => s.p).length > 1 &&
          S.some((s) => s.p && i / 60 - s.t0 > 3.32 && i / 60 - s.t0 < 3.4)
        )
          break;
      }
      tick(i / 60, 0, true);
      $(".p1")?.classList.add("lit");
    } else {
      animate(
        root.querySelectorAll("h1 .w"),
        { opacity: [0, 1], y: [28, 0], filter: ["blur(10px)", "blur(0px)"] },
        { duration: 0.9, ease: [0.2, 0.7, 0.2, 1], delay: stagger(0.08) },
      );
      animate(
        root.querySelectorAll(".kick,.lead,.ctas,.stats-strip"),
        { opacity: [0, 1], y: [16, 0] },
        { duration: 0.8, ease: [0.2, 0.7, 0.2, 1], delay: stagger(0.1, { startDelay: 0.25 }) },
      );
      animate(btile, { scale: [0, 1] }, { type: "spring", stiffness: 300, damping: 16, delay: 0.6 });
      animate(crowd, { opacity: [0, 1] }, { duration: 0.9 });

      let last = performance.now(),
        now = 0;
      const loop = (ms: number) => {
        const dt = Math.min(0.25, Math.max(0, (ms - last) / 1000));
        last = ms;
        now += dt;
        tick(now, dt, true);
        raf = requestAnimationFrame(loop);
      };
      loop(last);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener("pointermove", onMove);
      S.forEach((s) => s.tip.remove());
      hoverTip.remove();
      if (hoverTimeout) clearTimeout(hoverTimeout);
      crowd.innerHTML = "";
    };
  }, [data]);

  return (
    <div ref={ref} className={`rch ${className}`}>
      <style>{CSS}</style>
      <div className="bg" aria-hidden="true">
        <i className="b1" />
        <i className="b2" />
        <i className="b3" />
        <i className="b4" />
        <div className="dome" />
        <svg className="grain">
          <filter id="rch-n">
            <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves={2} stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#rch-n)" />
        </svg>
      </div>

      {showNav && (
        <header className="nav">
          <div className="in">
            <a className="brand" href="#">
              <img src={DEFAULT_LOGO} alt="" />
              {brand}
            </a>
            <nav className="links">
              <a href="#">Requests</a>
              <a href="#">Ledger</a>
              <a href="#">Passkeys</a>
              <a href="#">Arc Blockchain</a>
            </nav>
            <div className="acts">
              <button
                type="button"
                className="btn ghost"
                onClick={switchRoleCta?.onClick}
              >
                Donor mode
              </button>
              <button
                type="button"
                className="btn pri"
                onClick={primaryCta?.onClick}
              >
                Submit a bill
              </button>
            </div>
          </div>
        </header>
      )}

      <main className="hero">
        <h1>
          {headlinePre && <span className="w">{headlinePre}</span>}{" "}
          <span className="ph p1">
            <span className="w">{headlineLit1}</span>
          </span>{" "}
          {headlineMid && <span className="w">{headlineMid}</span>}{" "}
          <span className="ph p2">
            <span className="headline-accent">
              <span className="w">{headlineLit2}</span>
            </span>
          </span>
        </h1>
        <p className="lead">{lead}</p>

        {(primaryCta || secondaryCta || switchRoleCta) && (
          <div className="ctas">
            {primaryCta && (
              <button
                type="button"
                className="btn pri"
                onClick={primaryCta.onClick}
              >
                <FileText size={16} strokeWidth={2.4} />
                <span>{primaryCta.label}</span>
              </button>
            )}
            {secondaryCta && (
              <button
                type="button"
                className="btn"
                onClick={secondaryCta.onClick}
              >
                <Receipt size={15} strokeWidth={2.2} />
                <span>{secondaryCta.label}</span>
              </button>
            )}
            {switchRoleCta && (
              <button
                type="button"
                className="btn ghost"
                onClick={switchRoleCta.onClick}
                style={{ fontSize: 13, textDecoration: "underline", textUnderlineOffset: 4 }}
              >
                <span>{switchRoleCta.label}</span>
                <ArrowRight size={13} strokeWidth={2.2} />
              </button>
            )}
          </div>
        )}
      </main>

      <div className="crowd" aria-hidden="true" />
      <canvas className="fx" aria-hidden="true" />

      <div className="requester-donor" aria-hidden="true">
        <img src="/goodburn_elon_notion.svg" alt="" width="1536" height="1024" decoding="async" />
        <svg className="requester-donor-route" viewBox="0 0 56 36" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <g className="requester-donor-route-wide">
            <path className="requester-donor-ray" d="M4 1C53 -3 106 -5 136 26" />
            <path d="M126 23L136 26L132 16" />
          </g>
          <g className="requester-donor-route-narrow">
            <path className="requester-donor-ray" d="M3 1C42 7 48 52 0 68" />
            <path d="M6 60L0 68L10 69" />
          </g>
        </svg>
      </div>

      {/* ── Billionaire's Luxury Handheld Deck / Phone Device ── */}
      <div className="beacon" aria-label="GoodBurn Beacon">
        <div className="phone-chassis">
          <div className="phone-emitter">
            <span className="emitter-jewel" />
          </div>

          <div className="phone-screen">
            <div className="phone-status-row">
              <span className="phone-brand-tag"><span className="phone-avatar-box" aria-hidden="true" />Arc Testnet</span>
              <span className="phone-net-badge">● Live demo</span>
            </div>

            <div className="phone-content-row">
              <div className="phone-info">
                <div className="phone-owner">GoodBurn Beacon</div>
                <div className="phone-status-pill">
                  <span className="phone-indicator" />
                  <span className="phone-status-text">Swipe Active</span>
                </div>
              </div>
              <div className="phone-swipe-chip">
                <span className="phone-swipe-text">SWIPE ➔</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Floating Interactive Demo Hint Pill ── */}
      <div className="crowd-demo-hint" aria-hidden="true">
        <span className="cdh-dot" />
        <span className="hidden sm:inline">Hover any person to view bill · Click [Settle] to fire beam!</span>
        <span className="inline sm:hidden">Tap any peep to view bill &amp; settle!</span>
      </div>

      {/* Floating 280-char Pitch Compose Box */}
      <div className="compose" aria-hidden="true">
        <div className="cen">
          <div className="cbox">
            <span className="lab" />
            <span className="txt" />
            <i className="caret" />
          </div>
        </div>
      </div>

    </div>
  );
}

export default ColdEmailCrowdHero;
