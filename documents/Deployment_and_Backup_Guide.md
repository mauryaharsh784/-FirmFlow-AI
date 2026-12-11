# Deployment, Portable Backup & GitHub Guide — FirmFlow AI

| Metadata | Value |
| :--- | :--- |
| **Created At** | 2026-12-12 00:39:40 +05:30 |
| **Last Updated** | 2026-12-12 00:39:40 +05:30 |
| **Version** | 1.0 |

## 1. Portable ZIP Source Backup
- **Archive Location:** `backups/FirmFlow-AI-portable-backup.zip` (excluded from Git via `.gitignore`).
- **Included:** `frontend/src`, `frontend/package*.json`, `backend/src`, `backend/tests`, `backend/package*.json`, `database/`, `documents/`, `screenshots/`, `.env.example`, `.gitignore`, `README.md`.
- **Excluded:** `node_modules/`, `backend/.env`, `.env`, `frontend/dist/`, `backups/*.sql`, logs, and real secrets/keys.

## 2. Setting Up on Another Developer's Computer
1. Extract the portable ZIP (or clone your GitHub repository).
2. Copy `.env.example` to `backend/.env` and enter your local MySQL 8.0 credentials plus strong random `JWT_SECRET` and `AI_ENCRYPTION_SECRET`.
3. Install dependencies:
   ```powershell
   cd backend; npm install
   cd ..\frontend; npm install
   ```
4. Initialize, seed, and upgrade MySQL:
   ```powershell
   cd ..\backend
   npm run db:setup
   ```
5. Start servers (`npm run dev` in `backend/` and `frontend/`).

## 3. GitHub Repository Setup Commands (No Remote Preconfigured)
Inside `FirmFlow-AI/`:
```powershell
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO_NAME>.git
git branch -M main
git push -u origin main
```
*(Verify `git status` and `git ls-files` never list `.env`, `node_modules`, or `.sql` database dumps before pushing.)*
