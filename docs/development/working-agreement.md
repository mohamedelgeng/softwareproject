# Team working agreement

## Before coding

1. Replace Teammate 1-4 in `team-work-plan.md` with actual names and confirm ownership.
2. Check the shared requirements checklist and dependencies before taking a task.
3. Agree on API payloads for cross-module work before both sides implement against assumptions.
4. Confirm access to the shared Atlas project privately. Add each developer's current IP address to Atlas; do not broaden access to every IP.

## Branches and changes

- Keep `main` for stable submissions and `develop` for integration.
- Start a short-lived feature branch from the latest `develop`, using a requirement ID, for example `feat/FLT-11-flight-search`.
- Keep commits focused and include requirement IDs when relevant.
- Integrate by reviewing a change against its checklist items, API contract, and module ownership before merging it into `develop`.
- Do not commit generated dependencies, build output, local uploads, `.env`, or secrets.

## Local setup

1. Install the Node.js version required by `backend/package.json`.
2. Copy the root `.env.example` to a local root `.env` if one does not exist.
3. Add the team's Atlas URI and generate separate JWT secrets for access and refresh tokens in `.env`. For each secret, run `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` locally and paste the result into your local file. Never share those JWT secrets or commit the file.
4. From `backend/`, run `npm install` once, then `npm run start:dev` while working.
5. Use `/api/docs` for the Swagger contract and `/api/health` to confirm the API and database connection.

Each developer maintains their own `.env`; only the variable names belong in version control.
