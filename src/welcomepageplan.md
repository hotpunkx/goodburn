# 🚪 Welcome Page — Innovative Creative Plan

## "The Split Choice"

---

## 📸 Current State

এখন Welcome page-এ আছে:

- Background video (`1127.mp4`) — yacht scene, billionaire vibe
- Static poster fallback (`1128.png`)
- দুইটা SVG ticket (Donor / Requester) — নিচে বসে আছে
- Mobile-তে static portrait image (`Goodburn_Welcome_1080x2340.png`)

**সমস্যা:** Page-টা passive — video দেখো, ticket ক্লিক করো, ব্যস। কোনো interaction নেই, কোনো drama নেই, কোনো story বোঝা যায় না।

---

## 🎯 Core Concept: "Split Screen Choice"

Page-টা vertically দুই ভাগে ভাগ হবে — **বাম দিক Donor, ডান দিক Requester.**

প্রতিটা side নিজের world দেখায়। Mouse যেদিকে যায়, সেদিক expand হয়, অন্যদিক shrink হয়।

```
┌──────────────────────┬───────────────────────┐
│                      │                       │
│   🏖️ DONOR SIDE      │   🏘️ REQUESTER SIDE    │
│                      │                       │
│   Yacht, luxury,     │   Real streets,        │
│   bored energy       │   bills piling up      │
│                      │                       │
│   "I'll pay          │   "My rent is          │
│    someone's rent    │    due Friday"         │
│    before lunch"     │                       │
│                      │                       │
│   [ Enter as Donor ] │  [ Enter as Requester ]│
│                      │                       │
└──────────────────────┴───────────────────────┘
```

### Mouse Hover Behavior:

- **Mouse Left Side:** Left expands 65%, Right shrinks 35% (darkens slightly)
- **Mouse Right Side:** Right expands 65%, Left shrinks 35% (darkens slightly)
- **Mouse Center / No hover:** 50-50 split

**Transition:** `width` changes with `cubic-bezier(0.22, 1, 0.36, 1)` — buttery smooth.

---

## 🎨 Visual Details

### Left Side — DONOR WORLD

| Element               | Detail                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Background**        | Warm golden cream `#f5edd9`, with subtle paper grain                                                       |
| **Illustration**      | Same Victorian billionaire engraving (from existing video poster) — sitting in chair, yacht through window |
| **Headline**          | Fraunces serif, large: _"Feeling generous?"_                                                               |
| **Subline**           | Inter, muted: _"Browse real bills. Swipe right to settle in USDC."_                                        |
| **Floating Elements** | 2-3 small USDC coin icons (`⬡`) gently floating upward (CSS keyframe, slow drift)                          |
| **CTA**               | Existing SVG ticket button (`goodburn-donor-ticket.svg`)                                                   |
| **Vibe**              | Warm, luxurious, bored, powerful                                                                           |

### Right Side — REQUESTER WORLD

| Element               | Detail                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Background**        | Slightly cooler cream `#f0ebe0`, with subtle ink grain                                                                        |
| **Illustration**      | A new Victorian-style engraving (or reuse Open Peeps crowd figures) — a person at a desk with papers piling up, stressed look |
| **Headline**          | Fraunces serif, large: _"Bills piling up?"_                                                                                   |
| **Subline**           | Inter, muted: _"Pitch your bill in 280 characters. A bored patron might just swipe right."_                                   |
| **Floating Elements** | 2-3 small bill/receipt paper icons drifting down (like falling paper)                                                         |
| **CTA**               | Existing SVG ticket button (`goodburn-requester-ticket.svg`)                                                                  |
| **Vibe**              | Warm but urgent, human, hopeful                                                                                               |

### Center Divider

- Thin vertical line in terracotta `#ea6a32`
- **GoodBurn icon** sitting on the divider (like a hinge point)
- Divider moves left/right with the hover, the icon stays centered
- Subtle glow pulse on the divider line

---

## ✨ Interactive Animations

### 1. Hover Expand/Shrink (Primary interaction)

