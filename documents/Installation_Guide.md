# Installation & Setup Guide — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-11 22:32:06 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 2.0 |

## Prerequisites
- **Node.js** v18+ (tested with v24.19.0) & **npm**
- **Localhost MySQL 8.0** running on `127.0.0.1:3306`

## Step 1: Configure Local Environment Variables
Copy `.env.example` to `backend/.env` (or `.env` in the project root `FirmFlow-AI/.env`) and set your local MySQL credentials and strong secrets:

```ini
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=firmflow_ai
DB_USER=firmflow_app
DB_PASSWORD=<YOUR_LOCAL_MYSQL_PASSWORD>
JWT_SECRET=<YOUR_RANDOM_64_CHAR_SECRET>
AI_ENCRYPTION_SECRET=<YOUR_32_CHAR_ENCRYPTION_KEY>
```

*(Optional)* To create the dedicated least-privilege MySQL user `firmflow_app`, edit the password placeholder in `database/setup_db_user.sql` and run it once as MySQL `root`.

## Step 2: Install Dependencies
```powershell
cd backend
npm install

cd ..\frontend
npm install
```

## Step 3: Initialize & Seed MySQL Database
```powershell
cd ..\backend
npm run db:setup
```
`db:setup` runs `database/Create_Tables.sql` and executes the idempotent `seedDb.js` script.

## Step 4: Start Application Servers
```powershell
# Terminal 1 (Backend: http://localhost:5000)
cd backend
npm run dev

# Terminal 2 (Frontend: http://localhost:5173)
cd frontend
npm run dev
```

## Step 5: Portable Backup & GitHub Push
Because `.gitignore` excludes `node_modules/`, `.env`, `backups/`, and `frontend/dist/`, you can safely zip the project or push to GitHub without shipping binaries or secrets.

## Troubleshooting
- **MySQL 8.0 `caching_sha2_password` Error:** Already handled via `allowPublicKeyRetrieval: true` in `backend/src/config/db.js` and `initDb.js`.
- **`Access denied for user`:** Verify `DB_USER` and `DB_PASSWORD` in `backend/.env` match your local MySQL server.
- **Port 5000 or 5173 in use:** Change `PORT` in `backend/.env` and update `frontend/vite.config.js` proxy target accordingly.
- **Live AI Provider returns 401/429:** Use **Test Connectivity** in `Settings > API Keys & AI Failover`, verify usage limits, or configure `local_sandbox` backup key to test failover without paid credits.
