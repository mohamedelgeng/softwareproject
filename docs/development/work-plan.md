# Work plan

This project is built by **one developer**, who covers every role the course assigns to a team: implementation of all modules, the team leader's PR reviews, and the milestone releases. The official requirements workbook and [`../requirements/milestone-1-checklist.md`](../requirements/milestone-1-checklist.md) remain the acceptance sources; this plan only decides the order of work.

## Deadlines

| Milestone | Scope | Deadline |
|---|---|---|
| Milestone 1 | NestJS backend, MongoDB, Swagger | 20/11 |
| Milestone 2 | Next.js frontend integrated with the backend | **11/12** |

## Feature areas

Every area belongs to the same developer. The grouping is kept because it matches the backend modules and is a sensible order to build and test the frontend screens.

| Area | Backend modules | Requirements |
|---|---|---|
| Accounts, admin and shared platform | `auth`, `accounts`, `admin`, `notifications`, `reference-data` | `ACC-*`, `GEN-01`, `GEN-07`, `GEN-10`, `GEN-12`, `GEN-13` |
| Flights and payments | `flights`, `bookings`, `payments` | `FLT-*`, `PAY-*`, `GEN-06`, flight parts of `GEN-11`, `ITN-26` |
| Hotels and media uploads | `hotels`, `bookings`, `media` | `HTL-*`, `GEN-08`, hotel parts of `GEN-11`, `ITN-25` |
| Itineraries and blog | `itineraries`, `blog` | `ITN-*`, `BLG-*`, `GEN-09` |
| Frontend-wide behaviour | all screens | `ACC-10`, `GEN-02` to `GEN-05`, `GEN-14` to `GEN-17` |

## Remaining backend work

Fix these before building the screens that depend on them, so frontend work is not done against known bugs.

1. ~~**Hold responses return 500** (`FLT-22`, `HTL-18`).~~ Fixed on branch `fix/FLT-22-hold-response-500`: holds now return 201 with the booking ID.
2. ~~**ID reference fields are untyped** (`type: Types.ObjectId` resolves to `Mixed`).~~ Fixed on branch `fix/GEN-13-objectid-schema-types`: all 24 ID fields are typed, which repaired comments, author pages, reviews, room status references, date blocking, deactivation checks, schedule-change notifications and flight cancellation.
3. ~~**FXRatesAPI** (`ITN-18`, description §6.5).~~ Done on branch `feature/ITN-01-itineraries`: FXRatesAPI is the default provider (key in `.env`), and the rate date is stored and shown as a date.
4. ~~**Small rule fixes** (`FLT-08`, `GEN-06`).~~ Fixed on branch `fix/FLT-08-GEN-06-rule-fixes`: extra-bag price must be greater than 0, and search results, flight details and the e-ticket show local airport times.
5. ~~**Verification:** walk each requirement through Swagger and tick it in the checklist only once its acceptance behaviour is confirmed.~~ Done for the Milestone 2 release: all 104 rows were exercised end to end and ticked, each with the checks that confirmed it.

## Milestone 2 order

A suggested sequence for the twelve days before the deadline. Each step ends with a PR into `develop`.

| Step | Work | Requirements |
|---|---|---|
| 1 | Next.js app scaffold, layout and navigation, API client with cookies, login/register/logout, `/auth/me`, route protection and return-to-action | `ACC-01` to `ACC-10`, `ACC-19`, `GEN-14` |
| 2 | Flight search, details, passenger entry, summary, policy acceptance, Stripe Elements checkout, confirmation, e-ticket, my bookings, cancellation | `FLT-11` to `FLT-26`, `PAY-*` |
| 3 | Hotel search, details and rooms, multi-room booking, reservations, cancellation, reviews | `HTL-02`, `HTL-11` to `HTL-24` |
| 4 | Itinerary list and editor (days, activities, budgets, transport), budget summary in the preferred currency, visibility, public search, clone, hotel/flight search from an itinerary | `ITN-*` |
| 5 | Blog: listing and search, post page, editor and drafts, tags, comments, likes, author pages, reporting | `BLG-*`, `GEN-09` |
| 6 | Airline and hotel moderator dashboards | `FLT-01` to `FLT-09`, `FLT-29`, `HTL-01` to `HTL-10`, `HTL-22` |
| 7 | Admin: accounts, moderators, providers, bookings, reports, audit log; notifications bell | `ACC-13` to `ACC-17`, `GEN-01`, `GEN-07`, `GEN-10` |
| 8 | Polish: field errors, confirmations, empty and loading states, responsive layout, consistent styling; record rendering choices (description §9) | `GEN-02` to `GEN-05`, `GEN-14` to `GEN-17` |
| 9 | Final README, `AI_PROMPTS.txt`, checklist; release `develop` → `main` and tag `milestone-2` | Deliverables §13.2 |

