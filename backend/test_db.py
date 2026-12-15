from database import init_db, SessionLocal, ChatSession, Message
import uuid

def test_database_flow():
    print("Initializing test database...")
    init_db()
    
    db = SessionLocal()
    try:
        # 1. Create a session
        session_id = uuid.uuid4().hex
        session = ChatSession(
            id=session_id,
            title="Test Chat",
            system_instruction="You are a helpful assistant."
        )
        db.add(session)
        db.commit()
        print(f"[OK] Created test session with ID: {session_id}")
        
        # 2. Add messages
        msg1 = Message(
            session_id=session_id,
            role="user",
            content="Hello chatbot!"
        )
        msg2 = Message(
            session_id=session_id,
            role="model",
            content="Hello! How can I help you today?"
        )
        db.add(msg1)
        db.add(msg2)
        db.commit()
        print("[OK] Created user and model messages")
        
        # 3. Retrieve and verify
        db.refresh(session)
        assert len(session.messages) == 2, "Expected 2 messages in session"
        assert session.messages[0].role == "user", "First message should be from user"
        assert session.messages[1].role == "model", "Second message should be from model"
        print("[OK] Verified message counts and roles successfully")
        
        # 4. Cleanup/Delete and verify cascade delete
        db.delete(session)
        db.commit()
        
        remaining_messages = db.query(Message).filter(Message.session_id == session_id).all()
        assert len(remaining_messages) == 0, "Messages should be cascade deleted"
        print("[OK] Verified cascade deletion of messages works correctly")
        print("\nAll database tests passed successfully!")
        
    except Exception as e:
        print(f"[ERROR] Test failed: {e}")
        raise e
    finally:
        db.close()

if __name__ == "__main__":
    test_database_flow()
