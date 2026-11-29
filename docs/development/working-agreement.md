# Team working agreement

## Before coding

1. Replace Teammate 1-4 in `team-work-plan.md` with actual names and confirm ownership.
2. Check the shared requirements checklist and dependencies before taking a task.
3. Agree on API payloads for cross-module work before both sides implement against assumptions.
4. Confirm access to the shared Atlas project privately. Add each developer's current IP address to Atlas; do not broaden access to every IP.

## Branches and changes

The repository has two long-lived branches:

- `main` holds stable milestone releases only. Nobody commits or pushes to it directly.
- `develop` is the integration branch for completed work. Every feature reaches it through a pull request.

All other branches are short-lived and created from the latest `develop`:

| Prefix | Use | Example |
|---|---|---|
| `feature/<requirement-id>-<description>` | New functionality | `feature/FLT-11-flight-search` |
| `fix/<requirement-id>-<description>` | Bug fixes | `fix/FLT-22-seat-hold-race-condition` |
| `refactor/<description>` | Restructuring with no behavior change | `refactor/payments-refund-logic` |
| `docs/<description>` | Documentation only | `docs/git-workflow` |

Each branch holds one coherent unit of work. Delete it after its pull request is merged.

### Daily flow

```bash
git checkout develop
git pull origin develop
git checkout -b feature/FLT-11-flight-search

# implement, then commit in small focused steps
git add <files>
git commit -m "feat(flights): implement search"

git push -u origin feature/FLT-11-flight-search
# open a pull request: feature/FLT-11-flight-search -> develop
```

While a branch is open, sync it with `develop` regularly (`git pull origin develop`) so conflicts stay small. When resolving a conflict, keep both sides' work unless you have agreed otherwise with the other author. The team leader checks that a resolution removed nobody's work.

### Pull requests

Every pull request:

- targets `develop` (only the milestone release PR targets `main`);
- has a meaningful title and a description that references its requirement IDs;
- contains only related changes;
- includes no secrets or environment files;
- is reviewed and approved by the team leader, with important comments resolved before merging.

### Milestone release

At each milestone deadline, the team leader opens a pull request `develop -> main`, merges it after the checklist items are verified, and tags the result (`milestone-1`, `milestone-2`).

### Commit messages

Use Conventional Commits with the module as the scope, and put requirement IDs in the body or the PR:

```
feat(auth): implement registration
feat(flights): add round-trip search
fix(hotels): prevent double booking
refactor(payments): simplify refund logic
docs(api): document booking endpoints
```

Do not use vague messages such as `update`, `changes`, `final`, `fix`, or `lst`.

### Never commit

Generated dependencies, build output, local uploads, `.env`, or secrets.

## Local setup

1. Install the Node.js version required by `backend/package.json`.
2. Copy the root `.env.example` to a local root `.env` if one does not exist.
3. Add the team's Atlas URI and generate separate JWT secrets for access and refresh tokens in `.env`. For each secret, run `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` locally and paste the result into your local file. Never share those JWT secrets or commit the file.
4. From `backend/`, run `npm install` once, then `npm run start:dev` while working.
5. Use `/api/docs` for the Swagger contract and `/api/health` to confirm the API and database connection.

Each developer maintains their own `.env`; only the variable names belong in version control.
