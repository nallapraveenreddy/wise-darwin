# 🚀 AetherChat — AI Chatbot Application

AetherChat is a modern, high-performance full-stack AI Chatbot application built with a **React (Vite)** frontend, a **FastAPI (Python)** backend, **PostgreSQL (Neon) / SQLite** for persisting conversation logs, and **Google Gemini API (`gemini-3.5-flash-lite`)** for real-time streaming AI responses.

### 🌐 Live Deployment
* **Frontend (Vercel):** https://aetherchat-praveen.vercel.app
* **Backend API (Render):** https://wise-darwin.onrender.com ([Health Check](https://wise-darwin.onrender.com/api/health))
* **Database:** Neon PostgreSQL in production (SQLite fallback for local development)

---

## 📐 System Architecture & Workflow

### Application Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Browser
    participant React as React Frontend (Vite)
    participant FastAPI as FastAPI Backend (Port 8000)
    participant DB as PostgreSQL / SQLite Database
    participant Gemini as Google Gemini API

    User->>React: Enters prompt or clicks starter card
    opt New conversation
        React->>FastAPI: POST /api/sessions (title, system_instruction)
        FastAPI->>DB: Create ChatSession
    end
    React->>FastAPI: POST /api/sessions/{session_id}/stream (prompt, model_name, image)
    FastAPI->>DB: Save User Message (role: 'user')
    FastAPI->>DB: Retrieve Chat History for Session
    FastAPI->>Gemini: Start chat session & call send_message(..., stream=True)
    
    loop Real-Time Server-Sent Events (SSE)
        Gemini-->>FastAPI: Stream response chunk
        FastAPI-->>React: SSE stream token chunk (`data: {"text": "..."}`)
        React-->>User: Append chunk to message bubble (Word-by-word render)
    end

    FastAPI->>DB: Save complete Assistant Response (role: 'model')
```

---

## 🛠️ Technology Stack

| Layer | Technology | Key Dependencies |
| :--- | :--- | :--- |
| **Frontend** | React 19 + Vite 8 | `lucide-react`, `react-markdown`, `remark-math`, `rehype-katex`, `katex`, CSS Variables (Emerald/Sky Glassmorphism) |
| **Backend** | Python 3.10+ + FastAPI | `uvicorn`, `sqlalchemy`, `psycopg[binary]`, `google-generativeai`, `pydantic`, `python-dotenv` |
| **Database** | PostgreSQL (Neon) / SQLite | Managed via SQLAlchemy ORM (`pool_pre_ping=True`) with cascade deletion |
| **AI Model** | Google Gemini | `gemini-3.5-flash-lite` with system prompt customization |

---

## 📂 Directory Structure

```text
wise-darwin/
├── backend/
│   ├── venv/                 # Python Virtual Environment
│   ├── database.py           # SQLAlchemy PostgreSQL/SQLite Engine & Models
│   ├── main.py               # FastAPI Endpoints & SSE Streaming Generator
│   ├── requirements.txt      # Backend dependencies
│   ├── test_db.py            # Database integrity unit tests
│   ├── .env                  # API Key Environment variables (create from .env.template)
│   └── .env.template         # Environment template
├── frontend/
│   ├── node_modules/         # React dependencies
│   ├── src/
│   │   ├── assets/
│   │   │   └── AetherChat.svg # Custom emerald-to-sky AetherChat SVG logo
│   │   ├── App.jsx           # Main Chat Interface & Streaming SSE Reader
│   │   ├── index.css         # Emerald-sky glassmorphism dark mode stylesheet
│   │   └── main.jsx          # React entry point
│   ├── index.html            # App entry HTML & AetherChat favicon
│   ├── package.json          # Node dependencies & scripts
│   ├── postcss.config.js     # PostCSS local override
│   ├── vercel.json           # Vercel SPA routing config
│   └── vite.config.js        # Vite configuration
├── render.yaml               # Render backend deployment config
└── README.md                 # Project documentation & setup guide
```

---

## 🗄️ Database Schema

The database (PostgreSQL via `DATABASE_URL` in production, or local SQLite `chatbot.db` in development) consists of two main tables linked via foreign key with `CASCADE` delete:

1. **`chat_sessions`**:
   * `id` (`String`, Primary Key): Unique UUID for each conversation.
   * `title` (`String`): Auto-generated summary title (from first user message).
   * `system_instruction` (`Text`, Nullable): Custom assistant instructions.
   * `created_at` (`DateTime`): Timestamp.

2. **`messages`**:
   * `id` (`Integer`, Primary Key): Auto-incrementing message ID.
   * `session_id` (`String`, Foreign Key): References `chat_sessions.id`.
   * `role` (`String`): `'user'` or `'model'`.
   * `content` (`Text`): Message content / Markdown text.
   * `image_data` (`Text`, Nullable): Base64 image data URL for attached images.
   * `created_at` (`DateTime`): Timestamp.

---

## 🚦 How to Run the Application

### 1. Prerequisites
* **Node.js** (v20.19+ recommended for Vite 8)
* **Python** (v3.10 or higher)
* **Gemini API Key** (Free from [Google AI Studio](https://aistudio.google.com/))

---

### 2. Backend Setup & Launch

1. Open a terminal and navigate to the `backend` folder:
   ```powershell
   cd backend
   ```

2. Create a Python virtual environment and install dependencies:
   ```powershell
   python -m venv venv
   .\venv\Scripts\pip install -r requirements.txt
   ```
   > **Note:** Virtual environments are not relocatable. If an existing `venv` folder was copied/moved from another location or fails with a Python launcher path error, delete and recreate it before installing:
   > ```powershell
   > Remove-Item -Recurse -Force .\venv
   > python -m venv venv
   > .\venv\Scripts\pip install -r requirements.txt
   > ```

3. Create your `.env` configuration file:
   ```powershell
   # Copy template to .env
   cp .env.template .env
   ```
   Open `.env` and insert your Gemini API Key:
   ```ini
   GEMINI_API_KEY=AIzaSyYourActualKeyHere...
   ```

4. Run the FastAPI backend server:
   ```powershell
   .\venv\Scripts\uvicorn main:app --reload
   ```
   *The backend will launch at `http://127.0.0.1:8000`.*

