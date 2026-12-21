import os
import json
import uuid
import base64
from urllib.parse import unquote
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session
from dotenv import load_dotenv
import google.generativeai as genai

# Load environment variables before importing modules that read os.getenv()
load_dotenv()

from database import init_db, get_db, User, ChatSession, Message
from auth import (
    hash_password,
    verify_password,
    create_access_token,
    serialize_user,
    get_current_user,
)

PLACEHOLDER_API_KEYS = {"", "your_gemini_api_key_here"}
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


def get_configured_api_key() -> Optional[str]:
    load_dotenv(override=True)
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if key in PLACEHOLDER_API_KEYS:
        return None
    return key


# Initialize database
init_db()

app = FastAPI(title="AI Chatbot Backend")

# Configure CORS from CORS_ORIGINS env var (comma-separated) or allow all in local dev
raw_cors_origins = os.getenv("CORS_ORIGINS", "*")
cors_origins = [origin.strip() for origin in raw_cors_origins.split(",") if origin.strip()]
allow_all_origins = cors_origins == ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=not allow_all_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Pydantic Schemas
class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str

class LoginRequest(BaseModel):
    email: str
    password: str

class SessionCreate(BaseModel):
    title: Optional[str] = "New Conversation"
    system_instruction: Optional[str] = None

class SessionResponse(BaseModel):
    id: str
    title: str
    system_instruction: Optional[str]
    created_at: str

    class Config:
        from_attributes = True

TEXT_ATTACHMENT_MIME_TYPES = {
    "application/json",
    "application/xml",
    "application/javascript",
    "application/x-javascript",
    "application/x-sh",
    "application/sql",
    "application/x-yaml",
}


class ImagePayload(BaseModel):
    mime_type: str
    data: str # Base64 string or data URL
    file_name: Optional[str] = None

class MessagePrompt(BaseModel):
    prompt: str
    model_name: Optional[str] = DEFAULT_GEMINI_MODEL
    image: Optional[ImagePayload] = None

class GuestHistoryMessage(BaseModel):
    role: str
    content: str

class GuestMessagePrompt(BaseModel):
    prompt: str
    model_name: Optional[str] = DEFAULT_GEMINI_MODEL
    system_instruction: Optional[str] = None
    history: list[GuestHistoryMessage] = []

@app.get("/")
def read_root():
    return {
        "message": "AetherChat Backend API is running successfully!",
        "health_check": "/api/health",
        "interactive_docs": "/docs"
    }

@app.get("/api/health")
def health_check():
    return {"status": "ok", "api_key_configured": bool(get_configured_api_key())}

# Auth Endpoints
@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)):
    name = (payload.name or "").strip()
    email = (payload.email or "").strip().lower()
    password = payload.password or ""

    if not name:
        raise HTTPException(status_code=400, detail="Name is required.")
    if not email or "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        id=uuid.uuid4().hex,
        email=email,
        name=name,
        password_hash=hash_password(password),
        auth_provider="local",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }

@app.post("/api/auth/login")
def login_user(payload: LoginRequest, db: Session = Depends(get_db)):
    email = (payload.email or "").strip().lower()
    password = payload.password or ""

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.password_hash:
        raise HTTPException(
            status_code=401,
            detail="This account uses external sign-in. Please continue with your linked provider.",
        )
    if not verify_password(password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(user.id, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }

@app.get("/api/auth/me")
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)

# User-Scoped Session & Chat Endpoints
@app.post("/api/sessions")
def create_session(
    session_data: SessionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session_id = uuid.uuid4().hex
    db_session = ChatSession(
        id=session_id,
        user_id=current_user.id,
        title=session_data.title,
        system_instruction=session_data.system_instruction
    )
    db.add(db_session)
    db.commit()
    db.refresh(db_session)
    return {
        "id": db_session.id,
        "title": db_session.title,
        "system_instruction": db_session.system_instruction,
        "created_at": db_session.created_at.isoformat()
    }

@app.get("/api/sessions")
def list_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sessions = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == current_user.id)
        .order_by(ChatSession.created_at.desc())
        .all()
    )
    return [
        {
            "id": s.id,
            "title": s.title,
            "system_instruction": s.system_instruction,
            "created_at": s.created_at.isoformat()
        } for s in sessions
    ]

@app.delete("/api/sessions/{session_id}")
def delete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    db.delete(session)
    db.commit()
    return {"status": "success", "message": "Session deleted"}

@app.get("/api/sessions/{session_id}/messages")
def get_messages(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    messages = db.query(Message).filter(Message.session_id == session_id).order_by(Message.created_at.asc()).all()
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "image_data": m.image_data,
            "created_at": m.created_at.isoformat()
        } for m in messages
    ]

