# SARTHI Frontend Rules

Rules for every screen we build or change in SARTHI (RITES app, Sleeper-Dashboard, Railpad-IE, Vendor app).
When you touch a file, bring the part you touch up to these rules. Reviewers reject PRs that break them.

---

## 1. Visual design

### 1.1 Look and feel
- Clean, modern, light. White / very light grey surfaces, one accent colour, plenty of spacing.
- **No dark themes, dark headers or dark table bands.** Text is dark, backgrounds are light.
- **No purple, violet or pink gradients.** No "AI style" gradient cards, glow effects, glassmorphism or emoji icons in UI.
- No decoration that carries no information (random blobs, big hero banners on work screens).

### 1.2 Colour tokens (use these, do not invent new hex values)
| Use | Colour |
|---|---|
| Page background | `#f8fafc` |
| Card / surface | `#ffffff` |
| Border | `#e2e8f0` |
| Text primary | `#1e293b` |
| Text secondary | `#64748b` |
| Accent / primary action | `#2563eb` (hover `#1d4ed8`) |
| Focus ring | `0 0 0 3px rgba(59,130,246,0.12)` |
| Success | `#16a34a` on `#f0fdf4` |
| Warning | `#b45309` on `#fffbeb` |
| Danger | `#dc2626` on `#fef2f2` |

Status colours are only for status (badges, alerts). Never for decoration.

### 1.3 Typography and spacing
- Font sizes: 12 (meta), 13 (tables, inputs), 14 (body), 16 (section title), 20 (page title). Weights 400 / 500 / 600 only.
- Spacing on a 4px scale: 4, 8, 12, 16, 24, 32.
- Radius: 8 (inputs, small items), 10–12 (cards, menus). Shadows soft: `0 1px 2px rgba(15,23,42,0.04)`; menus `0 10px 30px rgba(15,23,42,0.10)`.

### 1.4 Controls
- **Dropdowns:** never show the raw browser `<select>` list. Use the shared `SelectMenu` (`Railpad-IE/src/components/common/SelectMenu.jsx`) or the app's existing styled select. Long lists (> 8 items: POs, vendors, ICs, plants) must have **search**.
- All inputs, selects and buttons in one row share the same height (40px) and are vertically aligned. No field wraps half under another.
- Every input has a visible label (placeholder is not a label). Required fields are marked.
- Buttons: one primary per area; secondary is outlined; destructive is red and asks for confirmation.
- Disable a button while its request runs and show a spinner on it. Never allow double submit.
- **Popups are always styled UI — never the browser's `window.alert` / `window.confirm` / `window.prompt`** (they show "localhost says…", can't be styled, block the page and look broken on mobile).
  - Confirmations: the shared `ConfirmDialog` (`src/components/common/ConfirmDialog.jsx`; other apps use their own styled modal or copy this one). Title as a short question, the record it acts on (PO / call / Sr No.), what will change (old → new), a clear action label ("Restore now", "Delete entry" — not "OK"), Cancel. `tone="danger"` for destructive actions, `warning` for reversible but important ones.
  - Information / results: toast (success / warning / error), not a popup.
  - Look: white card, 14px radius, soft shadow, light blurred backdrop, tinted icon chip, colour tokens from §1.2; Esc and backdrop click cancel; focus on the main button; button shows "Please wait…" and is disabled while the request runs; on ≤ 480px the buttons stack full-width. No emoji icons, no thick coloured borders.
  - When touching a screen that still uses `window.alert/confirm`, replace it.

### 1.5 Data must be real
- **No fake KPI cards, dummy numbers, sample rows or "lorem" text** in any build. If the API has no data, show an empty state.
- Only show a KPI/count card when the number comes from the backend and someone acts on it.
- Every number shows its unit (MT, Nos., Sets) and fixed decimals (qty in MT: 3 decimals).
- Dates shown as `DD/MM/YYYY` (with `HH:mm` when time matters), in IST.