```
Mouse enters LEFT  → left: 65%, right: 35%, right dims to 0.7 opacity
Mouse enters RIGHT → right: 65%, left: 35%, left dims to 0.7 opacity
Mouse leaves       → both return to 50%, full opacity
```

Transition: `0.6s cubic-bezier(0.22, 1, 0.36, 1)` on width + opacity.

### 2. Floating Particles

- **Donor side:** 3 small USDC coins drift upward slowly (CSS `@keyframes float-up`, staggered, infinite)
- **Requester side:** 3 small paper/bill icons drift downward slowly (CSS `@keyframes float-down`)
- Particles are very subtle, `opacity: 0.25`, small (`14-20px`)

### 3. Headline Reveal

- On first load, headlines `clipPath` animate from `inset(0 100% 0 0)` to `inset(0 0 0 0)`
- Staggered: Left headline first (0.3s), then right headline (0.6s)
- Typewriter feel without actual typing

### 4. Ticket Button Entrance

- Buttons slide up from below with `translateY(20px) → 0` and `opacity: 0 → 1`
- Delay: 0.8s after page load
- Neo-brutalist shadow appears last

### 5. Click Transition

- When user clicks a ticket, that side **expands to 100%** (the other side shrinks to 0%)
- Quick `0.4s` animation
- Then existing `onComplete` fires, transitioning to the app

---

## 📱 Mobile Layout

Split goes **horizontal** instead of vertical:

```
┌───────────────────────────┐
│                           │
│   🏖️ DONOR (top half)      │
│   "Feeling generous?"     │
│   [ Donor Ticket ]        │
│                           │
├───────────────────────────┤
│                           │
│   🏘️ REQUESTER (bottom)    │
│   "Bills piling up?"      │
│   [ Requester Ticket ]    │
│                           │
└───────────────────────────┘
```

- No hover expand on mobile (touch doesn't have hover)
- Instead: tap to expand + select, or just tap ticket directly
- Background: existing mobile image (`Goodburn_Welcome_1080x2340.png`) with overlay gradient

---

## 🔧 Implementation

### Files:

```
src/components/WelcomeCover.tsx  ← REWRITE (keep same props interface)
src/components/welcome-split.css ← NEW (all split animations)
```

### Dependencies:

- Nothing new — pure CSS transitions + React state
- No framer-motion needed (CSS is simpler + more performant for this)
- Reuse existing SVG tickets + poster image

### Existing Assets Reused:

- `goodburn-donor-ticket.svg` ✅
- `goodburn-requester-ticket.svg` ✅
- `1128.png` (billionaire poster — crop for donor side) ✅
- `goodburn-wordmark-primary.svg` ✅
- `Goodburn_Welcome_1080x2340.png` (mobile fallback) ✅

### New Asset Needed:

- **Requester side illustration** — একটা Victorian ink engraving style image: stressed person at desk with bills. এটা image-generator দিয়ে বানানো যাবে, অথবা Open Peeps SVGs compose করে।

---

## 📋 Build Order

```
Step 1: Create welcome-split.css (split layout, transitions, particles)
Step 2: Rewrite WelcomeCover.tsx (split layout, mouse tracking, animations)
Step 3: Generate requester-side illustration (if needed)
Step 4: Polish hover transitions + click-to-expand exit
Step 5: Mobile responsive layout (top/bottom split)
Step 6: Typecheck + Build verify
```

---

## 🆚 Before → After

|                      | Before                             | After                              |
| -------------------- | ---------------------------------- | ---------------------------------- |
| **Feel**             | Passive — watch video, pick ticket | Interactive — explore both worlds  |
| **Story**            | "Pick a role"                      | "Two sides of the same coin"       |
| **Drama**            | None                               | Hover reveals each world           |
| **First impression** | Nice video                         | "Whoa, what happens if I go here?" |
| **Click transition** | Instant cut                        | Cinematic expand-to-full           |

---

> **এই concept-এ user ঢুকে মনে করবে দুইটা আলাদা দুনিয়া আছে —**
> **একটায় luxury, boredom, abundance;**
> **অন্যটায় urgency, hope, real bills।**
> **GoodBurn এই দুই জগতের সেতু।**

Proceed করবো?
