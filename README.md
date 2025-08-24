# Team Task Board – Backend (Node.js + Express + Prisma + PostgreSQL)

## Setup
1. Create `.env` from `.env.example` and set `DATABASE_URL`, `JWT_SECRET`, `PORT`.
2. Install deps:
   ```bash
   npm install
   ```
3. Generate Prisma client and run migrations:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name init
   ```
4. Run:
   ```bash
   npm run dev
   ```

## API
- `POST /auth/signup` → `{ email, password }`
- `POST /auth/login` → `{ email, password }`
- `GET /tasks?assigneeId=&priority=` (Auth: Bearer token)
- `POST /tasks` → `{ title, description, priority: "LOW|MEDIUM|HIGH", assigneeId?, dueDate }`
- `GET /tasks/:id`
- `PUT /tasks/:id` → Update fields and/or `status: "BACKLOG|IN_PROGRESS|REVIEW|DONE"`
- `DELETE /tasks/:id`
- `GET /tasks/:id/comments`
- `POST /tasks/:id/comments` → `{ body }`

**Badge logic** is computed on the server and returned as `badge` for each task: `On Track`, `At Risk`, `Overdue` (or `Done` when status is `DONE`).

## Thunder Client
Import `thunder-collection.json` from repo root for ready-made requests.