Step 1 status: done on branch `feature/ACC-10-frontend-foundation` (app scaffold, layout and navigation, same-origin API client, login/register/logout, account page, forced password change, role home pages, route protection with return-to-page). The backend config fixes from the list above are separate.

Step 2 status: done on branch `feature/FLT-11-flight-search-booking` (flight search with filters and sorting, round trips, flight details, passenger and baggage entry, booking summary with policy acceptance, Stripe Elements payment with the hold countdown, confirmation, e-ticket, My bookings, booking details and cancellation with refund).

Step 3 status: done on branch `feature/HTL-11-hotel-search-booking` (luxury redesign, hotel search with filters and sorting, hotel page with rooms and reviews, multi-room booking with guest allocation and Stripe payment, cancellation and reviews).

Step 4 status: done on branch `feature/ITN-01-itineraries` (itinerary list and editor with days, activities, budgets and transport, budget summary in the preferred currency, visibility, public search, clone, report, and hotel/flight search from an itinerary).

Step 5 status: done on branch `feature/BLG-01-blog` (journal with keyword and tag search ordered by likes + comments, post page with likes, paginated comments and reporting, editor with drafts, tags, photos, preview and delete, My stories, public author pages with posts and itineraries, and a "From the journal" section on the home page).

Step 6 status: done on branch `feature/FLT-01-moderator-dashboards` (airline dashboard with overview, flights list with status tabs, schedule/edit/cancel flight, seats by cabin, bookings by status and passenger CSV, airline profile with baggage and cancellation policies; hotel dashboard with overview, rooms with availability periods and prices, block and unblock dates, deactivate and delete, an availability grid, reservations by status, and hotel profile with policies).

Step 7 status: done on branch `feature/ACC-13-admin-dashboard` (admin overview, accounts with search, role and status filters, suspend/reactivate and password reset, moderator creation linked to one provider, providers list with deactivate/reactivate and forms to add hotels and airlines, read-only bookings with type, status and date filters, the reports queue with dismiss/hide/delete plus direct Hide/Delete on content for admins, the audit log, and the notification bell with a notifications page for every signed-in role).

Step 8 status: done on branch `feature/GEN-14-polish` (a page loading bar for server-rendered navigation, field-level validation messages in the remaining forms, pagination for the moderator rooms list, labelled card layout for wide tables on phones, 404, error and no-access pages in the shared header style, and a mobile visual audit of every role's pages; rendering choices recorded in the frontend README).

Step 9 status: done on branch `docs/milestone-2-release` (final README with a role overview and demo accounts, every requirement verified end to end and ticked in the checklist with its evidence, and the `AI_PROMPTS.txt` entry). The release itself is the `develop` → `main` PR, tagged `milestone-2`.

## Working alone: what changes

- **Branches and PRs stay the same.** Every change still goes through a `feature/`, `fix/`, `refactor/` or `docs/` branch and a PR into `develop`, as described in [`working-agreement.md`](working-agreement.md). This keeps the history readable for grading.
- **Review means self-review.** Before merging, re-read the PR's "Files changed" tab against its requirement IDs and the PR template checklist.
- **Releases use the admin bypass.** `main` requires one approval and GitHub does not allow approving your own PR, so the milestone `develop` → `main` PR is merged with the administrator bypass.
- **Contribution history** is shown by steady, focused commits with clear messages throughout the milestone, rather than large end-of-milestone uploads.
- **Database.** One MongoDB Atlas project; the connection string lives only in the local, git-ignored `.env`.