@app.post("/api/sessions/{session_id}/stream")
def stream_chat(
    session_id: str,
    payload: MessagePrompt,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Verify session exists and belongs to the authenticated user
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Save the user's message to database
    img_data_str = None
    if payload.image and payload.image.data:
        img_data_str = payload.image.data

    user_message = Message(
        session_id=session_id,
        role="user",
        content=payload.prompt,
        image_data=img_data_str
    )
    db.add(user_message)
    
    # If the session still has the default title, update it based on the first message
    if session.title == "New Conversation":
        # Summarize title (first 30 characters or so)
        new_title = payload.prompt[:30] + "..." if len(payload.prompt) > 30 else payload.prompt
        session.title = new_title
        
    db.commit()

    # Get history for the Gemini API call
    db_messages = db.query(Message).filter(Message.session_id == session_id).order_by(Message.created_at.asc()).all()
    
    # Build history in Gemini API format
    # Note: exclude the last message we just added since we'll send it as the prompt
    history = []
    for msg in db_messages[:-1]:
        history.append({
            "role": "user" if msg.role == "user" else "model",
            "parts": [msg.content]
        })

    def response_generator():
        # Check API key configuration on each request
        current_api_key = get_configured_api_key()
        if not current_api_key:
            yield f"data: {json.dumps({'error': 'Gemini API key is not configured. Please add your GEMINI_API_KEY in backend/.env and try again.'})}\n\n"
            return
        
        try:
            genai.configure(api_key=current_api_key)
            # Create a generative model with selected model name
            chosen_model = payload.model_name or DEFAULT_GEMINI_MODEL
            model_kwargs = {"model_name": chosen_model}
            if session.system_instruction:
                model_kwargs["system_instruction"] = session.system_instruction
            
            model = genai.GenerativeModel(**model_kwargs)
            chat = model.start_chat(history=history)
            # Build payload content parts (supports prompt + optional image, PDF, or text/code attachment)
            send_content = []
            if payload.image and payload.image.data:
                try:
                    raw_data = payload.image.data
                    header = ""
                    raw_b64 = raw_data
                    if "," in raw_data:
                        header, raw_b64 = raw_data.split(",", 1)

                    file_bytes = base64.b64decode(raw_b64)
                    mime_type = (payload.image.mime_type or "").split(";", 1)[0].strip().lower()
                    file_name = payload.image.file_name
                    if not file_name and ";name=" in header:
                        encoded_name = header.split(";name=", 1)[1].split(";", 1)[0]
                        file_name = unquote(encoded_name)

                    if mime_type.startswith("text/") or mime_type in TEXT_ATTACHMENT_MIME_TYPES:
                        decoded_text = file_bytes.decode("utf-8", errors="replace")
                        label = file_name or mime_type
                        send_content.append(f"Attached file ({label}):\n```\n{decoded_text}\n```")
                    else:
                        send_content.append({
                            "mime_type": mime_type or "application/octet-stream",
                            "data": file_bytes
                        })
                except Exception as attach_err:
                    print(f"Error decoding attachment data: {attach_err}")
            
            send_content.append(payload.prompt)

            # Send message and stream the response
            response = chat.send_message(send_content, stream=True)
            
            full_response_text = ""
            for chunk in response:
                chunk_text = getattr(chunk, "text", "") or ""
                if chunk_text:
                    full_response_text += chunk_text
                    yield f"data: {json.dumps({'text': chunk_text})}\n\n"
            
            # After streaming is complete, save the model's message in a separate DB session
            # using a new DB context to avoid thread issues in generators
            if full_response_text:
                save_model_response(session_id, full_response_text)
            
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(response_generator(), media_type="text/event-stream")

@app.post("/api/guest/stream")
def guest_stream_chat(payload: GuestMessagePrompt):
    """Temporary guest-mode chat endpoint: no DB persistence and no file attachments."""
    prompt = (payload.prompt or "").strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty.")

    # Build bounded in-memory history in Gemini format
    history = []
    for msg in payload.history[-20:]:
        if msg.role in ("user", "model") and (msg.content or "").strip():
            history.append({
                "role": msg.role,
                "parts": [msg.content],
            })

    def response_generator():
        current_api_key = get_configured_api_key()
        if not current_api_key:
            yield f"data: {json.dumps({'error': 'Gemini API key is not configured. Please add your GEMINI_API_KEY in backend/.env and try again.'})}\n\n"
            return

        try:
            genai.configure(api_key=current_api_key)
            chosen_model = payload.model_name or DEFAULT_GEMINI_MODEL
            model_kwargs = {"model_name": chosen_model}
            if payload.system_instruction:
                model_kwargs["system_instruction"] = payload.system_instruction

            model = genai.GenerativeModel(**model_kwargs)
            chat = model.start_chat(history=history)
            response = chat.send_message([prompt], stream=True)

            for chunk in response:
                chunk_text = getattr(chunk, "text", "") or ""
                if chunk_text:
                    yield f"data: {json.dumps({'text': chunk_text})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(response_generator(), media_type="text/event-stream")

def save_model_response(session_id: str, content: str):
    from database import SessionLocal, Message
    db = SessionLocal()
    try:
        model_message = Message(
            session_id=session_id,
            role="model",
            content=content
        )
        db.add(model_message)
        db.commit()
    except Exception as e:
        print(f"Error saving model response: {e}")
    finally:
        db.close()