### 1.6 States every screen must handle
| State | What to show |
|---|---|
| Loading | Skeleton rows / cards matching the final layout (not a blank page, not a full-screen spinner for a small section) |
| Empty | Short message + what the user can do next |
| Error | Plain message from the backend, a Retry button; never a raw stack trace or "undefined" |
| Success | Toast (auto-hides in ~3 s) |

### 1.7 Responsive and accessible
- Works at 375px (phone), 768px (tablet) and desktop. No horizontal page scroll; wide tables scroll inside their own container with a sticky first column where useful.
- Keyboard works: Tab order, Enter to submit, Escape closes modals and menus. Visible focus ring.
- Contrast at least 4.5:1 for text. Icons that act as buttons have `aria-label`.

### 1.8 Motion
SARTHI is a work tool: motion should make it feel fast and steady, never playful.
- **Durations:** dropdowns, menus, popovers, tooltips 150–250 ms. Exits faster than entrances (e.g. 150 ms in, 100 ms out). Nothing over 300 ms on work screens.
- **Easing:** `ease-out` when something appears, `ease-in-out` when something moves. Use one curve: `cubic-bezier(0.2, 0, 0, 1)`.
- **Popovers / menus / modals** open from `scale(0.95)` + fade, never from `scale(0)`.
- **No bounce or overshoot** on everyday UI (buttons, cards, toasts, menus, modals).
- **Hover:** change colour, border or shadow, not position. Don't move elements on hover (`transform: translateY(...)`): it fights layouts that use `transform` and makes targets jump.
- **Lists:** staggered row entrance only on cards / dashboards (≤ 30 ms per item), never on data tables.
- **Not used:** squash & stretch, anticipation, follow-through, motion arcs.
- **Reduced motion:** honour `prefers-reduced-motion: reduce` (turn animations and transitions off).
- Existing screens are brought in line when they are changed; no bulk rework.

### 1.9 Micro-interactions — use automatically
Every new screen, and every part of a screen we change, uses these by default (no need to ask). They give
feedback on what the user just did; they are not decoration. All follow §1.8 (150–250 ms, one easing curve,
light theme colours from §1.2, no bounce, `prefers-reduced-motion` turns them off). Put each pattern in a
shared component once (`components/common/`) and reuse it; don't re-create it per screen.

**Buttons and actions**
| Pattern | Use it for | Behaviour |
|---|---|---|
| Press Down | Every button | 1–2 px darker / `scale(0.98)` while pressed; back on release |
| Button to Progress | Save, Submit, E-sign, Generate IC, Upload | Label becomes a spinner + "Saving…", button keeps its width, disabled until the request ends; then success tick (≤ 1 s) or back to the label with the error toast |
| Load to Check | Short actions that finish in place (Mark verified, Copy, Link) | Spinner → check icon for ~1 s → label |
| Hold to Confirm | Irreversible single actions without a dialog (Withdraw call, Reset row) | Fill bar over ~1 s while held; release early = nothing happens; keyboard users get the `ConfirmDialog` instead |
| Error Shake | Failed login / invalid submit | One short horizontal shake (≤ 300 ms, 4 px) + the field message; never a bounce |
| Copied | Copy IC no. / call no. / link | Icon swaps to a check + "Copied" for ~1.5 s |
| Ripple / Fill Sweep | Primary buttons only, optional | Subtle, within the button; no colour outside §1.2 |
| Arrow Slide | "Next", "View details", "Open" links | Arrow moves 2–3 px right on hover (the only allowed hover movement; the button itself does not move) |
| Delete | Delete buttons | Red tone + `ConfirmDialog tone="danger"` (§1.4) |

