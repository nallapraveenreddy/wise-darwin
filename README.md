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
flowchart TD
    A["App Loads (React / Vite)"] --> B{"Token in localStorage?"}
    B -- No --> C["AuthScreen: Sign In / Create Account / Continue without account"]
    B -- Yes --> D["GET /api/auth/me (Bearer JWT)"]
    D -- "401 / Expired" --> E["Clear token, hide guest option, show Login + expired notice"]
    D -- "200 OK" --> F["Signed-In Workspace"]
    C -- "Sign In / Register" --> F
    C -- "Continue without account" --> G["Guest Mode (In-memory, temporary)"]

    F --> H["GET /api/sessions (user-scoped)"]
    H --> I["Send Prompt / Drop Image, PDF, or Text/Code"]
    I --> J["POST /api/sessions (if new) -> POST /api/sessions/{id}/stream"]
    J --> K["FastAPI verifies JWT + owner, calls Gemini stream=True"]
    K --> L["SSE chunks -> Markdown + KaTeX + Code blocks"]
    L --> M["Save complete reply to PostgreSQL / SQLite"]

    G --> N["Send Prompt (uploads blocked)"]
    N --> O["POST /api/guest/stream (bounded history, no DB writes)"]
    O --> P["SSE chunks -> Markdown + KaTeX + Code blocks"]
```

### Signed-In vs Guest Mode

| Feature | Signed-In User | Guest Mode (`Continue without account`) |
| :--- | :--- | :--- |
| **Chat Storage** | Saved in PostgreSQL (Neon) / SQLite per `user_id` | Temporary React memory only (cleared on refresh) |
| **Streaming Endpoint** | `POST /api/sessions/{id}/stream` (JWT required) | `POST /api/guest/stream` (no DB writes) |
| **File Attachments** | Images, PDFs, text/code (up to 15 MB) | Blocked — prompts user to sign in |
| **Sidebar Footer** | User avatar, name, email, **Sign out** | Full-width **Sign In / Login** button |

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
│   ├── auth.py               # PBKDF2 password hashing, HS256 JWT tokens & auth dependency
│   ├── database.py           # SQLAlchemy PostgreSQL/SQLite Engine, Models & safe migrations
│   ├── main.py               # FastAPI Endpoints, Auth & SSE Streaming Generator
│   ├── requirements.txt      # Backend dependencies
│   ├── test_db.py            # Database integrity unit tests
│   ├── .env                  # Environment variables (create from .env.template)
│   └── .env.template         # Environment template
├── frontend/
│   ├── node_modules/         # React dependencies
│   ├── src/
│   │   ├── assets/
│   │   │   └── AetherChat.svg # Custom emerald-to-sky AetherChat SVG logo
│   │   ├── components/
│   │   │   └── AuthScreen.jsx # Sign In / Create Account / Continue without account screen
│   │   ├── App.jsx           # Main Chat Interface, Auth Sync & Streaming SSE Reader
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

The database (PostgreSQL via `DATABASE_URL` in production, or local SQLite `chatbot.db` in development) consists of three tables with cascade delete relationships:

1. **`users`**:
   * `id` (`String`, Primary Key): Unique UUID for each user.
   * `email` (`String`, Unique): Lowercase user email address.
   * `name` (`String`): Display name.
   * `password_hash` (`String`, Nullable): PBKDF2-SHA256 salted hash (`NULL` for future OAuth users).
   * `auth_provider` (`String`): `'local'` (ready for `'google'` OAuth later).
   * `google_sub` (`String`, Unique, Nullable): Reserved for future Google Sign-In linking.
   * `created_at` (`DateTime`): Timestamp.

2. **`chat_sessions`**:
   * `id` (`String`, Primary Key): Unique UUID for each conversation.
   * `user_id` (`String`, Foreign Key, Nullable): References `users.id` (automatically added via safe migration for existing DBs).
   * `title` (`String`): Auto-generated summary title (from first user message).
   * `system_instruction` (`Text`, Nullable): Custom assistant instructions.
   * `created_at` (`DateTime`): Timestamp.

3. **`messages`**:
   * `id` (`Integer`, Primary Key): Auto-incrementing message ID.
   * `session_id` (`String`, Foreign Key): References `chat_sessions.id`.
   * `role` (`String`): `'user'` or `'model'`.
   * `content` (`Text`): Message content / Markdown text.
   * `image_data` (`Text`, Nullable): Base64 data URL for attached images, PDFs, or text/code files (with `;name=` metadata for non-images).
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
   Open `.env` and insert your Gemini API Key and a JWT secret:
   ```ini
   GEMINI_API_KEY=AIzaSyYourActualKeyHere...
   JWT_SECRET=your_long_random_secret_here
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
| `POST` | `/api/auth/register` | Register a new user account and return a JWT token |
| `POST` | `/api/auth/login` | Authenticate with email/password and return a JWT token |
| `GET` | `/api/auth/me` | Return the currently authenticated user profile |
| `GET` | `/api/sessions` | List the signed-in user's chat sessions (ordered by latest) |
| `POST` | `/api/sessions` | Create a new chat session for the signed-in user |
| `DELETE` | `/api/sessions/{session_id}` | Delete a session owned by the signed-in user |
| `GET` | `/api/sessions/{session_id}/messages` | Retrieve message history for a user-owned session |
| `POST` | `/api/sessions/{session_id}/stream` | Stream AI response tokens via SSE for a user-owned session |
| `POST` | `/api/guest/stream` | Temporary guest-mode SSE chat (no DB persistence, no attachments) |

---

## ✨ Features Included

* 🔐 **User Accounts, Guest Mode & Isolated Sessions**: Email/password registration, sign-in, and sign-out with PBKDF2-SHA256 hashed passwords and HS256 JWT tokens (with same-tab and cross-tab `localStorage` removal sync; schema ready for future Google OAuth). New visitors can click **Continue without account** for temporary, unsaved chats (attachments require sign-in; expired tokens return to the login screen; sidebar shows **Sign In / Login** in guest mode).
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
    * `JWT_SECRET`: Secret used to sign login JWT tokens
    * `CORS_ORIGINS`: `https://aetherchat-praveen.vercel.app`
    * `DATABASE_URL`: Neon PostgreSQL connection string (`postgresql://...`; normalized automatically to `postgresql+psycopg://` in `backend/database.py`)
* **Database → Neon PostgreSQL**
  * Tables (`users`, `chat_sessions`, `messages`) are automatically created on startup via `init_db()` (and existing `chat_sessions` tables are migrated safely to add `user_id`).
