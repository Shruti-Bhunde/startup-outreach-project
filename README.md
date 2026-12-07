# FounderReach

AI-powered startup founder discovery and personalised internship cold-emailing platform built for Indian startups.

## Features

- **CV Upload & Extraction:** Parse PDF and DOCX resumes to extract candidate skills, education, projects, and experience.
- **Explainable Founder Ranking:** Rank 94 Indian startups and 82 verified founders using weighted TF-IDF similarity (`35%` industry, `30%` skills, `20%` role, `15%` projects/experience).
- **Personalised Email Drafting:** Generate grounded outreach drafts referencing shared skills, projects, and founder backgrounds.
- **Outreach Queue & Controlled Sending:** Review, edit, approve, and test-send emails safely (`TEST_EMAIL_RECIPIENT`).

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, Axios, React Router
- **Backend:** Python, FastAPI, Uvicorn, scikit-learn, PyMuPDF, python-docx
- **Database:** MySQL / TiDB Cloud (`mysql-connector-python`)

## Project Structure

```text
startup-outreach-project/
├── frontend/            # React + Vite web app (Vercel)
├── backend/             # FastAPI API & matching/email engine (Render)
└── database-research/   # Enriched dataset & MySQL schema/seed SQL
```

## Quick Local Setup

### 1. Database
Run `database-research/scripts/create_cold_emailing_tool_db.sql` in MySQL (or TiDB Cloud) to create and populate `cold_emailing_tool`.

### 2. Backend (`backend/`)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate.bat
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env with your DB and optional SMTP settings
uvicorn app.main:app --reload
```

### 3. Frontend (`frontend/`)
```powershell
cd frontend
npm install
Copy-Item .env.example .env
# Ensure VITE_API_BASE_URL=http://127.0.0.1:8000
npm run dev
```

## Deployment Stack

- **Frontend:** Vercel (Root Directory: `frontend`, Output: `dist`, env: `VITE_API_BASE_URL`)
- **Backend:** Render (Root Directory: `backend`, Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`)
- **Database:** TiDB Cloud (`DB_PORT=4000`, TLS via `DB_SSL_MODE=VERIFY_IDENTITY`)
