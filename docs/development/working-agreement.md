# Working agreement

This project has a single developer, who also acts as the team leader described in the project description (PR reviews, merges, milestone releases). See [`work-plan.md`](work-plan.md) for the order of work.

## Before coding

1. Check the requirements checklist and the requirement's dependencies before starting a task.
2. For work that spans modules, decide the API payload first and document it in Swagger.
3. Add your current IP address to the Atlas access list; do not open access to every IP.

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

While a branch is open, merge the latest `develop` into it regularly (`git pull origin develop`) so conflicts stay small. When resolving a conflict, check that no already-merged work is lost.

### Pull requests

Every pull request:

- targets `develop` (only the milestone release PR targets `main`);
- has a meaningful title and a description that references its requirement IDs;
- contains only related changes;
- includes no secrets or environment files;
- is self-reviewed against its requirement IDs and the PR template checklist before merging.

### Milestone release

At each milestone deadline, open a pull request `develop -> main`, merge it after the checklist items are verified (`main` requires an approval, so use the administrator bypass, since GitHub does not allow approving your own PR), and tag the result (`milestone-1`, `milestone-2`).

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
3. Add the Atlas connection string and generate separate JWT secrets for access and refresh tokens in `.env`. For each secret, run `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` locally and paste the result into your local file. Never share those JWT secrets or commit the file.
4. From `backend/`, run `npm install` once, then `npm run start:dev` while working.
5. Use `/api/docs` for the Swagger contract and `/api/health` to confirm the API and database connection.

The `.env` file stays local; only the variable names belong in version control (`.env.example`).
