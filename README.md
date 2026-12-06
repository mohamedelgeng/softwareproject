# Travel Planning and Booking Platform

Software Project I - Winter 2026.

Milestone 1 delivered the NestJS REST API and MongoDB data layer. Milestone 2 adds the Next.js frontend in `frontend/`, integrated with the backend.

## Start here

- Read [`docs/development/working-agreement.md`](docs/development/working-agreement.md) before making changes.
- Follow the order of work in [`docs/development/work-plan.md`](docs/development/work-plan.md).
- Use [`docs/requirements/milestone-1-checklist.md`](docs/requirements/milestone-1-checklist.md) as the acceptance checklist.
- Follow [`docs/development/api-conventions.md`](docs/development/api-conventions.md) for backend module and API contracts.

## Repository layout

- `backend/` - NestJS API and MongoDB integration.
- `backend/src/modules/` - independent feature modules, grouped into feature areas in the work plan.
- `frontend/` - Next.js application (Milestone 2); see [`frontend/README.md`](frontend/README.md).
- `docs/requirements/` - requirement tracking.
- `docs/development/` - work plan, working agreement and API conventions.
- `AI_PROMPTS.txt` - log of materially used AI assistance; keep entries accurate.
- `.env.example` - environment variable names and placeholders only.

The official requirements workbook is the acceptance source; its linked tab is recorded in the checklist.

## Backend setup

From `backend/`:

1. Install dependencies: `npm install`.
2. Create a root `.env` from `.env.example` if one does not exist, then set `MONGODB_URI` to the project's MongoDB Atlas connection string. Generate distinct values of at least 32 characters for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` in your local file.
3. For initial setup, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` in the local root `.env`, then run `npm run seed:admin` once from `backend/`. The command creates the initial admin if one does not exist; it does not reset an existing account's password.
4. Seed the reference data: `npm run seed:reference-data` from `backend/`. It loads the official course datasets from `backend/reference-data/` (`countries.csv`, `cities.csv`, `airports.csv`, `attractions.csv`) and makes the database match them exactly. Supported currencies are the currencies of those countries plus the platform currency (USD). City IDs are the official lowercase `city_id` values, e.g. `cairo` or `new_york`. The command is safe to rerun; run it again whenever the CSV files change. To update the data, replace the CSV files (keep the same column headers) rather than editing code.
5. Optional, for trying the app and for evaluation: set `DEMO_PASSWORD` in the root `.env`, then run `npm run seed:demo-data` from `backend/`. It creates two fictional airlines with daily flights for the next 14 days between the official airports, one fictional hotel per official city with rooms bookable for 90 days, and demo accounts that all use `DEMO_PASSWORD`: `traveller.demo@example.com` (traveller), `airline.sandline.demo@example.com` and `airline.azurecoast.demo@example.com` (airline moderators) and `hotel.nilecourtyard.demo@example.com` (hotel moderator). It is safe to rerun; rerunning later adds flights for the new dates.
6. Start the development server: `npm run start:dev`.
7. Open Swagger UI at `http://localhost:3000/api/docs` and database readiness at `http://localhost:3000/api/health`.

Never commit `.env` or share database credentials in source files, screenshots, or public channels.

### Payments and exchange rates

- **Stripe (test mode):** set `STRIPE_SECRET_KEY` (an `sk_test_` key). Locally, Stripe cannot reach `localhost`, so run the Stripe CLI: `stripe login`, then `stripe listen --events payment_intent.succeeded,payment_intent.payment_failed,refund.updated,refund.failed --forward-to localhost:3000/api/payments/webhook`, and put the `whsec_` secret it prints in `STRIPE_WEBHOOK_SECRET`. Keep `stripe listen` running while testing payments.
- **FXRatesAPI:** set `FXRATES_API_KEY` and `FXRATES_API_BASE_URL=https://api.fxratesapi.com/latest?base={base}&api_key={key}` (the backend fills in `{base}` and `{key}`).

## Frontend setup

From `frontend/` (with the backend running on port 3000):

1. Install dependencies: `npm install`.
2. Start the development server: `npm run dev`, then open `http://localhost:3001`.

The frontend forwards `/api/*` to the backend, so no extra configuration is needed locally. On Windows PowerShell, if `npm` is blocked by the execution policy, use `npm.cmd`. See [`frontend/README.md`](frontend/README.md) for the architecture and rendering choices.

## Git workflow

- `main` holds stable milestone versions; `develop` is the integration branch.
- Create a short-lived feature branch from the latest `develop`; do not develop features directly on `main` or `develop`.
- Include requirement IDs in branch names and change descriptions where relevant.
