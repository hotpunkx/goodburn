# Premade Presets, Default Covers & Custom Card Preview Text Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a pre-listed catalog of Charities and Gen-Z/everyday Subscriptions & Tools to the request flow, back them with premade local cover images as automatic defaults when no invoice/image is uploaded, and let requesters write custom card-preview text (`coverText`) whenever no media is uploaded.

**Architecture:** Define a single static catalog (`src/data/requestPresets.ts`) mapping Charities and Subscriptions/Tools to a default `title`, `category`, suggested `amount`, and premade local SVG/PNG cover path under `public/goodburn/presets/`. Extend `Bill` metadata (`coverText?: string`) in `src/types.ts` and `src/metadata-response.ts`, wire the preset selector + conditional `coverText` input into `src/components/UploadTab.tsx`, and render `coverText` + preset/default covers cleanly in `src/components/SwipeCard.tsx`.

**Tech Stack:** React 18, TypeScript, Vite, existing `UploadTab` metadata pipeline (`metadataURI` JSON / IPFS / backend store), static SVG/PNG assets in `public/goodburn/presets/`.

## Global Constraints

- Follow GoodBurn's Warm Generosity / Dark Charcoal tokens (`--card`, `--card2`, `--ink`, `--mute`, `--primary`, `--line`).
- Keep `UploadTab.tsx` compact: use a grouped `<select>` dropdown (`Charities` / `Subscriptions & Tools` / `Custom`) rather than a giant wall of buttons.
- Do not break existing bills that only have `{ title, pitch, category, imageUrl }` in `metadataURI`.
- Never require an image upload to submit a bill; if no custom file/URL is provided, fall back to either the selected preset's premade image or a category default cover + requester's `coverText`.

## Review Focus

- **Preset switching:** Selecting a preset must populate `title`, `category`, and default `imageUrl` without overwriting a custom uploaded image if the user already uploaded one.
- **No-media fallback:** When `imageUrl` is empty (or cleared), the "Card Preview Text" input must appear in `UploadTab.tsx`, persist in `metadataURI`, and render legibly in `SwipeCard.tsx` in both Light and Dark themes.
- **Backwards compatibility:** Existing on-chain/backend bills without `coverText` must continue rendering `CategoryIcon` or `bill.imageUrl` unchanged.
- **XSS / URL safety:** `coverText` is rendered as plain React text (never `dangerouslySetInnerHTML`); preset `imageUrl` paths are relative `/goodburn/presets/...` static assets.

---

### Task 1: Create Premade Preset Catalog & Static Cover Assets

**Files:**
- Create: `src/data/requestPresets.ts`
- Create: `public/goodburn/presets/` (clean SVG cover cards for Charities & Subscriptions/Tools + category fallbacks)

- [ ] **Step 1:** Create `src/data/requestPresets.ts` with typed `RequestPreset`:
  ```ts
  export interface RequestPreset {
    id: string
    group: 'charity' | 'subscription'
    label: string
    title: string
    category: Category
    suggestedAmount?: string
    defaultImage: string // e.g. '/goodburn/presets/charity-relief.svg'
    defaultCoverText: string
  }
  ```
- [ ] **Step 2:** Populate:
  - **Charity Organizations:** GiveDirectly, Red Cross Relief, Save the Children, Local Food Bank, Community Medical Aid, Clean Water Fund.
  - **Gen-Z / Everyday Subscriptions & Tools:** ChatGPT Plus (`$20`), Claude Pro (`$20`), Spotify (`$12`), Netflix (`$16`), YouTube Premium (`$14`), Notion Plus (`$10`), Figma Pro (`$15`), GitHub Copilot (`$10`), Adobe Creative Cloud (`$55`), iCloud+ (`$3`).
- [ ] **Step 3:** Generate clean, lightweight premade cover SVGs in `public/goodburn/presets/` (crisp editorial vector badges/illustrations matching GoodBurn's warm palette) and export a helper `getDefaultCoverForCategory(category)` for custom bills without a preset.

### Task 2: Extend Bill & Metadata Types with `coverText`

**Files:**
- Modify: `src/types.ts`
- Modify: `src/metadata-response.ts` (and `src/hooks/useBills.ts` if metadata fields are mapped explicitly)

- [ ] **Step 1:** Add `coverText?: string` to `Bill` in `src/types.ts`.
- [ ] **Step 2:** Ensure `readBillMetadata` / bill hydration preserves `coverText` (trimmed, max 120 chars) from `metadataURI` JSON and backend request records.
- [ ] **Step 3:** Run `npx tsc --noEmit` to confirm type compatibility across all callers.

### Task 3: Wire Preset Picker, Default Image & `coverText` Input in `UploadTab.tsx`

**Files:**
- Modify: `src/components/UploadTab.tsx`

- [ ] **Step 1:** Add a compact **"Quick Preset (Optional)"** grouped `<select>` (`<optgroup label="Charity Organizations">` and `<optgroup label="Subscriptions & Tools">`) at the top of the form.
- [ ] **Step 2:** When a preset is chosen, auto-fill `title`, `category`, `amount` (if empty or unchanged), `defaultImage` (if no custom upload), and `coverText` placeholder.
- [ ] **Step 3:** In the Media / Invoice section:
  - Show the active cover preview (custom upload OR selected preset's premade image).
  - When **no custom media is uploaded** (`!hasCustomMedia`), show a **"Card Preview Text"** input (`maxLength={120}`) where the requester writes what appears on the swipe card banner, with a live mini preview.
  - On submit, if no custom file/URL was uploaded, use the preset's `defaultImage` (or keep `imageUrl` empty if the user prefers text-only `coverText` banner — controlled by a simple toggle or automatic fallback).
- [ ] **Step 4:** Include `coverText` in the uploaded `metadataURI` JSON and backend request payload.

### Task 4: Render `coverText` & Premade Covers in `SwipeCard.tsx`

**Files:**
- Modify: `src/components/SwipeCard.tsx`

- [ ] **Step 1:** In `SwipeCard.tsx` lines 138–145:
  - When `bill.imageUrl` is set, render the cover image cleanly (for premade `/goodburn/presets/...` vector covers, skip `filter: blur(7px)` so preset artwork stays crisp instead of blurry!).
  - When `bill.imageUrl` is empty and `bill.coverText` is set, render a styled typographic cover banner showing `bill.coverText` in `--serif` / `--ink` over `--card2` instead of the faint watermark icon.
- [ ] **Step 2:** Verify in both Light and Dark themes.

### Task 5: Verification

- [ ] **Step 1:** Run `npx tsc --noEmit` and `npm run build` — verify zero errors.
- [ ] **Step 2:** Test in browser:
  - Pick a Charity preset -> verify premade image + fields auto-fill.
  - Pick a Gen-Z Subscription preset -> verify auto-fill.
  - Clear media and enter custom `coverText` -> verify `SwipeCard` preview renders the exact text cleanly.
