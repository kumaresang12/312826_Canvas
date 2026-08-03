"""Transactional recipient-copy pipeline for shared chats and journeys."""
import copy, json, logging, re, uuid
from datetime import datetime, timezone
from collections.abc import AsyncGenerator
from sqlmodel import Session, select
from app.db.engine import engine
from app.db.models import ChatSession, ConversationHistory, Journey, JourneyChatSession, JourneyDraft, JourneyVersion, JourneyStepExecution, Visualization, ChatIngestion, User, ProjectTeamMember
from app.services.ih_service import clone_ih_journey
from app.helpers.notification_helper import fire_session_shared

logger = logging.getLogger(__name__)

def _event(event: str, **data: object) -> str:
    return f"data: {json.dumps({'type': event, 'metadata': data}, default=str)}\n\n"

def _rewrite_workflow(value, old, new):
    if isinstance(value, str): return value.replace(old, new)
    if isinstance(value, list): return [_rewrite_workflow(v, old, new) for v in value]
    if isinstance(value, dict): return {k:_rewrite_workflow(v, old, new) for k,v in value.items()}
    return value

def _remap_flow(flow):
    data=copy.deepcopy(flow); ids={}
    def walk(v):
        if isinstance(v,dict):
            for k,x in list(v.items()):
                if k=='id' and isinstance(x,str):
                    try: uuid.UUID(x); ids[x]=str(uuid.uuid4()); v[k]=ids[x]
                    except ValueError: pass
                else: walk(x)
        elif isinstance(v,list):
            for x in v: walk(x)
    walk(data)
    def refs(v,k=None):
        if isinstance(v,dict): return {a:refs(b,a) for a,b in v.items() if a.lower() not in {'assignee','assignees','collaborators','review_comments'}}
        if isinstance(v,list): return [refs(x) for x in v]
        return ids.get(v,v) if k and (k=='id' or k.endswith('_id')) else v
    return refs(data),ids

def _resolve_source(session, chat_id, tenant, sender):
    chat=session.get(ChatSession,uuid.UUID(chat_id))
    if not chat or chat.tenant_id!=tenant or chat.user_id!=sender: raise ValueError('Chat session not found')
    link=session.exec(select(JourneyChatSession).where(JourneyChatSession.chat_id==chat.chat_id,JourneyChatSession.user_id==sender)).first()
    journey=session.get(Journey,link.journey_id) if link else None
    version=session.get(JourneyVersion,journey.active_version_id) if journey and journey.active_version_id else None
    draft=None
    if journey and journey.active_version_id:
        draft=session.exec(select(JourneyDraft).where(JourneyDraft.journey_id==journey.journey_id,JourneyDraft.version_id==journey.active_version_id).order_by(JourneyDraft.is_draft.desc(),JourneyDraft.updated_at.desc())).first()
    if not draft and version and version.draft_id: draft=session.get(JourneyDraft,version.draft_id)
    if not draft and journey: draft=session.exec(select(JourneyDraft).where(JourneyDraft.journey_id==journey.journey_id).order_by(JourneyDraft.is_latest.desc(),JourneyDraft.updated_at.desc())).first()
    return chat,journey,version,draft

