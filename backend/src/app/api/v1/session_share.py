from fastapi import APIRouter,Depends,HTTPException
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials,HTTPBearer
from app.core.security import extract_tenant_and_user
from app.models.session_share import SessionShareRequest
from app.services.session_share_service import stream_session_share
router=APIRouter(); security=HTTPBearer()
@router.post('/chat-sessions/{chat_id}/share/stream')
async def share(chat_id:str,payload:SessionShareRequest,credentials:HTTPAuthorizationCredentials=Depends(security)):
    tenant,user=extract_tenant_and_user(credentials)
    if not user: raise HTTPException(401,'user_id not found in token')
    return StreamingResponse(
        stream_session_share(
            chat_id,
            tenant,
            user,
            payload.recipient_user_ids,
            credentials.credentials,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
