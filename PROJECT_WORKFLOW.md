# 📘 AetherChat — Complete Project Workflow & Execution Guide

This document explains the internal workflow, system architecture, database models, API specs, and startup procedures for the **AetherChat** application.

---

## 🔁 Complete Application Workflow

```text
  [ User Interface (React) ]
              │
              │  1. User types prompt / selects starter card
              ▼
  [ POST /api/sessions/{id}/stream ] ──► [ FastAPI Backend ]
                                                 │
                                                 │ 2. Save user message to SQLite
                                                 ▼
                                         [ chatbot.db ]
                                                 │
                                                 │ 3. Fetch session message context
                                                 ▼
                                         [ Gemini API Stream ]
                                                 │
  [ SSE Generator Stream ] ◄─────────────────────┘ 4. Receive streaming chunks
              │
              │  5. Real-time UI buffer update (word-by-word render)
              ▼
  [ User Bubble Updated ]
              │
              └─► 6. Save model response to SQLite on stream complete
```

### Detailed Execution Sequence:

1. **Session Creation**:
   - When a user starts a conversation or clicks a starter prompt, the frontend calls `POST /api/sessions`.
   - The backend generates a unique `session_id` (UUID), stores optional custom system instructions, and saves it to SQLite.

2. **Sending a Message & Streaming**:
   - The user inputs text and submits.
   - The React frontend immediately adds the user's prompt to the UI list and initializes a blank assistant bubble with a typing loader.
   - The client sends a `POST` request to `/api/sessions/{session_id}/stream`.
   - The FastAPI backend saves the user message to the `messages` table in SQLite.
   - The backend retrieves all previous message context for that session ID from SQLite and formats it for the Gemini API (`gemini-1.5-flash`).

3. **Real-time SSE Token Delivery**:
   - As Gemini streams chunks back to FastAPI, the server yields `data: {"text": "chunk"}` lines over an HTTP EventStream (`media_type="text/event-stream"`).
   - The React frontend decodes chunks via a `TextDecoder` buffer and appends text in real-time to the active message state.

4. **Persistence & Markdown Display**:
   - Upon completion of the stream, `save_model_response()` saves the model's full answer to SQLite.
   - The text is rendered dynamically using `ReactMarkdown` with code block wrappers, language indicators, and 1-click **Copy** buttons.

---

## 🚀 How to Start the Frontend and Backend

### 1. Configure `.env`
Ensure you have created `backend/.env` containing your Gemini API key:
```ini
GEMINI_API_KEY=AIzaSy...
```

### 2. Launch Backend (Terminal 1)
```powershell
cd backend
.\venv\Scripts\uvicorn main:app --reload
```
*Backend runs on: **http://127.0.0.1:8000***

### 3. Launch Frontend (Terminal 2)
```powershell
cd frontend
npm run dev
```
*Frontend runs on: **http://localhost:5173***

---

## 🛠️ Technology Summary

* **Frontend**: React 19, Vite, Lucide React icons, React Markdown, custom glassmorphism dark theme CSS.
* **Backend**: Python 3.14, FastAPI, Uvicorn ASGI, SQLAlchemy ORM, Pydantic v2.
* **Database**: SQLite (`chatbot.db`) with relational schema and cascade session deletion.
* **AI Provider**: Google Gemini API (`gemini-1.5-flash`).
