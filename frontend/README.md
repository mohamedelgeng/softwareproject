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
| `/forbidden`, `/credits` | Static | Same for everyone; prerendered at build time. |
| `/` home | ISR (1 hour) + on-demand revalidation | Same for everyone; reference data and the top stories refresh hourly, and immediately when a story is published, unpublished or deleted. |
| `/login`, `/register` | Dynamic SSR | Read `?next=` and notice parameters per request. |
| `/account`, `/account/password` | Dynamic SSR | Read the session cookie and render for the signed-in user. |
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
| `/blog` (stories list and search) | Dynamic SSR | Results depend on the keyword, tag and page, ordered by likes + comments. |
| `/blog/[id]` | ISR (5 minutes) + on-demand revalidation | A published post is the same for every reader, so it is cached; a like, a comment, the author's edit or unpublishing revalidates it immediately (server action). Like, comments, Edit and Report are client components that work out who is reading in the browser. |
| `/blog/authors/[id]` | Dynamic SSR | Public, but paginated by query; shows the author's published posts and public itineraries as they are now. |
| `/blog/mine`, `/blog/new`, `/blog/mine/[id]` | Dynamic SSR + client editor | The signed-in user's own posts, drafts included; writing, tags, photos, preview, publish and delete are interactive. |
| `/moderator` (airline or hotel overview) | Dynamic SSR | Counts, next departures or latest reservations and policies for the moderator's own provider, read per request. |
| `/moderator/flights`, `/moderator/flights/[id]` | Dynamic SSR + client forms | Seats, holds and bookings change constantly; editing times and cabins and cancelling the flight are interactive forms with confirmation. |
| `/moderator/flights/new`, `/moderator/airline`, `/moderator/hotel` | Dynamic SSR + client forms | Load the provider's current data, then edit it in the browser with live validation (policy tiers show what travellers will see). |
| `/moderator/rooms`, `/moderator/rooms/new`, `/moderator/rooms/[id]` | Dynamic SSR + client forms | Rooms, prices and the 21-day status strip are read per request; availability periods, blocking, deactivation and deletion are interactive. |
| `/moderator/availability`, `/moderator/reservations` | Dynamic SSR | Depend on the chosen date range, status tab and page, and on live holds and bookings. |
| `/admin` (overview), `/admin/bookings`, `/admin/audit` | Dynamic SSR | Admin-only figures, lists and filters read per request from the backend; bookings and the audit log are read-only. |
| `/admin/accounts`, `/admin/providers`, `/admin/reports` | Dynamic SSR + client actions | Lists depend on the search, filters and page; suspending, reactivating, resetting a password, deactivating a provider and resolving a report are confirmed in dialogs, then the page re-renders. Resolving a report also revalidates the cached post or itinerary page. |
| `/admin/accounts/new`, `/admin/providers/new` | Dynamic SSR + client forms | The server loads providers without a moderator and the city list; the forms validate in the browser. |
| `/notifications` | Dynamic SSR + client list | The signed-in account's own notifications; opening one or "Mark all as read" updates in place. |
| Notification bell (header) | Client component | Checks the unread count on navigation, every minute while the tab is visible and on focus, so the shared layout stays static. |
| Header (signed-in state) | Client component | Loaded in the browser so the shared layout stays static and public pages can be prerendered. |
| Page loading bar (root layout) | Client component | Most pages are rendered per request, so a thin bar at the top shows that the next page is loading (GEN-16). It starts on internal link clicks, search and filter forms, and finishes when the URL changes. A global bar is used instead of `loading.tsx` files, because a loading file streams the page and a later `notFound()` or `redirect()` would then lose its real status code. |
| `not-found`, `error`, `/forbidden` | Static / client error boundary | Same layout as other page headers; the error page offers "Try again" (re-renders the segment) and a link home (GEN-16). |

**Consistency and feedback (GEN-02 to GEN-05, GEN-14 to GEN-17).** Validation messages appear under the field they belong to, with server errors listed above the buttons. Every destructive action asks for confirmation in a dialog. Long lists are paginated (ten or twenty per page). Empty lists explain what will appear and offer the next step. On phones, wide tables (admin accounts and bookings, moderator flights, flight bookings and reservations) turn each row into a labelled card through the `stack-table` class in `globals.css`, so nothing needs horizontal scrolling.

Later pages follow the table in the project description: dynamic SSR for dashboards, client components for interactive tools. Author pages are dynamic SSR rather than ISR because their post list is paginated by query parameter.
