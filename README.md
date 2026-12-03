# Vinxa – AI-Powered Real-Time Meeting Assistant

**Vinxa** — *"Open a tab. Start talking."*

Vinxa is a browser-based AI meeting assistant that records conversations, generates live transcripts, identifies speakers, and automatically creates structured meeting notes.

## Problem Statement

Remote and hybrid teams spend hours in meetings and often struggle to capture accurate notes, decisions, and action items without installing intrusive desktop bots or software. Vinxa solves this by running directly in desktop Google Chrome or Microsoft Edge—capturing microphone and shared browser-tab audio, streaming live transcripts with speaker labels and timestamps, and generating structured summaries and shareable notes.

## Main Features

- **Zero-install browser experience** on desktop Google Chrome and Microsoft Edge.
- **Microphone & browser-tab audio capture** via Web Audio and MediaRecorder APIs.
- **Real-time live transcription** (< 2s latency) with speaker diarization and timestamps.
- **Automated structured meeting notes**: summary, key discussion points, decisions, action items, owners, and deadlines.
- **Shareable read-only links** for meeting notes.
- **Modular AI & storage layer** designed for swappable STT/LLM providers and local SQLite persistence.

## Technology Stack

### Frontend
- React.js (JavaScript)
- Vite
- Tailwind CSS (`@tailwindcss/vite`)
- React Router DOM
- Axios
- Lucide React

### Backend
- Python
- FastAPI
- Uvicorn
- WebSockets
- Pydantic
- Python-dotenv

### Database (Planned)
- SQLite (`backend/vinxa.db`)
- SQLAlchemy ORM
- Alembic

## Project Folder Structure

```text
vinxa_note_taker/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── pages/
│   │   │   └── HomePage.jsx
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── context/
│   │   ├── utils/
│   │   ├── styles/
│   │   │   └── global.css
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── api/
│   │   │   ├── __init__.py
│   │   │   ├── routes/
│   │   │   │   └── __init__.py
│   │   │   └── websocket/
│   │   │       └── __init__.py
│   │   ├── core/
│   │   │   └── __init__.py
│   │   ├── services/
│   │   │   └── __init__.py
│   │   ├── providers/
│   │   │   └── __init__.py
│   │   ├── models/
│   │   │   └── __init__.py
│   │   ├── schemas/
│   │   │   └── __init__.py
│   │   └── database/
│   │       └── __init__.py
│   ├── requirements.txt
│   └── .env.example
├── .env.example
├── .gitignore
└── README.md
```

## Setup & Running Locally

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The React application will be available at `http://localhost:5173`.

### Backend Setup

```bash
cd backend
python -m venv .venv
```

Activate the Python virtual environment:

- **Windows (PowerShell):**
  ```powershell
  .venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  ```

Install dependencies and run FastAPI:

```bash
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The FastAPI server will be available at:
- API Root: `http://localhost:8000`
- Health Check: `http://localhost:8000/health`
- Interactive Docs: `http://localhost:8000/docs`

### PostgreSQL Database Setup & Migrations

1. **Install PostgreSQL locally:**
   - Download and install PostgreSQL 15+ from [postgresql.org](https://www.postgresql.org/download/) (or via `winget install PostgreSQL.PostgreSQL` on Windows / `brew install postgresql` on macOS).
   - Ensure the PostgreSQL service is running on port `5432`.

2. **Create the `vinxa` database:**
   ```bash
   psql -U postgres -c "CREATE DATABASE vinxa;"
   ```

3. **Configure `DATABASE_URL` in `backend/.env`:**
   ```env
   DATABASE_URL=postgresql+psycopg://postgres:your_password@localhost:5432/vinxa
   ```
   *(For hosted environments, replace host, port, username, password, and database name with your provider's PostgreSQL connection string.)*

4. **Run Alembic migrations:**
   ```bash
   cd backend
   alembic upgrade head
   ```
   To roll back the latest migration:
   ```bash
   alembic downgrade -1
   ```

5. **Verify the database connection:**
   ```bash
   cd backend
   python -c "from app.database import check_database_connection; print('DB OK:', check_database_connection())"
   ```


# Vinxa – Current Limitations

## 1. Speaker Diarization
- Speaker attribution may occasionally be inaccurate during overlapping speech or very short interruptions.
- Word-level diarization depends on the transcription provider's output and may not always identify every speaker change correctly.
- Unknown or uncertain speaker labels may occur.

## 2. AI Meeting Notes and Extraction
- Generated summaries may occasionally include unsupported contextual details.
- Decisions and discussion points may sometimes be misclassified.
- Action-item extraction may occasionally miss follow-ups or produce vague tasks.
- Owner attribution may be inaccurate when responsibilities are implied rather than explicitly stated.
- Relative deadlines and commitments may not always be extracted correctly.
- Long transcripts may require further improvements to chunking and information merging.

## 3. Current Scope
- AI-generated meeting notes should be treated as drafts that users can review rather than guaranteed records of meeting outcomes.
- The system prioritizes automated extraction and meeting productivity over perfect transcription and interpretation accuracy.

## 4. Planned Improvements
- Improve speaker attribution during interruptions and overlapping speech.
- Improve decision and action-item extraction across different meeting types.
- Add stronger transcript-grounding and output validation.
- Improve long-meeting summarization and chunk merging.
- Introduce user editing and correction capabilities for generated meeting notes.