---

### 3. Frontend Setup & Launch

1. Open a **second terminal** window and navigate to the `frontend` folder:
   ```powershell
   cd frontend
   ```

2. Install frontend dependencies (required on first setup or if `node_modules` is missing):
   ```powershell
   npm ci
   ```
   *(If `npm ci` reports a lockfile mismatch, run `npm install` instead.)*

3. Start the Vite development server:
   ```powershell
   npm run dev
   ```

4. Open your browser and go to:
   ```text
   http://localhost:5173
   ```

---

## 🔌 API Endpoints Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Root API welcome message |
| `GET` | `/api/health` | Check backend health & API key configuration |
| `GET` | `/api/sessions` | List all historical chat sessions (ordered by latest) |
| `POST` | `/api/sessions` | Create a new chat session (accepts optional `system_instruction`) |
| `DELETE` | `/api/sessions/{session_id}` | Delete a session and all its stored messages |
| `GET` | `/api/sessions/{session_id}/messages` | Retrieve message history for a specific session |
| `POST` | `/api/sessions/{session_id}/stream` | Stream AI response tokens via Server-Sent Events (SSE) |

---

## ✨ Features Included

* ⚡ **Word-by-Word Response Streaming**: Tokens stream directly to the chat bubble as they generate.
* 🔍 **Sidebar Search & Filtering**: Search bar to instantly filter conversation history by title or keyword.
* 🖼️ **Image Lightbox Modal**: Click any attached message image to view it in a full-screen, centered glassmorphism lightbox popup.
* 📸 **Multi-File Upload & Analysis (Drag-and-Drop)**: Drag-and-drop or attach images, PDFs, and text/code files (`.txt`, `.md`, `.csv`, `.json`, `.py`, `.js`, etc.) for Gemini to analyze in real-time.
* 🤖 **Dynamic Model Selector**: Switch models seamlessly in the header (`gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-flash-latest`).
* 🎭 **Assistant Mode**: 1-click preset switching between specialized assistant roles (*General Assistant, Software Architect, Socratic Tutor, UI/UX Designer, Creative Copywriter*).
* 📥 **Export Conversations**: Download conversations as formatted `.md` Markdown files, `.json` backups, or 1-click transcript copies.
* 🎙️ **Voice Input (Speech-to-Text)**: Speak your prompts into the microphone with live transcription.
* 🔊 **Read Aloud & Voice Selector (Text-to-Speech)**: Listen to any assistant response read aloud at a clear pace, with a header voice character selector and Markdown/LaTeX cleanup.
* 💾 **Persistent Chat Sessions**: Chat history is automatically stored in PostgreSQL (Neon) / SQLite and accessible via the sidebar.
* 🎨 **Emerald-Sky Glassmorphism UI**: Custom dark mode layout styled around the `AetherChat.svg` emerald-to-sky palette (`#10B981` → `#0EA5E9`), with translucent blur cards, glowing highlights, and floating animations.
* 📱 **Responsive Layout & Collapsible Sidebar**: Adapts across desktop, tablet, and mobile screens with desktop sidebar collapse/expand toggles and a mobile slide-out drawer.
* 📝 **Markdown, LaTeX Math & Code Formatting**: Renders Markdown, KaTeX math (`$...$` / `$$...$$`), and syntax-highlighted code blocks with 1-click **Copy** buttons for both code blocks and full assistant responses.
* ⚙️ **Custom Instructions**: Header toggle opening the Custom System Instructions panel so users can define custom assistant rules (e.g., *"Act as a Senior Python Developer"*).
* 🚀 **Starter Cards**: Quick-start prompt cards for new conversations.

---

## ☁️ Production Deployment Architecture

* **Frontend (`frontend/`) → Vercel**
  * Configured with `frontend/vercel.json` for SPA routing.
  * Environment variable: `VITE_API_BASE=https://wise-darwin.onrender.com/api`
* **Backend (`backend/`) → Render**
  * Configured via `render.yaml` (`uvicorn main:app --host 0.0.0.0 --port $PORT`, health check `/api/health`).
  * Environment variables:
    * `GEMINI_API_KEY`: Your Google Gemini API key
    * `CORS_ORIGINS`: `https://aetherchat-praveen.vercel.app`
    * `DATABASE_URL`: Neon PostgreSQL connection string (`postgresql://...`; normalized automatically to `postgresql+psycopg://` in `backend/database.py`)
* **Database → Neon PostgreSQL**
  * Tables (`chat_sessions`, `messages`) are automatically created on startup via `init_db()`.
