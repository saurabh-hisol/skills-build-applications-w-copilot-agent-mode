# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

Record your plan here before editing code.

- Presentation tier decision: Keep route-specific UI components in `octofit-tracker/frontend/src`, use `src/api/client.ts` for all API URL construction and fetch behavior, and use Bootstrap for the shared layout and accessible loading, success, empty, and error states.
- Logic tier decision: Keep Express route handlers thin and place validation and reusable behavior in explicit service functions under `octofit-tracker/backend/src`. Return 4xx responses for invalid input and use services for data lookups and calculations.
- Data tier decision: Define required fields and relationships in Mongoose schemas under `octofit-tracker/backend/src/models`, use the shared database configuration, and keep seed records idempotent through upserts.
- Activity tracking approach: Validate `userId` and `teamId` before querying, reject malformed or missing references with 4xx responses, calculate points from the submitted activity, store `occurredAt`, and expose list/create behavior through the API.
- Team management approach: Validate that a team name is present and mascot plus members are handled by Mongoose defaults/types. Create teams with their submitted member IDs and update user-team links consistently when seeding fixtures.
- Leaderboard approach: Aggregate `Activity.points` by team, sort totals highest first, apply 1-based ranks, and return `teamName`, `totalPoints`, and `rank`.
- Workout suggestions approach: Find the seeded user by email, infer the first recommendation from their recent activity type or `fitnessGoal`, select matching `Workout` data, include a human-readable reason, and return 404 for an unknown email.

## Test plan

Record the commands you run and what each failure means.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend`
  - Purpose: validate Mongoose model fields and idempotent seed behavior.
  - Run first. A validation failure means a schema is missing a required field or default; a seed failure means stable fixtures or existing-data reconciliation is incomplete.
  - Current result: 4 of 5 tests fail. The missing validations cover `User`, `Team`, `Activity`, and `Workout`; the seed contract already passes.
- API command: `npm run test:api --prefix octofit-tracker/backend`
  - Purpose: validate activity, team, leaderboard, and workout-suggestion API behavior against MongoDB.
  - Run after data-tier tests pass. 501 or CastError failures indicate incomplete routes or missing deliberate input validation; empty/incorrect records indicate incomplete services or aggregation.
  - Current result: 4 of 4 tests fail across activity/team creation, leaderboard aggregation, and personalized workout suggestions.
- Frontend command: `npm test --prefix octofit-tracker/frontend`
  - Purpose: validate routing, API calls, and loading, success, empty, and error states.
  - Run after API tests pass. Missing content or inaccessible states indicate incomplete presentation behavior; no fetch call indicates a missing API integration.
  - Current result: 15 of 15 tests fail because the starter routes render implementation-pending content instead of calling APIs or rendering their states.
- Backend build command: `npm run build --prefix octofit-tracker/backend`
  - Purpose: confirm the backend has no TypeScript build errors.
  - Run after API contract tests pass.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend`
  - Purpose: confirm the React/Vite frontend type-checks and produces a build.
  - Run after frontend tests pass.