**Navigation, inputs and lists**
| Pattern | Use it for | Behaviour |
|---|---|---|
| Search Expand | Table / list search on mobile and compact headers | Icon button expands into the input (≤ 250 ms); Esc collapses it; search is debounced (§3.2) |
| Tab Pill Glide | Tab bars and segmented filters (Pending / Completed, stages) | Active pill slides to the selected tab instead of jumping |
| Skeleton Handoff | Every loading list, card and table | Skeleton matches the final layout and cross-fades into the data (no jump, no layout shift) |
| Origin-Aware Menu | Dropdowns, row-action menus, date pickers | Opens from the trigger (`transform-origin` at the trigger), `scale(0.95)` + fade |
| Toggle (no squash) | On/off switches | Knob slides; no squash or stretch |
| Stepper | Quantity / count inputs | − / + buttons with the number in between; respects min / max and units |
| Tooltip | Icon-only buttons, truncated cells, codes (IC no., POI) | Appears after ~300 ms hover / on focus, never covers the clicked element |
| Bell Ring / badge count | Notification bell | Badge updates with a fade; no continuous ringing or pulsing |
| Expand / collapse rows | Details under a table row | Height animates ≤ 250 ms; content does not reflow the rest of the page |

**Not used in SARTHI** (playful; break §1.1 / §1.8): Jelly, Magnetic button, 3D Tilt, Velocity Tilt, Gooey Split,
Liquid Fill / Liquid Heart, Confetti, Pixel Fill, Like Burst, Toggle Squash, Echo/Ping rings that keep pulsing,
Text Roll on work buttons, Day/Night toggle (light theme only).

