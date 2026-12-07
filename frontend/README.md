# FounderReach — React Frontend

React + Vite + Tailwind CSS frontend for the AI-Powered Cold Emailing Tool for Indian Startups.

## Folder Structure

```text
frontend/
├── src/
│   ├── components/
│   │   ├── AlertBanner.jsx       # Error, warning, success, and info alerts
│   │   ├── EmailEditorModal.jsx  # Email draft editor, status controls, and controlled test send
│   │   ├── StateBlocks.jsx       # Loading and empty state components
│   │   └── StatusBadge.jsx       # Draft / Approved / Sent / Failed status badges
│   ├── layouts/
│   │   └── AppLayout.jsx         # Responsive light SaaS sidebar navigation & API/MySQL status
│   ├── pages/
│   │   ├── DashboardPage.jsx     # Live KPIs, recent profiles, recent outreach, quick actions
│   │   ├── UploadCvPage.jsx      # Drag-and-drop PDF/DOCX upload with validation & progress
│   │   ├── ProfilesPage.jsx      # Saved profile list, review & edit form, safe deletion
│   │   ├── FindFoundersPage.jsx  # Weighted founder ranking + startup/founder directory
│   │   └── OutreachPage.jsx      # Outreach table, filters, draft editor, history
│   ├── services/
│   │   └── api.js                # Central Axios API client configured via VITE_API_BASE_URL
│   ├── utils/
│   │   └── formatters.js         # File size, datetime, CV validation, API error extraction
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css
├── .env
├── .env.example
├── .gitignore
├── index.html
├── package.json
└── vite.config.js
```

## Windows Setup & Run Instructions

1. Ensure the FastAPI backend is running on `http://127.0.0.1:8000` (see `backend/README.md`).
2. Verify `frontend/.env` contains:
   ```ini
   VITE_API_BASE_URL=http://127.0.0.1:8000
   ```
3. From `C:\Projects\startup-outreach-project\frontend`, install dependencies (if not already installed):
   ```powershell
   npm.cmd install
   ```
4. Start the Vite development server:
   ```powershell
   npm.cmd run dev
   ```
5. Open `http://127.0.0.1:5173/` in your browser.
