# Frontend (Next.js)

Next.js 16 (App Router, TypeScript, Tailwind CSS) frontend for the travel platform. It talks only to the NestJS backend in `../backend`.

## Run it

1. Start the backend first (`npm run start:dev` in `backend/`, port 3000).
2. In `frontend/`: `npm install`, then `npm run dev`. The app runs at http://localhost:3001.
3. Optional: copy `.env.example` to `.env.local` and set `BACKEND_URL` if the backend is not at `http://localhost:3000`.

On Windows PowerShell, if `npm` is blocked by the script execution policy, use `npm.cmd run dev`.

Other scripts: `npm run build` (production build), `npm start` (serve the build on port 3001), `npm run lint`, `npm run typecheck`.

## How it is put together

- **Same-origin API.** `next.config.ts` forwards `/api/*` and `/uploads/*` to the backend, so the browser sees one site. The backend's httpOnly session cookies are first-party and never readable by scripts (ACC-19).
- **Sessions.** `src/proxy.ts` runs before page requests: it renews an expired access token from the refresh token, and sends signed-out visitors on protected pages to `/login?next=…` so they return afterwards (ACC-10).
- **Authorization.** Protected pages call `requireUser()` (`src/lib/server/session.ts`), which checks the session and role on the server. The backend still enforces every rule (GEN-13).
- **Browser calls.** `src/lib/api.ts` calls the backend through `/api`, retries once after renewing an expired session, and maps validation messages to form fields (GEN-02).
- **UI.** Shared components in `src/components/ui` and the colour tokens in `src/app/globals.css` keep pages consistent (GEN-17). Every token has a light and a dark value, chosen to meet WCAG AA contrast; the dark theme follows the operating system or browser setting.

## Rendering choices (project description §9)

`cacheComponents` is turned off, so the classic model applies:

| Page | Strategy | Why |
|---|---|---|
| `/` home, `/forbidden` | Static | Same for everyone; prerendered at build time. |
| `/login`, `/register` | Dynamic SSR | Read `?next=` and notice parameters per request. |
| `/account`, `/account/password`, `/admin`, `/moderator` | Dynamic SSR | Read the session cookie and render for the signed-in user. |
| `/flights` (search and results) | Dynamic SSR | Results depend on the query and live seat availability. |
| `/flights/[id]` | Dynamic SSR | Seats remaining change with every booking. |
| `/flights/book` | Dynamic SSR + client form | Signed-in user and current prices; the passenger form and summary are interactive. |
| `/bookings`, `/bookings/[id]` | Dynamic SSR | The signed-in user's own bookings. |
| `/bookings/[id]/pay` | Dynamic SSR + client component | Stripe Elements runs in the browser, so card details go straight to Stripe. |
| `/hotels` (search and results) | Dynamic SSR | Results depend on the destination, dates and live room availability. |
| `/hotels/[id]` | Dynamic SSR + client room picker | Room prices and availability depend on the chosen dates; reviews change as guests post them. |
| `/hotels/[id]/book` | Dynamic SSR + client form | Signed-in user and current room prices; guest allocation and policy acceptance are interactive. |
| `/itineraries`, `/itineraries/new` | Dynamic SSR | The signed-in user's own itineraries. |
| `/itineraries/[id]` | Dynamic SSR + client editor | Private to the owner; every change re-renders from the backend so day numbers, dates, groups and converted totals match what was saved. |
| `/explore` (public itinerary search) | Dynamic SSR | Results depend on the keyword and filters. |
| `/explore/[id]` | ISR (5 minutes) + on-demand revalidation | Public and read-only, so it is cached; the owner's edits and switching to Private revalidate it immediately (server action). Clone and Report are client components. |
| Header (signed-in state) | Client component | Loaded in the browser so the shared layout stays static and public pages can be prerendered. |

Later pages follow the table in the project description: ISR for published blog posts, author pages and public itineraries; dynamic SSR for searches, booking pages and dashboards; client components for likes, comments and editors.