### 1.10 Quality baseline for every new or changed screen
- **No layout shift:** reserve space for images, tables, KPI cards and async text (fixed heights / skeletons); fonts and icons must not push content after load.
- **Optimistic UI** only where an undo is cheap and the backend almost never refuses (toggle a filter, mark a notification read). Never for approvals, IC, payments, quantities or anything audited: those wait for the server.
- **Page transitions:** a short fade (≤ 200 ms) between routes; no sliding whole pages.
- **Images:** thumbnails in WebP (or the backend's compressed copy) with `loading="lazy"` and fixed width / height; originals only when opened.
- **Empty states** explain what is missing and offer the next action (e.g. "No calls yet — Raise call").
- **Errors and timeouts:** every request has a timeout (e.g. 30 s for normal calls, longer only for uploads / reports) and shows a Retry; a hung request must never freeze the screen.

---

## 2. API, security and config

### 2.1 Base URLs
- **No hard-coded URLs** (`http://localhost:8080`, Azure hostnames, IPs) in components or services.
- The base URL comes from env config only (`import.meta.env.VITE_*` / `process.env.REACT_APP_*`) through the app's `apiConfig` (`getBaseUrl()`).

### 2.2 Every API call goes through the shared client with the token
- **No API call without the auth token.** Use the shared axios instance / interceptor that adds `Authorization: Bearer <token>`. No raw `fetch`/`axios` with a hand-built header in a component.
- On 401: clear the session and send the user to login. On 403: show "not allowed", do not retry.
- Never put the token, passwords or keys in URLs, logs, `console.log`, or error messages.
- User id, role, vendor code come from the logged-in session/JWT on the backend — the frontend must not send them as trusted request params.

### 2.3 Where code lives
- API calls only in `services/` files. Components call services; they never build URLs.
- Shared UI in `components/common/`. Reuse before you create.
- No secrets in the frontend repo or `.env` committed to git.

### 2.4 Apps and folders
| App | Path | Notes |
|---|---|---|
| Main (Admin / CM / RB / ERC IE / Call desk / Finance / Rail mill) | `Dkg-Rites-Sarthi-Frontend/src` (CRA) | modules: `call-desk-module/`, `finance-module/`, `sms-module/` (rail mill, has its own `store/` Redux) |
| Rail Pad IE | `Dkg-Rites-Sarthi-Frontend/Railpad-IE/src` (Vite) | |
| Sleeper IE | `Dkg-Rites-Sarthi-Frontend/Sleeper-Dashboard/src` (Vite) | `features/` per feature |
| Vendor (ERC) | `Dkg-Rites-Sarthi-Vendor-Frontend/src` (CRA) | |
| Rail Pad vendor | `Dkg-Rites-Sarthi-Vendor-Frontend/railpad/src` (Vite) | |
| Sleeper vendor | `Dkg-Rites-Sarthi-Vendor-Frontend/sleeper-vendor/src` (Vite) | |

Every app uses the same folders — put code where its job is:

| Folder | Holds | Name pattern | Never |
|---|---|---|---|
| `pages/` | one screen per route: layout + wiring of components, hooks, services | `XyzPage.jsx` / `XyzDashboard.jsx` | API URLs, big inline tables/forms (extract to components) |
| `components/` | reusable UI pieces; `components/common/` for app-wide ones (tables, modals, SearchSelect, KPI cards, toasts) | `XyzTable.jsx`, `XyzModal.jsx` (PascalCase) | API calls, global state writes |
| `features/<feature>/` (Sleeper-Dashboard, or a big new feature) | a feature's own `components/ hooks/ services/` together | same as above | imports from another feature's internals |
| `hooks/` | state + effects + data loading for a screen | `useXyz.js` (returns `{ data, loading, error, reload }`) | JSX |
| `services/` | all HTTP calls through the shared client (`apiConfig` / axios instance with token) | `xyzService.js` — one function per endpoint, returns data or throws a readable error | UI, toasts, React imports |
| `utils/` | pure helpers: formatters, date/IST, number/unit, IC-number parse, constants | `formatDate.js`, `icNumber.js` | side effects, API calls |
| `config/` | `apiConfig`, env reading, route/role maps | | secrets |
| `context/` / `store/` | app-wide state only (auth user, active role, rail-mill duty) | `XyzContext.jsx`, `xyzSlice.js` | per-screen data |
| `routes/` | route table + role guards | | business logic |
| `styles/` / `*.css` next to the component | styles using the colour tokens (§1.2) | `Xyz.css` | new hex colours, dark themes |
| `schemas/` | form validation schemas | `xyzSchema.js` | |

**Flow:** `page` → `components` (display) → `hooks` (state/effects) → `services` (API) → `utils` (pure). Data goes down via props, events go up via callbacks.

- One component per file; file name = component name. Default export the component, named exports for helpers.
- Split a component when it passes ~300 lines or does two jobs (e.g. a table + a modal + data loading → `XyzTable`, `XyzModal`, `useXyz`). When editing a big existing file, add new parts as new files instead of growing it.
- Business rules (cutoff dates, qty checks, role rules) in a hook or `utils/`, never inline in JSX; the backend validates again.
- Shared copied screens (e.g. Rail Pad Rejection Basket) stay identical in every app — change all copies together.
- A new screen = route + page + components + hook + service function (+ util), named consistently (`RejectionBasketPage`, `useRejectionBasket`, `rejectionBasketService.getList`).

### 2.5 Clean code — "ponytail" code (neat, tight, nothing loose)
- **Small and single-purpose:** functions ≤ ~40 lines, components do one job; extract sub-components and hooks.
- **Names say what it is:** `fullyRejected`, `isCutoffOver`, `heatRows`, handlers `handleSave` / `onSave`, booleans `is/has/can`. No `data2`, `temp`, `flag`.
- **DRY:** same logic twice → one helper/hook in `utils/` or `hooks/`; same UI twice → one component.
- **Early returns, flat JSX:** guard clauses; no ternaries nested more than one level in JSX — move to a variable or small component.
- **State:** keep the minimum; derive the rest with `useMemo`; functional `setState(prev => …)` when it depends on the old value; correct effect dependency lists; abort/ignore stale requests on unmount or filter change.
- **No dead code:** no commented-out blocks, unused imports/vars, `console.log`, debug alerts, TODOs without an owner. Git keeps history.
- **Comments explain why** (one short line above a non-obvious rule), not what the code does.
- **Errors:** every service call in `try/catch` (or the hook does it) with a toast showing the backend message; never swallow errors silently.
- **Formatting:** follow the file's existing style (indent, quotes, semicolons) and line endings; no reformatting of untouched lines.
- **Props:** keep them few and explicit; pass ids/values, not whole stores; give lists stable `key`s (ids, not indexes, when rows can change).

---

## 3. Loading data the right way

### 3.1 Lazy loading
- **Route-level code splitting:** every page is `React.lazy(() => import('./pages/X'))` inside `<Suspense fallback={<PageSkeleton/>}>`.
- Heavy libraries (PDF, Excel export, charts, camera) are loaded with dynamic `import()` only when the user clicks the action.
- Modals and tabs load their data when opened, not when the parent page loads.
- Images: `loading="lazy"`, sized thumbnails in lists; full image only on click.

### 3.2 Lists and tables
- **Server-side pagination** for anything that can grow (calls, ICs, POs, history). Default page size 10–25. Never load "all rows" and filter in the browser.
- Search inputs are **debounced (300–400 ms)** and cancel the previous request (`AbortController`).
- Lists over ~200 visible rows use virtualisation.

### 3.3 Request hygiene
- Fire independent requests in parallel (`Promise.all`), not one after another.
- Cancel requests when the component unmounts or the filter changes (`AbortController`), and ignore stale responses.
- No API calls inside loops per row (N+1). Ask the backend for a bulk endpoint.
- Do not poll faster than every 30 s; stop polling when the tab is hidden.

### 3.4 Caching and expiry
| Data | Cache | Expiry (TTL) | Invalidate when |
|---|---|---|---|
| Masters (reasons, rail pad types, RIOs, roles, drawing nos.) | In-memory + `sessionStorage` | 12–24 h | Logout, app version change |
| User profile / mapped plants | In-memory | Session | Logout, role change |
| Dashboard counts | In-memory | 30–60 s | After any action on a call |
| Call lists / call details | In-memory | 30 s, refetch on focus | After create / modify / approve / reject |
| IC / certificate PDFs | Do not cache in browser storage | — | — |

- Use one cache helper (e.g. React Query / SWR, or a small `cachedGet(key, ttl, fn)` in `services/`) — not ad-hoc globals.
- Every cached entry stores `savedAt` and is ignored after its TTL. Cache keys include the user id so users never see each other's data.
- After a write (POST/PUT/DELETE), invalidate the related keys so the screen shows fresh data.
- Never cache tokens or personal data in `localStorage` beyond what login needs; clear everything on logout.
- Wrap all `localStorage` / `sessionStorage` reads/writes in `try/catch` (private mode can throw).

### 3.5 Performance budget
- First page interactive in < 3 s on a 4G phone. Initial JS bundle < 300 KB gzipped per app.
- No `console.log` in committed code. No unused libraries.
- Avoid re-renders: memoise derived lists (`useMemo`) and callbacks passed to big tables.

---

## 4. Forms
- Validate on the client for fast feedback **and** trust the backend's validation; show the backend message next to the field.
- Keep the user's input on error — never clear the form after a failed submit.
- Numbers: block negatives and text where not allowed; quantities rounded the same way the backend does.
- Confirm before leaving a form with unsaved changes.

---

## 5. Review checklist (paste in every PR)
- [ ] Light, modern look; no dark/purple, no gradients, no fake data or KPI cards
- [ ] Dropdowns styled (shared `SelectMenu`), searchable when long; controls aligned at 40px
- [ ] Loading skeleton, empty state, error with retry, success toast
- [ ] Works at 375px, keyboard and focus OK
- [ ] Motion: 150–250 ms, no bounce, no hover movement, reduced-motion respected
- [ ] Micro-interactions from §1.9 used (Press Down, Button to Progress, Skeleton Handoff, Origin-Aware Menu, Tab Pill Glide, Copied, Error Shake…) via shared components; none of the "Not used" list
- [ ] No layout shift, request timeouts with Retry, lazy WebP thumbnails, optimistic UI only where safe (§1.10)
- [ ] No hard-coded base URL; all calls via `services/` and the token interceptor
- [ ] Pagination / debounce / abort on lists; no per-row API calls
- [ ] Caching with TTL and invalidation after writes; nothing sensitive stored
- [ ] Pages and heavy libs lazy-loaded; no `console.log`
