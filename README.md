# TriMerge Pro Career

**Author:** Ryan Naidji
**Last updated:** 2026-12-10

Monorepo for TriMerge Pro Career, the careers site of TriMerge Consulting Group. It serves TriMerge only:
the TriMerge HR team posts TriMerge openings, people apply directly on the site, and TriMerge recruiters
(invited accounts) review every application together, instead of working only from Indeed, LinkedIn and email.
Look and layout: see `docs/brand-redesign.md`.

## Structure

| Path | Description |
|---|---|
| `apps/web` | Frontend — Next.js, Tailwind CSS, Netlify Functions |
| `apps/api` | Backend API — Node.js, Express, PostgreSQL (Drizzle ORM), JWT auth, Mailgun |
| `docs` | Project documentation |
| `CHANGELOG.md` | History of notable changes |

## Getting Started

### With Docker (recommended)

```bash
cp apps/api/.env.example apps/api/.env
docker compose up --build   # web :3000, API :4000, PostgreSQL :5433
```

See [Docker and CI/CD](docs/docker-and-ci-cd.md). Without Docker, each app is installed and run independently:

### Frontend (`apps/web`)

```bash
cd apps/web
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm run lint
```

Environment variables: see `apps/web/.env.example` (`NEXT_PUBLIC_API_URL` selects the API; defaults to production).

### Backend (`apps/api`)

```bash
cd apps/api
cp .env.example .env   # then fill in the values
npm install
npm run dev      # http://localhost:4000 — Swagger at /api-docs
npm test
npm run build && npm start
```

See `apps/api/.env.example` for the required variables (PostgreSQL `DATABASE_URL`, JWT, CORS, Mailgun).

## Branching Workflow

| Branch | Purpose |
|---|---|
| `main` | The only long-lived branch. Changes only through pull requests. |
| `feat/*`, `fix/*` | Short-lived work branches created from `main`, deleted once merged. |

```bash
git switch main && git pull
git switch -c feat/my-feature
# commit, then push and open a pull request into main
git push -u origin feat/my-feature
```

## CI/CD

GitHub Actions run tests and builds on every push and pull request, and publish Docker images to GitHub Container Registry on `main`. See [Docker and CI/CD](docs/docker-and-ci-cd.md).

## Deployment

The frontend deploys to Netlify (`apps/web/netlify.toml`):

- Base directory: `apps/web`
- Production branch: `main`
- Deploy previews for pull requests (staging)

## Documentation

- [Project overview](docs/project-overview.md): what the project is, what works, what is missing, scope
- [MVP launch plan](docs/launch-plan.md)
- [Docker and CI/CD](docs/docker-and-ci-cd.md)
- [Project issues and milestones](https://github.com/ryannaidji/trimerge-pro-career/milestones)
- [Repository restructure](docs/repository-restructure.md)
- [Auth flow](docs/auth-flow.md)
- [Backend QA checklist](docs/backend-qa-checklist.md)
- [Frontend / backend handoff](docs/frontend-backend-handoff.md)
- [Frontend changes report](apps/web/FRONTEND_CHANGES_REPORT.md)

## Contributing

- Write all code, comments, commits and documentation in English.
- Record notable changes in [CHANGELOG.md](CHANGELOG.md).
- Document as you go: every feature, decision or setup change gets docs in `docs/` (or the app README) in the same pull request.
