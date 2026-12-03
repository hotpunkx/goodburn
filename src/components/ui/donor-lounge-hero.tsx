"use client";

/* GoodBurn / BillSwipe — Lazy Richman Donor Hero
   Matches the editorial cream/terracotta/ink theme of ColdEmailCrowdHero,
   reversing the story for the Donor: incoming requests queue in the OLED Beacon
   and flow down a curved arc to the bored billionaire's phone, who lazily
   flicks golden USDC coins back along the arc to clear bills on Arc Blockchain. */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Receipt, Smartphone, Sparkles } from "lucide-react";
import { formatUnits } from "viem";
import { USDC_DECIMALS } from "../../contract";
import type { Bill } from "../../types";
import { placePeep, stepPeep, type PeepWalker } from "./peep-movement";

export interface DemoBillItem {
  id: string;
  tag: string;
  tc: "caution" | "route" | "plain";
  title: string;
  amount: string;
  pitch: string;
  reaction: string;
}

const FALLBACK_BILLS: DemoBillItem[] = [
  {
    id: "demo-1",
    tag: "Rent",
    tc: "caution",
    title: "Past-due lease notice",
    amount: "$650",
    pitch: "Single mom of two waiting on Friday overtime before eviction notice.",
    reaction: "🥱 *yawn* Eviction on a Tuesday? Take $650.",
  },
  {
    id: "demo-2",
    tag: "Vet",
    tc: "route",
    title: "Emergency puppy surgery",
    amount: "$340",
    pitch: "Rescue pup swallowed a rubber toy at Maple Vet. Needs surgery today.",
    reaction: "🐶 Fine. Puppies always win. Flicked $340.",
  },
  {
    id: "demo-3",
    tag: "Tuition",
    tc: "caution",
    title: "Nursing clinical hold",
    amount: "$480",
    pitch: "Final semester nursing student short $480 before clinical sign-off.",
    reaction: "🩺 Respect the hustle. Sent $480.",
  },
  {
    id: "demo-4",
    tag: "Utilities",
    tc: "route",
    title: "Winter heat shutoff",
    amount: "$185",
    pitch: "Freeze warning tonight and electric shutoff notice arrived yesterday.",
    reaction: "☕ Nobody freezes while I'm on a yacht. $185.",
  },
  {
    id: "demo-5",
    tag: "Dental",
    tc: "plain",
    title: "Emergency molar relief",
    amount: "$220",
    pitch: "Uninsured freelance illustrator with severe tooth infection since Monday.",
    reaction: "😬 Toothaches ruin everything. Cleared $220.",
  },
];