async def stream_session_share(chat_id:str, tenant:str, sender:str, recipient_ids:list[str], access_token:str)->AsyncGenerator[str,None]:
    with Session(engine) as s:
        chat,journey,version,draft=_resolve_source(s,chat_id,tenant,sender)
        allowed=set()
        if chat.project_id:
            allowed={x.user_id for x in s.exec(select(ProjectTeamMember).where(ProjectTeamMember.project_id==chat.project_id)).all()}
        else: allowed={x.user_id for x in s.exec(select(User).where(User.tenant_id==tenant)).all()}
        recipients=[x for x in dict.fromkeys(recipient_ids) if x!=sender and x in allowed]
        if len(recipients)!=len(set(recipient_ids)-{sender}): raise ValueError('One or more recipients are not eligible for this chat')
        messages=s.exec(select(ConversationHistory).where(ConversationHistory.chat_id==chat.chat_id,ConversationHistory.is_deleted==False).order_by(ConversationHistory.msg_seq,ConversationHistory.created_at)).all()
        if version:
            lineage=set(); v=version
            while v: lineage.add(v.journey_version_id); v=s.get(JourneyVersion,v.parent_version_id) if v.parent_version_id else None
            messages=[m for m in messages if m.version_id is None or m.version_id in lineage]
        visuals=s.exec(select(Visualization).where(Visualization.message_id.in_([m.message_id for m in messages]))).all() if messages else []
        runs=s.exec(select(JourneyStepExecution).where(JourneyStepExecution.journey_id==journey.journey_id)).all() if journey else []
        ingestions=s.exec(select(ChatIngestion).where(ChatIngestion.chat_id==chat.chat_id)).all()
    yield _event('snapshot_started', recipients=len(recipients), has_journey=bool(journey), active_version_id=str(journey.active_version_id) if journey and journey.active_version_id else None)
    for recipient in recipients:
        stage='ih_workflow_cloned'
        try:
            workflow=await clone_ih_journey(draft.ih_workflow_id,access_token,tenant) if draft and draft.ih_workflow_id else None
            yield _event(stage, recipient_user_id=recipient)
            with Session(engine) as s:
                now=datetime.now(timezone.utc); newchat=ChatSession(tenant_id=tenant,user_id=recipient,title=chat.title,status=chat.status,type='shared',created_from='shared',project_id=chat.project_id,created_at=now,last_activity_at=now); s.add(newchat);s.flush()
                newjourney=None; idmap={}
                if journey and draft:
                    flow,idmap=_remap_flow(draft.flow_json or {})
                    newjourney=Journey(project_id=journey.project_id,tenant_id=tenant,type=journey.type,no_execute=journey.no_execute,source_type=journey.source_type,status=journey.status,summary=journey.summary,repo_config=journey.repo_config,external_ref=journey.external_ref,shared_by=sender,shared_at=now,created_at=journey.created_at,updated_at=now);s.add(newjourney);s.flush()
                    s.add(JourneyDraft(journey_id=newjourney.journey_id,project_id=journey.project_id,flow_json=flow,flow_metadata=draft.flow_metadata or {},execution_payload=draft.execution_payload or {},ih_workflow_id=workflow,version=draft.version,status=draft.status,is_auto_save=draft.is_auto_save,is_latest=True,created_by=recipient,created_at=now,is_draft=False,version_tag=None))
                    s.add(JourneyChatSession(journey_id=newjourney.journey_id,project_id=journey.project_id,tenant_id=tenant,user_id=recipient,chat_id=newchat.chat_id,status='LINKED',created_at=now,last_activity_at=now))
                    for run in runs:
                        mapped=idmap.get(str(run.step_id),str(run.step_id));s.add(JourneyStepExecution(journey_id=newjourney.journey_id,step_id=uuid.UUID(mapped),status=run.status,execution_started_at=run.execution_started_at,execution_ended_at=run.execution_ended_at,updated_at=run.updated_at,step_metadata=run.step_metadata))
                oldworkflow=draft.ih_workflow_id if draft else None; message_map={}
                for m in messages:
                    n=ConversationHistory(chat_id=newchat.chat_id,project_id=chat.project_id,tenant_id=tenant,user_id=recipient,role=m.role,content=_rewrite_workflow(m.content,oldworkflow,workflow) if oldworkflow and workflow else m.content,raw_content=_rewrite_workflow(m.raw_content,oldworkflow,workflow) if oldworkflow and workflow else m.raw_content,type=m.type,mode=m.mode,source=m.source,system_event=_rewrite_workflow(m.system_event,oldworkflow,workflow) if oldworkflow and workflow else m.system_event,model_used=m.model_used,token_count=m.token_count,minio_bucket_name=m.minio_bucket_name,document_path=m.document_path,mcp_ui=m.mcp_ui,chain_of_thought=m.chain_of_thought,time_taken_ms=m.time_taken_ms,created_at=m.created_at,msg_seq=m.msg_seq);s.add(n);s.flush();message_map[m.message_id]=n.message_id
                for i in ingestions:s.add(ChatIngestion(chat_id=newchat.chat_id,tenant_id=tenant,ingestion_id=i.ingestion_id,filenames=i.filenames,minio_document_path=i.minio_document_path,presigned_urls=[],minio_bucket_name=i.minio_bucket_name,created_at=i.created_at))
                for v in visuals:s.add(Visualization(message_id=message_map.get(v.message_id),journey_id=newjourney.journey_id if newjourney else None,step_id=uuid.UUID(idmap[str(v.step_id)]) if v.step_id and str(v.step_id) in idmap else v.step_id,doc_id=v.doc_id,visualization_type=v.visualization_type,version=v.version,data=v.data,raw_output=v.raw_output,created_at=v.created_at))
                s.commit()
            fire_session_shared(tenant_id=tenant,recipient_user_id=recipient,sender_user_id=sender,chat_id=str(newchat.chat_id),title=chat.title or 'Shared session',access_token=access_token)
            yield _event('completed', recipient_user_id=recipient,chat_id=str(newchat.chat_id),journey_id=str(newjourney.journey_id) if newjourney else None)
        except Exception as exc:
            logger.exception('Share failed for recipient=%s',recipient)
            yield _event('failed', recipient_user_id=recipient,stage=stage,detail=str(exc))
