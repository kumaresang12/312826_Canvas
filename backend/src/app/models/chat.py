from pydantic import BaseModel


class ChatSessionRequest(BaseModel):
    user_id: str | None = None


class ChatSessionResponse(BaseModel):
    session_id: str | None = None