const CSS = `
.dlh {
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

[data-theme="dark"] .dlh {
  --ac: 201, 167, 107;
}

.dlh, .dlh * { box-sizing: border-box; }
.dlh {
  position: relative;
  width: 100%;
  min-height: calc(100dvh - 58px);
  overflow: hidden;
  background: var(--base);
  color: var(--ink);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
  display: flex;
  align-items: center;
}

.dlh .bg { position: absolute; inset: 0; overflow: hidden; background: var(--base); pointer-events: none; }
.dlh .bg i { position: absolute; border-radius: 50%; filter: blur(80px); opacity: 0.28; will-change: transform; }
.dlh .b1 { left: -12%; top: 44%; width: 52%; height: 80%; background: var(--c1); animation: dlh-d1 24s ease-in-out infinite alternate; }
.dlh .b2 { left: 28%; top: 55%; width: 50%; height: 74%; background: var(--c2); animation: dlh-d2 28s ease-in-out infinite alternate; }
.dlh .b3 { right: -12%; top: 28%; width: 54%; height: 84%; background: var(--c3); animation: dlh-d3 26s ease-in-out infinite alternate; }
.dlh .b4 { left: 54%; top: 12%; width: 28%; height: 38%; background: var(--c4); animation: dlh-d2 20s ease-in-out infinite alternate-reverse; }
.dlh .grain { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.045; }

@keyframes dlh-d1 { to { transform: translate(8%, -6%) scale(1.07); } }
@keyframes dlh-d2 { to { transform: translate(-7%, -4%) scale(1.09); } }
@keyframes dlh-d3 { to { transform: translate(-6%, 5%) scale(1.05); } }

.dlh .fx {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 6;
  pointer-events: none;
}

.dlh .stage {
  position: relative;
  z-index: 4;
  width: 100%;
  max-width: 1260px;
  margin: 0 auto;
  padding: clamp(20px, 3.6vh, 44px) clamp(18px, 3.6vw, 44px);
  display: grid;
  grid-template-columns: minmax(320px, 1.02fr) minmax(360px, 1.08fr);
  gap: clamp(24px, 4vw, 56px);
  align-items: center;
}

/* ── Left Editorial Column ── */
.dlh .left-col {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.dlh .kick {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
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
.dlh .kick-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--route);
}

.dlh h1 {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-display-xl);
  line-height: 1.03;
  letter-spacing: -0.028em;
  font-weight: 700;
  color: var(--ink);
}
.dlh h1 .accent-line {
  display: block;
  color: var(--route);
  font-style: italic;
  margin-top: 2px;
}
.dlh .ph {
  position: relative;
  white-space: nowrap;
  display: inline-block;
}
.dlh .ph::after {
  content: "";
  position: absolute;
  z-index: -1;
  left: -0.04em;
  right: -0.04em;
  bottom: 0.08em;
  height: 0.3em;
  border-radius: 0.08em;
  background: var(--rline);
  transform: scaleX(0);
  transform-origin: 0 50%;
  opacity: 0;
}
.dlh .ph.hit::after { animation: dlh-mark 1.7s cubic-bezier(0.5, 0, 0.2, 1); }
.dlh .ph.lit::after { transform: scaleX(1); opacity: 1; }

@keyframes dlh-mark {
  0% { transform: scaleX(0); opacity: 1; }
  30% { transform: scaleX(1); opacity: 1; }
  78% { transform: scaleX(1); opacity: 1; }
  100% { transform: scaleX(1); opacity: 0; }
}

.dlh .lead {
  margin: 0;
  max-width: 470px;
  font-size: clamp(14.5px, 1.35vw, 17px);
  line-height: 1.55;
  color: var(--muted);
}

.dlh .ctas {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 11px;
  margin-top: 2px;
}

.dlh .btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 45px;
  padding: 0 18px;
  border-radius: 10px;
  border: 1.5px solid var(--border-dark);
  background: var(--panel);
  box-shadow: 2.5px 2.5px 0 var(--border-dark);
  color: var(--ink);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.14s, box-shadow 0.14s, background 0.14s;
}
.dlh .btn:hover { transform: translateY(-1px); box-shadow: 3.5px 3.5px 0 var(--border-dark); }
.dlh .btn:active { transform: translateY(1px); box-shadow: 1.5px 1.5px 0 var(--border-dark); }
.dlh .btn.pri {
  background: var(--route);
  color: var(--on-primary);
  border-color: #181715;
  box-shadow: 3px 3px 0 #181715;
}
.dlh .btn.pri:hover {
  background: var(--primary-hover);
  box-shadow: 4px 4px 0 #181715;
}

.dlh .ledger-strip {
  width: 100%;
  max-width: 440px;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid rgba(24, 23, 21, 0.16);
}
[data-theme="dark"] .dlh .ledger-strip {
  border-top-color: rgba(247, 245, 238, 0.16);
}
.dlh .ledger-val {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 22px;
  line-height: 1.1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
.dlh .ledger-lbl {
  margin-top: 3px;
  font-family: "JetBrains Mono", monospace;
  font-size: 11px;
  color: var(--muted);
}

.dlh .switch-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: none;
  border: 0;
  padding: 2px 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink2);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.dlh .switch-link:hover { color: var(--route); }

/* ── Right Visual Stage (Sketch Layout: Top-Left Beacon ➔ Bottom-Right Donor Swiping Phone) ── */
.dlh .right-col {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  min-height: 470px;
  justify-content: space-between;
  gap: 24px;
}

/* 1. The BEACON (positioned top-left of the right column, bridging headlines & richman) */
.dlh .beacon-wrap {
  align-self: flex-start;
  position: relative;
  z-index: 8;
  width: min(100%, 304px);
  margin-left: clamp(-24px, -2vw, 0px);
}

.dlh .beacon-chassis {
  position: relative;
  border-radius: 16px;
  background: #181715;
  padding: 3.5px;
  border: 2px solid #181715;
  box-shadow:
    0 16px 32px -10px rgba(0, 0, 0, 0.4),
    4px 4px 0 #181715;
  transition: transform 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.dlh .beacon-chassis.bump {
  transform: scale(1.04) translateY(-2px);
}
.dlh .beacon-emitter {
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
.dlh .emitter-jewel {
  width: 8px;
  height: 4px;
  border-radius: 2px;
  background: var(--route);
  box-shadow: 0 0 10px var(--route);
}

.dlh .beacon-screen {
  border-radius: 12px;
  background: linear-gradient(165deg, #2a251e 0%, #161412 100%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  padding: 9px 12px;
  color: #f7f5ee;
  position: relative;
  overflow: hidden;
}
.dlh .beacon-screen::before {
  content: "";
  position: absolute;
  top: 0;
  left: -40%;
  width: 180%;
  height: 42%;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0.1), transparent);
  transform: rotate(-10deg);
  pointer-events: none;
}

.dlh .beacon-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: "JetBrains Mono", monospace;
  font-size: 9.5px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.65);
  border-bottom: 1px dashed rgba(255, 255, 255, 0.14);
  padding-bottom: 5px;
  margin-bottom: 7px;
}
.dlh .beacon-brand { color: var(--route); letter-spacing: 0.05em; text-transform: uppercase; }
.dlh .beacon-live { display: inline-flex; align-items: center; gap: 4px; color: #4ade80; }
.dlh .beacon-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 6px #4ade80;
}

.dlh .beacon-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.dlh .beacon-tag {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 4px;
  font-family: "JetBrains Mono", monospace;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  background: rgba(234, 106, 50, 0.2);
  color: #f59e6d;
  border: 1px solid rgba(234, 106, 50, 0.45);
  margin-bottom: 3px;
}
.dlh .beacon-tag.cleared {
  background: rgba(74, 222, 128, 0.18);
  color: #4ade80;
  border-color: rgba(74, 222, 128, 0.45);
}
.dlh .beacon-title {
  font-family: var(--font-display);
  font-size: 13.5px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 165px;
}
.dlh .beacon-amt {
  font-family: "JetBrains Mono", monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.72);
  margin-top: 1px;
}

.dlh .beacon-flick-btn {
  flex-shrink: 0;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(234, 106, 50, 0.7);
  background: rgba(234, 106, 50, 0.22);
  color: #f7a078;
  font-family: "JetBrains Mono", monospace;
  font-size: 10px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.12s, background 0.12s;
}
.dlh .beacon-flick-btn:hover {
  background: #ea6a32;
  color: #181715;
  transform: translateY(-1px);
}
.dlh .beacon-flick-btn.cleared {
  border-color: rgba(74, 222, 128, 0.65);
  background: rgba(74, 222, 128, 0.18);
  color: #4ade80;
}

.dlh .beacon-pitch {
  margin-top: 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 10px;
  background: var(--panel);
  border: 1.5px solid var(--border-dark);
  box-shadow: 2px 2px 0 var(--border-dark);
  font-size: 11.5px;
  color: var(--ink2);
  max-width: 295px;
  line-height: 1.35;
}

/* 2. The DONOR SWIPING PHONE Card (bottom-right) */
.dlh .donor-plate-wrap {
  position: relative;
  z-index: 5;
  width: min(100%, 440px);
  align-self: flex-end;
  margin-top: 12px;
}

.dlh .donor-plate {
  position: relative;
  background: var(--panel);
  border: 2px solid var(--border-dark);
  border-radius: 16px;
  padding: 10px;
  box-shadow: 5px 5px 0 var(--border-dark);
  margin: 0;
}

.dlh .donor-img-box {
  position: relative;
  border-radius: 10px;
  border: 1.5px solid var(--border-dark);
  overflow: hidden;
  background: #f7f5ee;
  cursor: pointer;
}
.dlh .donor-img-box img {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  display: block;
}

/* Hotspot positioned directly over the richman's phone hand inside richman-donor.jpg */
.dlh .phone-hotspot {
  position: absolute;
  left: 62.5%;
  top: 39%;
  width: 18px;
  height: 18px;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.dlh .phone-pulse {
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  border: 2px solid var(--route);
  opacity: 0;
  transform: scale(0.6);
}
.dlh .phone-pulse.active {
  animation: dlh-pulse 0.75s cubic-bezier(0.2, 0.8, 0.3, 1);
}
@keyframes dlh-pulse {
  0% { opacity: 0.95; transform: scale(0.4); }
  100% { opacity: 0; transform: scale(2.2); }
}

.dlh .mood-pill {
  position: absolute;
  left: 10px;
  top: 10px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.94);
  border: 1.5px solid #181715;
  box-shadow: 2px 2px 0 #181715;
  font-size: 11px;
  font-weight: 700;
  color: #181715;
  max-width: calc(100% - 20px);
}
.dlh .boredom-badge {
  position: absolute;
  right: 10px;
  bottom: 10px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 8px;
  background: #181715;
  color: #f7f5ee;
  font-family: "JetBrains Mono", monospace;
  font-size: 10px;
  font-weight: 700;
}

.dlh .donor-caption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 4px 2px;
  font-size: 12px;
  color: var(--ink2);
}
.dlh .donor-caption-quote {
  font-family: var(--font-display);
  font-style: italic;
  font-weight: 500;
}
.dlh .donor-caption-chain {
  font-family: "JetBrains Mono", monospace;
  font-size: 10.5px;
  color: var(--muted);
  white-space: nowrap;
}

.dlh .dlh-crowd {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 36px;
  height: 145px;
  z-index: 2;
  pointer-events: none;
  overflow: hidden;
  opacity: 0.78;
}
.dlh .dlh-footer {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 36px;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 clamp(14px, 3vw, 32px);
  border-top: 1px solid rgba(24, 23, 21, 0.12);
  background: rgba(247, 245, 238, 0.72);
  backdrop-filter: blur(6px);
  font-family: "JetBrains Mono", monospace;
  font-size: 10.5px;
  color: var(--muted);
}
[data-theme="dark"] .dlh .dlh-footer {
  border-top-color: rgba(247, 245, 238, 0.14);
  background: rgba(22, 21, 19, 0.75);
}
.dlh .pw { position: absolute; left: 0; pointer-events: none; }
.dlh .pe {
  width: 100%;
  height: 100%;
  will-change: transform;
  transform-origin: 50% 88%;
}
.dlh .pw img {
  display: block;
  width: 100%;
  height: 100%;
}

@media (max-width: 920px) {
  .dlh {
    min-height: auto;
    padding-bottom: 148px;
  }
  .dlh .dlh-crowd {
    height: 108px;
    bottom: 36px;
  }
  .dlh .stage {
    grid-template-columns: 1fr;
    gap: 28px;
  }
  .dlh .right-col {
    min-height: auto;
    align-items: stretch;
  }
  .dlh .beacon-wrap {
    margin-left: 0;
    width: 100%;
    max-width: 340px;
  }
  .dlh .donor-plate-wrap {
    width: 100%;
    max-width: 460px;
    margin-top: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dlh * { animation: none !important; transition: none !important; }
}
`;

