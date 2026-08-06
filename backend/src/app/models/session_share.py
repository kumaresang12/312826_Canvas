from pydantic import BaseModel, Field

class SessionShareRequest(BaseModel):
    recipient_user_ids: list[str] = Field(min_length=1, max_length=50)
