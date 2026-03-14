# Event Collaboration API

A production-style backend system built with **NestJS** that allows users to create events, invite collaborators, detect scheduling conflicts, and intelligently merge overlapping events with optional AI-powered summaries.

## Overview

This project implements a scalable backend API for collaborative event management.

Key focus areas:
- Scalable backend design (modules, services, background workers)
- Efficient conflict detection and merge logic (merge-intervals scan)
- Batch processing performance (async + bulk inserts)
- AI-assisted summarization and conflict suggestions (cached)
- Rate limiting (user-based for authenticated routes, IP-based for public routes)
- WebSocket merge notifications

## Tech Stack

- **NestJS** – Backend framework
- **TypeORM** – ORM for database modeling
- **PostgreSQL** – Primary database
- **Redis** – Cache + BullMQ backend
- **BullMQ** – Background jobs (merge, batch insert, AI summaries, AI conflict suggestions)
- **Socket.IO WebSockets** – Merge notifications
- **Docker Compose** – Service orchestration
- **OpenAPI (Swagger)** – API documentation

## Quickstart (Docker)

1) Create `.env` (see `.env.example`). Minimum:

```env
JWT_SECRET=your_long_random_secret
OPENAI_API_KEY=
```

2) Start everything:

```bash
docker compose up --build
```

Services started:
- API Server (`http://localhost:3000`)
- PostgreSQL (`localhost:5432`)
- Redis (`localhost:6379`)

## API Docs (Swagger/OpenAPI)

- Swagger UI: `GET /docs` (e.g. `http://localhost:3000/docs`)
- Generated spec files: `openapi.yaml` and `openapi.json`
- Regenerate:
  - Local: `npm run openapi:gen`
  - Docker: `docker compose exec -T api sh -c "npm run -s openapi:gen"`

## Auth

### `POST /auth/signup` (public)

```json
{ "email": "alice@example.com", "password": "secret123", "name": "Alice" }
```

### `POST /auth/login` (public)

```json
{ "email": "alice@example.com", "password": "secret123" }
```

Response contains `accessToken`. Use it as:

```
Authorization: Bearer <accessToken>
```

## Event Endpoints (JWT required)

### CRUD

- `POST /events`
- `GET /events/:id`
- `PATCH /events/:id`
- `DELETE /events/:id` (only owner can delete)

### Conflicts

- `GET /events/conflicts/:userId`
  - `:userId` must match the authenticated user id.
  - Returns unresolved overlaps (`isMerged=false`).
  - Includes `aiSuggestion` if cached; if missing, a background job is queued and `aiSuggestion` is `null` for that call.

### Merge overlaps (async)

- `POST /events/merge-all/:userId`
  - `:userId` must match the authenticated user id.
  - Queues a BullMQ job and returns immediately.
  - Worker performs transaction-safe merge + audit log + queues AI summaries.

### Batch create (async)

- `POST /events/batch`
  - Accepts up to **500** events.
  - Queues a BullMQ job and returns immediately (**201 Created**).
  - Worker validates and bulk inserts in a transaction (fails whole batch on any invalid record/invitee).

## Merge Algorithm (Conflict Detection & Grouping)

Conflict detection and merge grouping are based on the classic **Merge Intervals** algorithm idea:
- Conceptually `O(n log n)` due to sorting requirements
- Implemented as **`O(n)` linear scan** in the service because events are fetched from the DB already ordered by `startTime ASC`.

Metadata merge rules:
- `startTime` = min start
- `endTime` = max end
- `title` = concatenated titles
- `status` = chosen consistently (priority + updatedAt tiebreaker)
- `mergedFrom` = array of original event IDs

## AI Integration

Two AI features are implemented (both cached in Redis):
- **Merged event summaries** (one line per merged event)
- **Conflict suggestions** (one line per conflict group)

Behavior:
- If `OPENAI_API_KEY` is not set, the system returns a deterministic fallback sentence.
- If `OPENAI_API_KEY` is set, OpenAI is used with `OPENAI_MODEL` (default `gpt-4.1-mini`).

## Rate Limiting

Rate limiting is enabled globally using in-memory rate limiting:
- Authenticated requests are tracked by `req.user.id` (user-based limiting)
- Public requests (e.g. `/auth/login`, `/auth/signup`) are tracked by `req.ip` (IP-based limiting)

Heavy routes have stricter limits:
- `POST /events/batch`
- `POST /events/merge-all/:userId`

## WebSockets (Merge Notifications)

Socket.IO is hosted on the same server (`http://localhost:3000`).

Authenticate via:
- `Authorization: Bearer <token>` header during handshake, or
- `auth: { token: "<token>" }`

Event emitted:
- `merge.completed` (sent to the authenticated user room)

## Testing

```bash
npm test
```

Includes:
- Unit tests for merge grouping utilities
- Integration tests for merge + audit logs (in-memory Postgres via `pg-mem`)
- Integration tests for batch worker bulk insert + rollback
- Bonus property-based test for overlap grouping (`fast-check`)

## AI Usage Disclosure

AI tools were used strictly as development assistants.

### AI Used For

- Generating boilerplate code (DTOs, models)
- Assisting with OpenAPI documentation
- Generating repetitive code structures
- Helping draft parts of README

### Implemented Manually

- System architecture
- Database schema design
- Merge algorithm and conflict detection logic
- Edge cases for event merging
- Performance considerations
- API structure and service layer

AI was not used to design the system architecture or core business logic.

## Future Improvements

- Advanced conflict resolution rules
- Full AI-powered scheduling assistant
- Persist AI suggestions/summaries to DB (optional)
- Separate worker process for BullMQ (instead of in-process)

## Demo

- API endpoints demonstration
- Event merging workflow
- AI summarization example
- Tests passing

