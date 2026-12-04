# Vinxa – AI-Powered Meeting Assistant

**Open a tab. Start talking.**

Vinxa is an AI-powered meeting assistant that transforms conversations into structured, searchable and actionable knowledge. It captures audio from microphones and shared browser tabs, generates real-time transcripts with speaker identification, extracts meeting insights and allows users to search across previous meetings using natural language.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [How It Works](#how-it-works)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Running the Application](#running-the-application)
- [AI and RAG Pipeline](#ai-and-rag-pipeline)
- [API Overview](#api-overview)
- [Deployment Considerations](#deployment-considerations)
- [Current Limitations](#current-limitations)
- [Future Improvements](#future-improvements)

---

## Overview

Meetings generate valuable information, but important decisions, responsibilities and deadlines often get lost in lengthy conversations.

Vinxa addresses this problem by automating the meeting documentation process.

Instead of simply recording conversations, Vinxa:

1. Captures microphone and browser-tab audio.
2. Transcribes conversations in real time.
3. Identifies different speakers.
4. Generates summaries, decisions and action items.
5. Extracts important moments through live highlights.
6. Stores meeting information for future access.
7. Allows users to ask questions about previous meetings.
8. Provides shareable, read-only meeting notes.

The goal is to make meeting information accessible and actionable even after the conversation ends.

---

## Features

### 1. Real-Time Audio Capture

- Capture audio from the user's microphone.
- Capture audio from a shared browser tab.
- Support independent microphone and browser-tab audio streams.
- Stream audio chunks to the backend using WebSockets.

### 2. Live Speech-to-Text

- Real-time transcription powered by AssemblyAI Streaming.
- Display partial and finalized transcript segments.
- Speaker diarization to distinguish different speakers.
- Timestamps and audio-source information for transcript segments.

### 3. AI Meeting Intelligence

Powered by Google Gemini.

Automatically generates:

- Meeting summaries.
- Key discussion points.
- Decisions.
- Action items.
- Conclusions.

### 4. Live Meeting Highlights

Identify important moments from finalized transcript segments.

Supported highlight categories:

- Decisions
- Actions
- Deadlines
- Key points
- Risks
- Blockers
- Questions

Highlights are processed asynchronously and persisted for later access.

### 5. Persistent Meeting History

PostgreSQL stores:

- Meeting information.
- Transcript segments.
- Generated notes.
- Decisions.
- Action items.
- Shared links.
- Meeting highlights.

Users can revisit previous meetings without losing their saved information after restarting the application.

### 6. Shareable Meeting Notes

- Generate secure shareable links.
- Access shared notes through a public read-only page.
- Revoke existing share links.
- Keep shared notes separate from private meeting management functionality.

### 7. Ask Past Meetings – RAG Search

Vinxa uses Retrieval-Augmented Generation (RAG) to make previous meeting conversations searchable.

Users can ask natural-language questions such as:

- What did we decide about the project deadline?
- What tasks were discussed?
- What blockers were mentioned?
- What was discussed about the marketing budget?

The system retrieves relevant meeting content using embeddings and FAISS, then uses Gemini to generate an answer grounded in the retrieved information.

---

## Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React + Vite | User interface |
| Language | JavaScript | Frontend development |
| Styling | Tailwind CSS | UI styling |
| Routing | React Router | Client-side navigation |
| HTTP Client | Axios | REST API communication |
| Icons | Lucide React | Interface icons |
| Backend | Python + FastAPI | Application backend |
| Server | Uvicorn | ASGI application server |
| Communication | WebSockets | Real-time audio and transcript streaming |
| Database | PostgreSQL 17 | Persistent meeting storage |
| ORM | SQLAlchemy 2.x | Database interaction |
| Migrations | Alembic | Database schema management |
| Driver | Psycopg 3 | PostgreSQL connectivity |
| Speech-to-Text | AssemblyAI Streaming v3 | Live transcription and diarization |
| LLM | Google Gemini | Meeting intelligence and answer generation |
| Vector Search | FAISS | Semantic similarity search |
| Embeddings | Gemini Embeddings / Sentence Transformers | Text vectorization |

---

## System Architecture

Vinxa follows a layered architecture.

### Frontend Layer

The React application handles:

- Audio capture.
- Recording controls.
- Live transcript display.
- Meeting history.
- Meeting notes.
- Highlights.
- Shareable notes.
- Past meeting search.

### Backend Layer

FastAPI coordinates:

- REST API requests.
- WebSocket audio streaming.
- AssemblyAI integration.
- Gemini integration.
- Background processing.
- PostgreSQL persistence.
- FAISS indexing and retrieval.

### AI Processing Layer

**AssemblyAI:** Processes audio streams and generates transcripts with speaker diarization.

**Gemini:** Generates meeting summaries, decisions, action items, highlights and RAG answers.

**FAISS:** Retrieves semantically relevant meeting content using vector similarity search.

**PostgreSQL:** Remains the persistent source of truth for meeting information.

---

## How It Works

### Real-Time Transcription Pipeline

1. The user starts a meeting.
2. The browser captures microphone and/or shared-tab audio.
3. Audio is processed into supported PCM chunks.
4. The frontend streams audio to FastAPI through WebSockets.
5. FastAPI forwards the audio to AssemblyAI.
6. AssemblyAI returns partial and finalized transcript events.
7. Transcript events are displayed in the frontend.
8. Finalized transcript segments are queued for asynchronous persistence in PostgreSQL.

### Meeting Intelligence Pipeline

1. The meeting transcript is collected.
2. Gemini processes the transcript.
3. Structured meeting notes are generated.
4. Summaries, decisions and action items are saved in PostgreSQL.
5. Live highlights are extracted from finalized transcript windows.

### Past Meeting Search Pipeline

1. Meeting transcripts and notes are divided into contextual chunks.
2. An embedding model converts the chunks into numerical vectors.
3. FAISS indexes the vectors.
4. A user submits a natural-language question.
5. The question is converted into an embedding.
6. FAISS retrieves relevant meeting chunks.
7. Retrieved context is passed to Gemini.
8. Gemini generates an answer with supporting meeting references.

---

## Project Structure

The project is organized into separate frontend and backend directories.

```text
vinxa_note_taker/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── hooks/
│   │   └── ...
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── database/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   │   ├── highlights/
│   │   │   └── rag/
│   │   ├── ...
│   │
│   ├── alembic/
│   ├── requirements.txt
│   ├── alembic.ini
│   └── .env.example
│
└── README.md
```

*Note: This is a conceptual structure. Preserve the actual directory and file names present in the repository.*

---

## Getting Started

### Prerequisites

Install the following before running Vinxa:

- Python 3.11+ (use a version compatible with the project's installed dependencies).
- Node.js and npm.
- PostgreSQL 17 or a compatible hosted PostgreSQL instance.
- Git.
- AssemblyAI API key.
- Google Gemini API key.

### 1. Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd vinxa_note_taker
```

### 2. Backend Setup

Open a terminal in the project root.

```powershell
cd backend
```

Create a Python virtual environment:

```powershell
python -m venv .venv
```

Activate it:

```powershell
.venv\Scripts\Activate.ps1
```

Install backend dependencies:

```powershell
pip install -r requirements.txt
```

### 3. Frontend Setup

Open another terminal:

```powershell
cd frontend
```

Install dependencies:

```powershell
npm install
```

For reproducible installations when a package-lock.json is present, use:

```powershell
npm ci
```

---

## Environment Variables

Create a `.env` file inside the backend directory.

