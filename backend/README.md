# Cold Emailing Tool — Backend API

Modular FastAPI + MySQL backend for candidate CV parsing, weighted TF-IDF founder ranking, personalised cold email drafting, outreach tracking, and controlled test email sending.

## 1. Project Structure

```text
backend/
├── app/
│   ├── main.py                  # FastAPI entrypoint, CORS, global error handler
│   ├── config/settings.py       # Environment configuration & fixed 35/30/20/15 matching weights
│   ├── database/connection.py   # Direct mysql-connector-python connection & transaction helpers
│   ├── models/schemas.py        # Pydantic request/response models
│   ├── routes/
│   │   ├── health.py            # /, /health, /db-test
│   │   ├── profiles.py          # CV upload & user_profiles CRUD
│   │   ├── startups.py          # Startup retrieval & filtering
│   │   ├── founders.py          # Founder retrieval joined with startups
│   │   ├── matching.py          # Weighted TF-IDF founder ranking
│   │   ├── emails.py            # Email draft generation, editing, and controlled test-send
│   │   └── outreach.py          # Outreach listing, history, and status transitions
│   ├── services/
│   │   ├── cv_parser.py         # PyMuPDF (PDF) & python-docx (DOCX) text extraction
│   │   ├── profile_extractor.py # Structured candidate extraction & warnings
│   │   ├── matching_service.py  # TF-IDF cosine similarity & weight renormalization
│   │   ├── ranking_service.py   # Explainable founder ranking
│   │   ├── email_generator.py   # Python template engine + optional local Ollama support
│   │   └── email_sender.py      # Controlled SMTP test-send (TEST_EMAIL_RECIPIENT only)
│   └── utils/
│       ├── validators.py        # File extension/type/size/UUID path & email validation
│       └── text_processing.py   # Skill vocabulary matching & abbreviation normalization
├── uploads/                     # Stored CV files (UUID filenames, gitignored)
├── tests/                       # Pytest unit, API, and integration tests
├── .env.example                 # Environment variable template
├── .gitignore
└── requirements.txt
```

## 2. Windows Setup Instructions

### Prerequisites
- Python 3.11+ (tested on Python 3.15.2)
- MySQL Server (tested on MySQL Server 26.10) with the `cold_emailing_tool` database loaded from `database-research/scripts/create_cold_emailing_tool_db.sql`

### Create and Activate a Virtual Environment
From `C:\Projects\startup-outreach-project\backend`:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

*(If `python` points to the Microsoft Store alias, invoke your installed Python executable directly, e.g. `C:\Users\Administrator\AppData\Local\Python\pythoncore-3.15-64\python.exe -m venv venv`.)*

### Install Dependencies

```powershell
pip install -r requirements.txt
```

### Configure MySQL & Environment Variables
1. Copy `.env.example` to `.env` if not already present:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Edit `.env` with your MySQL credentials:
   ```ini
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_mysql_password
   DB_NAME=cold_emailing_tool
   ```
3. Optional controlled test-email SMTP configuration (sends **only** to `TEST_EMAIL_RECIPIENT`, never to startup founders):
   ```ini
   EMAIL_TEST_MODE=true
   TEST_EMAIL_RECIPIENT=your_approved_test_email@example.com
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your_smtp_user
   SMTP_PASSWORD=your_smtp_app_password
   SMTP_FROM_EMAIL=your_smtp_user
   ```

## 3. Running the Server & API Docs

From `backend/`:

```powershell
uvicorn app.main:app --reload
```

- Interactive Swagger UI: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/health`
- MySQL check: `http://127.0.0.1:8000/db-test`

## 4. Running Tests

From `backend/`:

```powershell
pytest tests/ -v
```

*(Automated tests mock `smtplib.SMTP` so no real emails are ever sent, and clean up temporary test CV profiles/uploads after execution.)*

## 5. Matching Weights & Logic
Founders are ranked via `POST /api/matching/rank/{profile_id}` using TF-IDF + cosine similarity across 4 fixed criteria:
- **Industry / Interest relevance:** `35%`
- **Skills / Technology relevance:** `30%`
- **Role relevance:** `20%` (marked unavailable when founder designation lacks explicit functional scope, rather than inventing vacancies)
- **Projects / Experience relevance:** `15%`

When any criterion is unavailable, its weight is excluded and the remaining weights are renormalized, reported via `score_coverage` (`0–100%`).