export interface DonorLoungeHeroProps {
  onNavigate: (tab: "swipe" | "donations") => void;
  onSwitchRole: (role: "requester") => void;
  totalPaid: string;
  billsCleared: number;
  billsOpen: number;
  bills?: Bill[];
  isMobileFrame?: boolean;
}

export function DonorLoungeHero({
  onNavigate,
  onSwitchRole,
  totalPaid,
  billsCleared,
  billsOpen,
  bills = [],
  isMobileFrame = false,
}: DonorLoungeHeroProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const beaconRef = useRef<HTMLDivElement>(null);
  const phoneSpotRef = useRef<HTMLDivElement>(null);
  const crowdRef = useRef<HTMLDivElement>(null);

  const demoQueue = useMemo<DemoBillItem[]>(() => {
    const liveOpen = bills
      .filter((b) => b && b.status === "Open")
      .slice(0, 4)
      .map((b) => {
        const rem = Number(formatUnits(b.amount - b.funded, USDC_DECIMALS));
        const amtStr = `$${rem.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
        return {
          id: `live-${b.id.toString()}`,
          tag: b.category || "Bill",
          tc: "caution" as const,
          title: b.title || `Bill #${b.id.toString()}`,
          amount: amtStr,
          pitch: b.pitch || "Real overdue request live on Arc Blockchain.",
          reaction: `🤌 *lazy flick* Fine, take ${amtStr}.`,
        };
      });
    return liveOpen.length > 0 ? [...liveOpen, ...FALLBACK_BILLS] : FALLBACK_BILLS;
  }, [bills]);

  const [billIndex, setBillIndex] = useState(0);
  const [phase, setPhase] = useState<"incoming" | "swiping" | "cleared">("incoming");
  const [boredom, setBoredom] = useState(94);
  const [demoPaidCount, setDemoPaidCount] = useState(0);
  const [pulseKey, setPulseKey] = useState(0);
  const manualTriggerRef = useRef<(() => void) | null>(null);

  const activeBill = demoQueue[billIndex % demoQueue.length];

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = root.clientWidth;
    let H = root.clientHeight;
    const resize = () => {
      W = root.clientWidth;
      H = root.clientHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(root);

    const ease = (k: number) =>
      k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

    let cycleStart = performance.now() / 1000;
    const CYCLE_DUR = 5.4;
    let currentIdx = 0;
    let lastPhase: "incoming" | "swiping" | "cleared" = "incoming";
    let sparks: { x: number; y: number; vx: number; vy: number; color: string; r: number }[] = [];
    let burstSpawned = false;

    const triggerNow = () => {
      const now = performance.now() / 1000;
      // Jump straight to the swiping -> golden coin arc phase!
      cycleStart = now - 1.95;
      burstSpawned = false;
      setPulseKey((k) => k + 1);
    };
    manualTriggerRef.current = triggerNow;

    const getAnchors = () => {
      const rr = root.getBoundingClientRect();
      const br = beaconRef.current?.getBoundingClientRect();
      const pr = phoneSpotRef.current?.getBoundingClientRect();

      const p0 = br
        ? { x: br.right - rr.left - 18, y: br.top - rr.top + br.height * 0.52 }
        : { x: W * 0.56, y: H * 0.25 };

      const p2 = pr
        ? { x: pr.left - rr.left + pr.width * 0.5, y: pr.top - rr.top + pr.height * 0.5 }
        : { x: W * 0.82, y: H * 0.62 };

      const ctrl = {
        x: (p0.x + p2.x) * 0.5 + 36,
        y: Math.min(p0.y, p2.y) - 68,
      };
      return { p0, ctrl, p2 };
    };

    const bezier = (
      p0: { x: number; y: number },
      p1: { x: number; y: number },
      p2: { x: number; y: number },
      u: number,
    ) => {
      const v = 1 - u;
      return {
        x: v * v * p0.x + 2 * v * u * p1.x + u * u * p2.x,
        y: v * v * p0.y + 2 * v * u * p1.y + u * u * p2.y,
      };
    };

    const drawBillEnvelope = (x: number, y: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = "#fff8ed";
      ctx.strokeStyle = "#181715";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-13, -9, 26, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-11, -7);
      ctx.lineTo(0, 1.5);
      ctx.lineTo(11, -7);
      ctx.strokeStyle = "#ea6a32";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    };

    const drawGoldenCoin = (x: number, y: number, scale: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.shadowColor = "rgba(234, 106, 50, 0.75)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#f5dc91";
      ctx.strokeStyle = "#181715";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.fillStyle = "#ea6a32";
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#181715";
      ctx.font = "800 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", 0, 0.5);
      ctx.restore();
    };

    let raf = 0;
    let lastTime = performance.now() / 1000;

    const frame = () => {
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, Math.max(0, now - lastTime));
      lastTime = now;

      let elapsed = now - cycleStart;
      if (elapsed >= CYCLE_DUR) {
        cycleStart = now;
        elapsed = 0;
        burstSpawned = false;
        currentIdx = (currentIdx + 1) % demoQueue.length;
        setBillIndex(currentIdx);
      }

      const nextPhase: "incoming" | "swiping" | "cleared" =
        elapsed < 1.9 ? "incoming" : elapsed < 3.15 ? "swiping" : "cleared";

      if (nextPhase !== lastPhase) {
        lastPhase = nextPhase;
        setPhase(nextPhase);
        if (nextPhase === "swiping") {
          setPulseKey((k) => k + 1);
        } else if (nextPhase === "cleared") {
          setBoredom((b) => (b <= 72 ? 94 : b - 3));
          setDemoPaidCount((c) => c + 1);
        }
      }

      ctx.clearRect(0, 0, W, H);
      const { p0, ctrl, p2 } = getAnchors();

      // 1. Base curved terracotta guide line + animated dotted beads (matching the sketch!)
      ctx.save();
      ctx.strokeStyle = "rgba(234, 106, 50, 0.42)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, p2.x, p2.y);
      ctx.stroke();

      // Animated flanking dots along the curve (matching red dotted arcs in user sketch)
      const dotCount = 12;
      for (let i = 1; i < dotCount; i++) {
        const baseU = i / dotCount;
        const offsetPhase = (now * 0.45) % (1 / dotCount);
        const u = nextPhase === "incoming" ? (baseU + offsetPhase) % 1 : (baseU - offsetPhase + 1) % 1;
        const pt = bezier(p0, ctrl, p2, u);
        ctx.fillStyle = nextPhase === "cleared" ? "#2b7a4b" : "#d64045";
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 7, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + 7, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2. Phase A (0 -> 1.9s): Incoming bill envelope from Beacon ➔ Donor's phone
      if (elapsed < 1.9) {
        const u = ease(Math.min(1, elapsed / 1.45));
        const q = bezier(p0, ctrl, p2, u);
        const q2 = bezier(p0, ctrl, p2, Math.min(1, u + 0.03));
        const rot = Math.atan2(q2.y - q.y, q2.x - q.x) * 0.35;

        ctx.save();
        ctx.strokeStyle = "#ea6a32";
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -now * 30;
        ctx.beginPath();
        for (let s = 0; s <= 24; s++) {
          const su = (s / 24) * u;
          const sp = bezier(p0, ctrl, p2, su);
          s === 0 ? ctx.moveTo(sp.x, sp.y) : ctx.lineTo(sp.x, sp.y);
        }
        ctx.stroke();
        ctx.restore();

        drawBillEnvelope(q.x, q.y, rot);
      }

      // 3. Phase B (1.9s -> 3.15s): Lazy swipe! Golden USDC coin flies back Donor Phone ➔ Beacon
      if (elapsed >= 1.9 && elapsed < 3.15) {
        const u = 1 - ease((elapsed - 1.9) / 1.25);
        const q = bezier(p0, ctrl, p2, u);

        // Glowing golden trail behind coin
        ctx.save();
        ctx.shadowColor = "rgba(234, 106, 50, 0.85)";
        ctx.shadowBlur = 12;
        for (let i = 0; i < 12; i++) {
          const t0 = Math.min(1, u + (0.28 * i) / 12);
          const t1 = Math.min(1, u + (0.28 * (i + 1)) / 12);
          const f = 1 - i / 12;
          ctx.globalAlpha = f * 0.85;
          ctx.strokeStyle = i % 2 === 0 ? "#ea6a32" : "#f5dc91";
          ctx.lineWidth = 6 * f + 1.5;
          ctx.beginPath();
          const aPt = bezier(p0, ctrl, p2, t0);
          const bPt = bezier(p0, ctrl, p2, t1);
          ctx.moveTo(aPt.x, aPt.y);
          ctx.lineTo(bPt.x, bPt.y);
          ctx.stroke();
        }
        ctx.restore();

        drawGoldenCoin(q.x, q.y, 1.08);
      }

      // 4. Phase C (3.15s+): Impact burst at Beacon!
      if (elapsed >= 3.15 && !burstSpawned) {
        burstSpawned = true;
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
          const spd = 55 + Math.random() * 90;
          sparks.push({
            x: p0.x,
            y: p0.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 20,
            color: i % 3 === 0 ? "#2b7a4b" : i % 2 === 0 ? "#ea6a32" : "#f5dc91",
            r: 2.5 + Math.random() * 2.5,
          });
        }
      }

      if (elapsed >= 3.15 && elapsed < 3.85) {
        const k = (elapsed - 3.15) / 0.7;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.strokeStyle = "#2b7a4b";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, 12 + k * 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 120 * dt;
        sp.r *= 0.96;
        if (sp.r < 0.4) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [demoQueue]);

  useEffect(() => {
    const crowdEl = crowdRef.current;
    const rootEl = rootRef.current;
    if (!crowdEl || !rootEl) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let seed = 42;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    let W = rootEl.clientWidth || 375;
    const getScale = () => (W < 640 ? 0.24 : 0.42);
    const count = W < 640 ? 14 : 22;

    crowdEl.innerHTML = "";
    const walkers: PeepWalker[] = [];
    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      const pe = document.createElement("div");
      pe.className = "pe";
      const img = document.createElement("img");
      img.alt = "";
      img.draggable = false;
      img.decoding = "async";
      pe.appendChild(img);
      el.appendChild(pe);
      crowdEl.appendChild(el);
      walkers.push(placePeep({ el, pe, img, hovered: false }, true, W, rnd, getScale()));
    }

    let lastMobile = W < 640;
    const ro = new ResizeObserver(() => {
      W = rootEl.clientWidth || 375;
      const isMob = W < 640;
      if (isMob !== lastMobile) {
        lastMobile = isMob;
        const sc = getScale();
        for (const p of walkers) placePeep(p, true, W, rnd, sc);
      }
    });
    ro.observe(rootEl);

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    const loop = (ms: number) => {
      const dt = reducedMotion ? 0 : Math.min(0.15, Math.max(0, (ms - last) / 1000));
      last = ms;
      elapsed += dt;
      const sc = getScale();
      for (const p of walkers) {
        stepPeep(p, elapsed, dt, W, 0, rnd, true, sc);
      }
      if (!reducedMotion) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      crowdEl.innerHTML = "";
    };
  }, []);

  return (
    <div ref={rootRef} className="dlh">
      <style>{CSS}</style>

      {/* Ambient Pastel Blobs + SVG Paper Grain (same DNA as Requester Hero) */}
      <div className="bg" aria-hidden="true">
        <i className="b1" />
        <i className="b2" />
        <i className="b3" />
        <i className="b4" />
        <svg className="grain">
          <filter id="dlh-grain">
            <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves={2} stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#dlh-grain)" />
        </svg>
      </div>

      {/* Small Open Peeps Walking Crowd (Desktop & Mobile) */}
      <div ref={crowdRef} className="dlh-crowd" aria-hidden="true" />

      <footer className="dlh-footer">
        <span>GoodBurn · Direct USDC Patronage</span>
        <span>Arc Blockchain</span>
      </footer>

      {/* Live Trajectory & Coin Physics Canvas */}
      <canvas ref={canvasRef} className="fx" aria-hidden="true" />

      <div
        className="stage"
        style={isMobileFrame ? { gridTemplateColumns: "1fr", padding: "14px 4px" } : undefined}
      >
        {/* ═══ LEFT COLUMN: Headlines + Subline + CTAs + Stats ═══ */}
        <div className="left-col">
          <div className="kick">
            <span className="kick-dot" />
            <span>Arc Blockchain · Lazy Patronage</span>
          </div>

          <h1>
            His yacht
            <br />
            has a yacht.
            <span className="accent-line">
              <span className={`ph ${phase === "swiping" ? "hit lit" : "lit"}`}>
                He&apos;s still bored.
              </span>
            </span>
          </h1>

          <p className="lead">
            Real overdue bills arrive on his phone in 280 characters. One lazy flick settles them directly in USDC on Arc Blockchain — zero custody, instant relief.
          </p>

          <div className="ctas">
            <button
              type="button"
              className="btn pri"
              onClick={() => onNavigate("swipe")}
            >
              <Smartphone size={16} strokeWidth={2.3} />
              <span>Open his phone</span>
            </button>

            <button
              type="button"
              className="btn"
              onClick={() => onNavigate("donations")}
            >
              <Receipt size={15} strokeWidth={2.2} />
              <span>Donations ledger</span>
            </button>
          </div>

          <div className="ledger-strip" aria-label="Live on-chain totals">
            <div>
              <div className="ledger-val">{totalPaid}</div>
              <div className="ledger-lbl">Settled</div>
            </div>
            <div>
              <div className="ledger-val">{billsCleared}</div>
              <div className="ledger-lbl">Cleared</div>
            </div>
            <div>
              <div className="ledger-val">{billsOpen}</div>
              <div className="ledger-lbl">Open now</div>
            </div>
          </div>

          <button
            type="button"
            className="switch-link"
            onClick={() => onSwitchRole("requester")}
          >
            <span>Need a bill paid? Switch to Requester</span>
            <ArrowRight size={13} strokeWidth={2.2} />
          </button>
        </div>

        {/* ═══ RIGHT COLUMN: BEACON (top-left) ──arc──▶ DONOR SWIPING PHONE (bottom-right) ═══ */}
        <div className="right-col">
          {/* BEACON */}
          <div className="beacon-wrap" ref={beaconRef}>
            <div className={`beacon-chassis ${phase === "cleared" ? "bump" : ""}`}>
              <div className="beacon-emitter">
                <span className="emitter-jewel" />
              </div>

              <div className="beacon-screen">
                <div className="beacon-top">
                  <span className="beacon-brand">Arc Blockchain</span>
                  <span className="beacon-live">
                    <span className="beacon-dot" />
                    {phase === "incoming"
                      ? "Incoming pitch"
                      : phase === "swiping"
                      ? "Swiping right…"
                      : "Settled ✓"}
                  </span>
                </div>

                <div className="beacon-main">
                  <div style={{ minWidth: 0 }}>
                    <span className={`beacon-tag ${phase === "cleared" ? "cleared" : ""}`}>
                      {activeBill.tag}
                    </span>
                    <div className="beacon-title">{activeBill.title}</div>
                    <div className="beacon-amt">{activeBill.amount} USDC</div>
                  </div>

                  <button
                    type="button"
                    className={`beacon-flick-btn ${phase === "cleared" ? "cleared" : ""}`}
                    onClick={() => manualTriggerRef.current?.()}
                    title="Trigger lazy pay demo"
                  >
                    {phase === "cleared" ? "CLEARED ✓" : "FLICK PAY ➔"}
                  </button>
                </div>
              </div>
            </div>

            <div className="beacon-pitch">
              <Sparkles size={13} color="#ea6a32" style={{ flexShrink: 0 }} />
              <span>
                {phase === "cleared" ? activeBill.reaction : activeBill.pitch}
              </span>
            </div>
          </div>

          {/* DONOR SWIPING PHONE (Notion B&W Richman Illustration) */}
          <div className="donor-plate-wrap">
            <figure className="donor-plate">
              <div
                className="donor-img-box"
                onClick={() => manualTriggerRef.current?.()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") manualTriggerRef.current?.();
                }}
                aria-label="Click to trigger lazy richman swipe demo"
              >
                <img
                  src="/richman-donor.jpg"
                  alt="Notion-style black and white lazy rich man lounging in armchair swiping his phone"
                />

                {/* Anchor over his smartphone hand for the curved trajectory */}
                <div className="phone-hotspot" ref={phoneSpotRef}>
                  <span key={pulseKey} className="phone-pulse active" />
                </div>

                <div className="mood-pill">
                  <span>
                    {phase === "incoming"
                      ? "🥱 *yawn* Another bill?"
                      : phase === "swiping"
                      ? "🤌 *lazy swipe* Sending USDC..."
                      : "😌 Paid. Who's next?"}
                  </span>
                </div>

                <div className="boredom-badge">
                  <span>BOREDOM {boredom}%</span>
                  {demoPaidCount > 0 && <span>· {demoPaidCount} FLICKED</span>}
                </div>
              </div>

              <figcaption className="donor-caption">
                <span className="donor-caption-quote">
                  &ldquo;I suppose we could clear a few bills.&rdquo;
                </span>
                <span className="donor-caption-chain">Click to flick coin · Arc</span>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DonorLoungeHero;
