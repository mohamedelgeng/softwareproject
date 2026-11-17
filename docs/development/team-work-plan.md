# Four-person work plan

This is a proposed ownership plan for the Milestone 1 API and Milestone 2 frontend. The official requirements workbook and `../requirements/milestone-1-checklist.md` remain the acceptance sources. Replace Teammate 1-4 with the assigned names before the team begins.

## Teammate 1 - Accounts, admin, and shared platform

**Backend modules:** `auth`, `accounts`, `admin`, `notifications`, `reference-data`.

**Requirements:** `ACC-*`, `ACC-19`, `GEN-01`, `GEN-07`, `GEN-10`, `GEN-12`, `GEN-13`.

- Implement registration, authentication/session lifecycle, profiles, account deactivation, roles, and backend authorization.
- Implement admin account and provider controls, seeded admin setup, report moderation actions, and admin audit events.
- Own shared notification persistence and APIs; other modules call these APIs/services for relevant events.
- Own the common country, city, currency, and reference-data seed mechanism. Teammate 2 supplies airport records and their time zones.
- Milestone 2: build the matching account, admin, report-moderation, and notification views.

## Teammate 2 - Flights and payments

**Backend modules:** `flights`, `payments`.

**Requirements:** `FLT-*`, `PAY-*`, `GEN-06`, flight parts of `GEN-11`, `ITN-26`.

- Implement airline and flight management, airport lookup, cabin and baggage rules, flight schedules, search/filter/sort, and local-time display backed by UTC storage.
- Implement passenger validation, booking summaries, atomic seat holds, expiration, flight booking history, cancellation/refunds, airline booking views, CSV export, and e-ticket generation.
- Own the shared Stripe test-mode payment flow: PaymentIntents, webhook verification, payment state, policy acceptance records, and refunds. Teammate 3 integrates hotel reservations with this contract.
- Milestone 2: build airline, flight search/details, checkout, confirmation, booking-management, and itinerary-to-flight screens.

## Teammate 3 - Hotels and media uploads

**Backend modules:** `hotels`, `media`.

**Requirements:** `HTL-*`, `GEN-08`, hotel parts of `GEN-11`, `ITN-25`.

- Implement hotel profiles, rooms, availability ranges, blocking, check-in/out information, hotel policies, search, filtering, sorting, and reviews/ratings.
- Implement room selection, guest assignment, total-price calculation, atomic multi-room holds, expiry, reservation history, cancellation/refund integration, and moderator reservation views.
- Own the shared image-upload service with the required JPG/PNG, size, and per-content limits. Teammates 1, 2, and 4 integrate it for provider logos, hotel images, activity images, and post images as applicable.
- Milestone 2: build hotel pages, search, room management, booking, reviews, and itinerary-to-hotel screens.

## Teammate 4 - Itineraries, blog, and shared frontend conventions

**Backend modules:** `itineraries`, `blog`.

**Requirements:** `ITN-*`, `BLG-*`, `GEN-09`, with `GEN-14` through `GEN-17` coordinated across the team.

- Implement itinerary/day/activity editing, day ordering, city grouping, budgets, transport costs, currency conversion/cache, visibility, public search, cloning, and related hotel/flight search handoffs.
- Implement blog drafts/publishing, tags, post search, comments, likes, author pages, and report submission for posts, comments, reviews, and itineraries.
- Define shared frontend navigation/layout and visual conventions for Milestone 2. Every feature owner remains responsible for applying them to their own screens.
- Coordinate report-content identifiers and API contracts with Teammate 1, who owns admin moderation.

## Shared rules and requirements

- Each feature owner applies backend validation, business rules, and authorization. Frontend-only validation is insufficient (`GEN-13`).
- Every owner implements the common list/form behavior in their area: field errors, destructive-action confirmation, empty states, and pagination (`GEN-02` through `GEN-05`).
- Booking status transitions are shared contracts. Teammates 2 and 3 implement the transitions for their own booking types and coordinate the common lifecycle with Teammate 1.
- Teammate 4 owns report submission; Teammate 1 owns admin report resolution. Teammate 3 owns upload infrastructure; all consumers coordinate limits and response shape with them.
- Use one shared Atlas project/database for the team. Each participant keeps a local ignored `.env`; provide credentials privately and never commit them.

## Suggested integration order

1. Agree on shared names, IDs, error responses, pagination, roles, booking states, and reference-data shapes.
2. Teammate 1 establishes authentication, authorization, seed conventions, and shared notification contracts.
3. Teammates 2 and 3 implement flight/hotel supply and search APIs; Teammate 4 implements itinerary/blog APIs against the agreed contracts.
4. Integrate booking holds, Stripe events/refunds, notifications, uploads, reports, and itinerary search handoffs.
5. Walk through the checklist as a group and record completion evidence per requirement.

## Completion handoff for every feature

Before handing work to another teammate, provide the requirement IDs covered, endpoint and payload examples in Swagger, data/schema notes, validation and permission rules, environment variables needed, and known dependencies. Update the checklist only after the team has reviewed the acceptance criteria.
