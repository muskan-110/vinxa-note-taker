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
