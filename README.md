# Theo Von Quotes

A fan-made site for browsing, searching and discussing quotes attributed to Theo Von,
primarily from the *This Past Weekend* podcast. It includes quote and episode pages,
likes, comments, and a trending sort.

## Project layout

- `frontend/`: Next.js App Router frontend (React, JavaScript and Tailwind CSS).
- `backend/app/`: FastAPI API, SQLModel models and async SQLite queries.
- `backend/instance/app.db`: local SQLite database, ignored by Git.
- `data_sourcing/`: optional pipeline for sourcing episodes, matching quotes and
  classifying them. See its [README](data_sourcing/README.md).
- `backend/migrations/`: historical database migration scripts.
- `docker-compose.yml`: containers for the frontend and backend; `nginx.conf` is an
  example production reverse proxy.

The browser requests `/api/*` on the frontend origin. Next.js rewrites those requests
to the backend; server-rendered pages also use the backend URL directly.

## Local development

Requirements: Python 3.10 or later (the backend Docker image uses 3.10), Node.js
20.9 or later and npm. Commands below use a Unix-like shell and start from the
repository root.

```bash
git clone https://github.com/GeorgeJalland/theo.git
cd theo
mkdir -p backend/instance
```

### Database

The backend uses `backend/instance/app.db`. Place a compatible populated database
there to browse real quotes and episodes; database files are not included in the
repository. Starting the backend creates the file and missing tables if necessary,
but does **not** populate quotes, episodes, embeddings or the served counter. An empty
database is therefore not a complete working dataset; for example, statistics and
similar-quote functionality require populated data.

For a new empty database, after starting the backend once, create the initial counter
row from the repository root:

```bash
python3 - <<'PY'
import sqlite3
with sqlite3.connect("backend/instance/app.db") as db:
    db.execute("INSERT INTO counter (id, served) SELECT 1, 0 WHERE NOT EXISTS (SELECT 1 FROM counter)")
PY
```

This does not seed quotes. The optional data-sourcing pipeline can populate content,
but requires external service credentials and may modify the database. SQLModel's
`create_all` creates missing tables only; it does not migrate existing tables. Back up
an existing database and apply any required schema migrations separately.
Older versions use the legacy `commentlikecount` table; if rolling back, rebuild its
counts from `commentlike` first.

#### SQLite command line

With the `sqlite3` CLI installed, open the database from the repository root:

```bash
sqlite3 backend/instance/app.db
```

In the SQLite prompt, use `.tables` to list tables, `.schema` to inspect them, and
`.quit` to exit. SQLite creates a new database if the specified file does not exist,
so check the path before opening it.

### Backend

In one terminal:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
fastapi dev app/main.py --port 7000
```

The API is at `http://localhost:7000`; FastAPI's interactive API documentation is at
`http://localhost:7000/docs`.

### Frontend

In a second terminal, create `frontend/.env.local` with:

```dotenv
API_URL=http://127.0.0.1:7000
```

Then, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Keep the backend running. `API_URL`
must be reachable from the Next.js server and is used by both server-side requests and
the `/api/*` rewrite. Restart Next.js after changing it. The bootstrap cookie is
`HttpOnly` and `Secure`; use localhost for development or HTTPS for other hosts.

To lint or run the frontend in production mode:

```bash
cd frontend
npm run lint
npm run build
npm run start
```

Set `API_URL` for the build and runtime and keep the backend available for pages that
fetch API data.

## Docker Compose

With Docker and the Compose plugin installed, from the repository root:

```bash
mkdir -p backend/instance
docker compose up --build -d
docker compose logs -f
```

The frontend is available on port 3000 and the backend on port 7000. Compose mounts
`backend/instance` into the backend container and configures the frontend's `API_URL`
as `http://backend:7000`. The same database and seed-data requirements described above
apply. Stop the containers with `docker compose down`; the bind-mounted database remains
on the host.

## Deployment

The provided `nginx.conf` redirects HTTP to HTTPS and proxies `/api/` to port 7000 and
other traffic to port 3000. It contains deployment-specific domains, IP addresses and
TLS certificate paths: adjust these for the target host and provision certificates
before enabling it. For a Debian-style Nginx installation, after reviewing the file:

```bash
sudo cp nginx.conf /etc/nginx/sites-available/theo
sudo ln -s /etc/nginx/sites-available/theo /etc/nginx/sites-enabled/theo
sudo nginx -t
sudo systemctl reload nginx
```

Use the Compose commands above to run the services. Back up the SQLite database before
deployment or migration; copying a database requires a consistent backup.

## Data sourcing

The optional pipeline uses its own dependencies and the same database. From the
repository root:

```bash
python3 -m venv data_sourcing/.venv
source data_sourcing/.venv/bin/activate
python -m pip install -r data_sourcing/requirements.txt
python -m data_sourcing.main --help
```

Sourcing and processing use Spotify and YouTube credentials; classification uses a
Groq API key. Configuration and environment variable names are in
`data_sourcing/config/config.py`. The sourcing command currently prints credentials,
so treat its output and logs as sensitive. The scheduled `data_sourcing/run.sh`
contains host-specific paths and must be adapted before use.
