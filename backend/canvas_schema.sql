--
-- PostgreSQL database dump
--

\restrict 09hrr7MxRdrISqBz2AFUEmEFJf6hIelin8Ha7XprR5Ubqd2lR2cWraNv4RX8QeM

-- Dumped from database version 15.17
-- Dumped by pg_dump version 15.17

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


--
-- Name: audit_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_events (
    id uuid NOT NULL,
    event_type character varying(100) NOT NULL,
    event_version character varying(10) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    user_id character varying(255),
    resource_type character varying(50) NOT NULL,
    resource_id character varying(255) NOT NULL,
    project_id uuid,
    journey_id uuid,
    step_id uuid,
    event_data jsonb DEFAULT '{}'::jsonb NOT NULL,
    occurred_at timestamp with time zone NOT NULL,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    classification character varying(50) NOT NULL,
    trace_id character varying(64),
    request_id character varying(64)
);


--
-- Name: block; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.block (
    block_id uuid NOT NULL,
    project_id uuid NOT NULL,
    type character varying(100),
    content jsonb,
    "position" integer,
    author_id character varying(255),
    created_at timestamp with time zone,
    updated_at timestamp with time zone
);


--
-- Name: chat_session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chat_session (
    chat_id uuid NOT NULL,
    project_id uuid,
    tenant_id character varying NOT NULL,
    user_id character varying(255) NOT NULL,
    title character varying(255),
    status character varying(50) NOT NULL,
    memory_id uuid,
    created_at timestamp with time zone,
    last_activity_at timestamp with time zone,
    is_deleted boolean DEFAULT false NOT NULL,
    deleted_at timestamp with time zone
);


--
-- Name: conversation_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.conversation_history (
    message_id uuid NOT NULL,
    chat_id uuid NOT NULL,
    project_id uuid,
    tenant_id character varying NOT NULL,
    user_id character varying(255) NOT NULL,
    role character varying(50) NOT NULL,
    content character varying NOT NULL,
    raw_content character varying,
    type character varying(50) NOT NULL,
    source character varying(50),
    system_event jsonb,
    model_used character varying(100),
    token_count integer,
    minio_bucket_name character varying(255),
    document_path character varying(1024),
    mcp_ui text,
    chain_of_thought jsonb,
    time_taken_ms integer,
    created_at timestamp with time zone,
    is_deleted boolean DEFAULT false NOT NULL,
    deleted_at timestamp with time zone
);


--
-- Name: favorite; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.favorite (
    id uuid NOT NULL,
    tenant_id character varying(255) NOT NULL,
    user_id character varying(255) NOT NULL,
    entity_type character varying(20) NOT NULL,
    project_id uuid,
    chat_session_id uuid,
    agent_id uuid,
    tool_id uuid,
    favorite_created_at timestamp with time zone DEFAULT now(),
    entity_created_at timestamp with time zone,
    entity_updated_at timestamp with time zone,
    CONSTRAINT ck_favorite_entity_reference CHECK (((((entity_type)::text = 'project'::text) AND (project_id IS NOT NULL) AND (chat_session_id IS NULL) AND (agent_id IS NULL) AND (tool_id IS NULL)) OR (((entity_type)::text = 'chat_session'::text) AND (chat_session_id IS NOT NULL) AND (project_id IS NULL) AND (agent_id IS NULL) AND (tool_id IS NULL)) OR (((entity_type)::text = 'agent'::text) AND (agent_id IS NOT NULL) AND (project_id IS NULL) AND (chat_session_id IS NULL) AND (tool_id IS NULL)) OR (((entity_type)::text = 'tool'::text) AND (tool_id IS NOT NULL) AND (project_id IS NULL) AND (chat_session_id IS NULL) AND (agent_id IS NULL))))
);


--
-- Name: journey; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.journey (
    journey_id uuid NOT NULL,
    project_id uuid,
    tenant_id character varying(255),
    status character varying NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone,
    CONSTRAINT journey_status_check CHECK (((status)::text = ANY ((ARRAY['DRAFT'::character varying, 'PUBLISHED'::character varying, 'ARCHIVED'::character varying, 'execution_started'::character varying, 'execution_completed'::character varying, 'execution_failed'::character varying])::text[])))
);


--
-- Name: journey_chat_session; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.journey_chat_session (
    id uuid NOT NULL,
    journey_id uuid NOT NULL,
    project_id uuid,
    tenant_id character varying(255),
    user_id character varying(255) NOT NULL,
    chat_id uuid NOT NULL,
    status character varying(50) NOT NULL,
    created_at timestamp with time zone,
    last_activity_at timestamp with time zone
);


--
-- Name: journey_draft; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.journey_draft (
    draft_id uuid NOT NULL,
    journey_id uuid NOT NULL,
    project_id uuid,
    flow_json jsonb DEFAULT '{}'::jsonb NOT NULL,
    flow_metadata jsonb DEFAULT '{}'::jsonb,
    version integer DEFAULT 1 NOT NULL,
    status character varying DEFAULT 'ACTIVE'::character varying,
    is_auto_save boolean DEFAULT true NOT NULL,
    locked_by character varying,
    lock_expires_at timestamp without time zone,
    updated_at timestamp without time zone DEFAULT now()
);


--
-- Name: journey_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.journey_version (
    journey_version_id uuid NOT NULL,
    journey_id uuid NOT NULL,
    version_number integer NOT NULL,
    snapshot_json jsonb NOT NULL,
    parent_version_id uuid,
    tenant_id character varying(255),
    created_by character varying(255),
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: llm_action; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.llm_action (
    action_id uuid NOT NULL,
    project_id uuid,
    tenant_id character varying NOT NULL,
    user_id character varying(255) NOT NULL,
    action_type character varying(100),
    status character varying(50),
    diff_preview jsonb,
    raw_output jsonb,
    token_count integer,
    model_used character varying(100),
    created_at timestamp with time zone,
    applied_at timestamp with time zone
);


--
-- Name: project; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project (
    project_id uuid NOT NULL,
    tenant_id character varying(255) NOT NULL,
    user_id character varying(255),
    created_by character varying(255),
    chat_session_id uuid,
    title character varying(100) NOT NULL,
    status character varying DEFAULT 'Draft'::character varying NOT NULL,
    project_type character varying,
    client character varying,
    industry jsonb,
    team_members jsonb,
    context jsonb,
    models jsonb,
    agent_selection_policy character varying,
    attachments jsonb,
    description character varying,
    project_start_date timestamp without time zone,
    project_end_date timestamp without time zone,
    em_project_id character varying NOT NULL,
    ingestion_id character varying,
    classification character varying,
    current_version integer DEFAULT 0 NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp with time zone,
    is_deleted boolean DEFAULT false NOT NULL,
    deleted_at timestamp without time zone
);


--
-- Name: project_context; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_context (
    context_id uuid NOT NULL,
    project_id uuid NOT NULL,
    context_title character varying NOT NULL,
    context_description character varying,
    status character varying,
    ingestion_id character varying,
    attachments jsonb,
    created_at timestamp with time zone,
    updated_at timestamp with time zone
);


--
-- Name: project_team_member; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_team_member (
    team_member_id uuid NOT NULL,
    tenant_id character varying(255) NOT NULL,
    project_id uuid NOT NULL,
    user_id character varying(255) NOT NULL,
    role character varying(100) NOT NULL,
    created_at timestamp with time zone
);


--
-- Name: project_version; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_version (
    version_id uuid NOT NULL,
    project_id uuid NOT NULL,
    version_number integer NOT NULL,
    blocks_snapshot jsonb,
    change_summary jsonb,
    author_id character varying(255),
    created_at timestamp with time zone
);


--
-- Name: tenant; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tenant (
    tenant_id character varying(255) NOT NULL,
    name character varying(255),
    region character varying
);


--
-- Name: user; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."user" (
    user_id character varying(255) NOT NULL,
    tenant_id character varying(255) NOT NULL,
    name character varying(255),
    email character varying(255),
    preferred_username character varying(255),
    given_name character varying(255),
    family_name character varying(255),
    roles jsonb,
    email_verified boolean NOT NULL,
    region character varying(50),
    display_name character varying(255),
    created_at timestamp with time zone,
    updated_at timestamp with time zone
);


--
-- Name: visualization; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.visualization (
    visualization_id uuid NOT NULL,
    message_id uuid,
    journey_id uuid,
    step_id uuid,
    visualization_type character varying(50) NOT NULL,
    data jsonb NOT NULL,
    raw_output jsonb NOT NULL,
    created_at timestamp with time zone
);


--
-- Name: worklist_task; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.worklist_task (
    task_id uuid NOT NULL,
    tenant_id character varying(255) NOT NULL,
    assignee_user_id character varying(255) NOT NULL,
    project_id uuid,
    journey_id uuid,
    step_id character varying(255),
    chat_id uuid,
    phase_id character varying(255),
    phase_name character varying(255),
    project_name character varying(255),
    client_name character varying(255),
    step_name character varying(255),
    message character varying(2000),
    task_type character varying(32) NOT NULL,
    status character varying(32) NOT NULL,
    due_date timestamp with time zone,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    completed_at timestamp with time zone,
    is_valid boolean DEFAULT true NOT NULL,
    is_deleted boolean DEFAULT false NOT NULL,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ck_worklist_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'completed'::character varying])::text[]))),
    CONSTRAINT ck_worklist_task_type CHECK (((task_type)::text = ANY ((ARRAY['Review'::character varying, 'Approve'::character varying, 'Provide Input'::character varying])::text[])))
);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: audit_events audit_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_pkey PRIMARY KEY (id);


--
-- Name: block block_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.block
    ADD CONSTRAINT block_pkey PRIMARY KEY (block_id);


--
-- Name: chat_session chat_session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_session
    ADD CONSTRAINT chat_session_pkey PRIMARY KEY (chat_id);


--
-- Name: conversation_history conversation_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_history
    ADD CONSTRAINT conversation_history_pkey PRIMARY KEY (message_id);


--
-- Name: favorite favorite_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.favorite
    ADD CONSTRAINT favorite_pkey PRIMARY KEY (id);


--
-- Name: journey_chat_session journey_chat_session_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_chat_session
    ADD CONSTRAINT journey_chat_session_pkey PRIMARY KEY (id);


--
-- Name: journey_draft journey_draft_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_draft
    ADD CONSTRAINT journey_draft_pkey PRIMARY KEY (draft_id);


--
-- Name: journey journey_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey
    ADD CONSTRAINT journey_pkey PRIMARY KEY (journey_id);


--
-- Name: journey_version journey_version_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_version
    ADD CONSTRAINT journey_version_pkey PRIMARY KEY (journey_version_id);


--
-- Name: llm_action llm_action_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_action
    ADD CONSTRAINT llm_action_pkey PRIMARY KEY (action_id);


--
-- Name: project_context project_context_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_context
    ADD CONSTRAINT project_context_pkey PRIMARY KEY (context_id);


--
-- Name: project project_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT project_pkey PRIMARY KEY (project_id);


--
-- Name: project_team_member project_team_member_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_team_member
    ADD CONSTRAINT project_team_member_pkey PRIMARY KEY (team_member_id);


--
-- Name: project_version project_version_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_version
    ADD CONSTRAINT project_version_pkey PRIMARY KEY (version_id);


--
-- Name: tenant tenant_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tenant
    ADD CONSTRAINT tenant_pkey PRIMARY KEY (tenant_id);


--
-- Name: project uq_project_title_per_tenant; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT uq_project_title_per_tenant UNIQUE (tenant_id, title);


--
-- Name: user user_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_pkey PRIMARY KEY (user_id, tenant_id);


--
-- Name: visualization visualization_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visualization
    ADD CONSTRAINT visualization_pkey PRIMARY KEY (visualization_id);


--
-- Name: worklist_task worklist_task_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT worklist_task_pkey PRIMARY KEY (task_id);


--
-- Name: idx_audit_events_event_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_events_event_type ON public.audit_events USING btree (event_type, occurred_at);


--
-- Name: idx_audit_events_journey; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_events_journey ON public.audit_events USING btree (tenant_id, journey_id, occurred_at);


--
-- Name: idx_audit_events_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_events_project ON public.audit_events USING btree (tenant_id, project_id, occurred_at);


--
-- Name: idx_audit_events_resource; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_events_resource ON public.audit_events USING btree (resource_type, resource_id, occurred_at);


--
-- Name: idx_audit_events_step; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_events_step ON public.audit_events USING btree (tenant_id, step_id, occurred_at);


--
-- Name: idx_audit_events_tenant_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_events_tenant_time ON public.audit_events USING btree (tenant_id, occurred_at);


--
-- Name: ix_project_context_ingestion_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_project_context_ingestion_id ON public.project_context USING btree (ingestion_id);


--
-- Name: ix_project_em_project_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_project_em_project_id ON public.project USING btree (em_project_id);


--
-- Name: ix_project_ingestion_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_project_ingestion_id ON public.project USING btree (ingestion_id);


--
-- Name: ix_project_title; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_project_title ON public.project USING btree (title);


--
-- Name: ix_worklist_client_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_worklist_client_name ON public.worklist_task USING btree (tenant_id, client_name);


--
-- Name: ix_worklist_project_filter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_worklist_project_filter ON public.worklist_task USING btree (tenant_id, project_id, status, assigned_at);


--
-- Name: ix_worklist_scope_status_assigned; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_worklist_scope_status_assigned ON public.worklist_task USING btree (tenant_id, assignee_user_id, status, assigned_at);


--
-- Name: ix_worklist_task_assignee_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_worklist_task_assignee_user_id ON public.worklist_task USING btree (assignee_user_id);


--
-- Name: ix_worklist_task_tenant_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_worklist_task_tenant_id ON public.worklist_task USING btree (tenant_id);


--
-- Name: ix_worklist_task_type_filter; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_worklist_task_type_filter ON public.worklist_task USING btree (tenant_id, task_type, status, assigned_at);


--
-- Name: uq_favorite_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_favorite_agent ON public.favorite USING btree (tenant_id, user_id, agent_id) WHERE (((entity_type)::text = 'agent'::text) AND (agent_id IS NOT NULL));


--
-- Name: uq_favorite_chat_session; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_favorite_chat_session ON public.favorite USING btree (tenant_id, user_id, chat_session_id) WHERE (((entity_type)::text = 'chat_session'::text) AND (chat_session_id IS NOT NULL));


--
-- Name: uq_favorite_project; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_favorite_project ON public.favorite USING btree (tenant_id, user_id, project_id) WHERE (((entity_type)::text = 'project'::text) AND (project_id IS NOT NULL));


--
-- Name: uq_favorite_tool; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_favorite_tool ON public.favorite USING btree (tenant_id, user_id, tool_id) WHERE (((entity_type)::text = 'tool'::text) AND (tool_id IS NOT NULL));


--
-- Name: block block_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.block
    ADD CONSTRAINT block_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id);


--
-- Name: chat_session chat_session_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_session
    ADD CONSTRAINT chat_session_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE SET NULL;


--
-- Name: chat_session chat_session_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chat_session
    ADD CONSTRAINT chat_session_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: conversation_history conversation_history_chat_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_history
    ADD CONSTRAINT conversation_history_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES public.chat_session(chat_id);


--
-- Name: conversation_history conversation_history_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_history
    ADD CONSTRAINT conversation_history_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE SET NULL;


--
-- Name: conversation_history conversation_history_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.conversation_history
    ADD CONSTRAINT conversation_history_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: favorite favorite_chat_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.favorite
    ADD CONSTRAINT favorite_chat_session_id_fkey FOREIGN KEY (chat_session_id) REFERENCES public.chat_session(chat_id) ON DELETE CASCADE;


--
-- Name: favorite favorite_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.favorite
    ADD CONSTRAINT favorite_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE CASCADE;


--
-- Name: favorite favorite_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.favorite
    ADD CONSTRAINT favorite_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: favorite favorite_tenant_id_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.favorite
    ADD CONSTRAINT favorite_tenant_id_user_id_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: favorite fk_favorite_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.favorite
    ADD CONSTRAINT fk_favorite_user FOREIGN KEY (tenant_id, user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: journey_version fk_journey_version_created_by_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_version
    ADD CONSTRAINT fk_journey_version_created_by_user FOREIGN KEY (tenant_id, created_by) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: project fk_project_chat_session_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT fk_project_chat_session_id FOREIGN KEY (chat_session_id) REFERENCES public.chat_session(chat_id) ON DELETE SET NULL;


--
-- Name: project_team_member fk_project_team_member_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_team_member
    ADD CONSTRAINT fk_project_team_member_user FOREIGN KEY (tenant_id, user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: project fk_project_user_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT fk_project_user_id FOREIGN KEY (tenant_id, user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: worklist_task fk_worklist_task_assignee_user; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT fk_worklist_task_assignee_user FOREIGN KEY (tenant_id, assignee_user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: worklist_task fk_worklist_task_chat_id; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT fk_worklist_task_chat_id FOREIGN KEY (chat_id) REFERENCES public.chat_session(chat_id) ON DELETE SET NULL;


--
-- Name: journey_chat_session journey_chat_session_chat_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_chat_session
    ADD CONSTRAINT journey_chat_session_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES public.chat_session(chat_id);


--
-- Name: journey_chat_session journey_chat_session_journey_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_chat_session
    ADD CONSTRAINT journey_chat_session_journey_id_fkey FOREIGN KEY (journey_id) REFERENCES public.journey(journey_id);


--
-- Name: journey_chat_session journey_chat_session_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_chat_session
    ADD CONSTRAINT journey_chat_session_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id);


--
-- Name: journey_chat_session journey_chat_session_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_chat_session
    ADD CONSTRAINT journey_chat_session_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: journey_draft journey_draft_journey_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_draft
    ADD CONSTRAINT journey_draft_journey_id_fkey FOREIGN KEY (journey_id) REFERENCES public.journey(journey_id);


--
-- Name: journey_draft journey_draft_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_draft
    ADD CONSTRAINT journey_draft_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE SET NULL;


--
-- Name: journey journey_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey
    ADD CONSTRAINT journey_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE SET NULL;


--
-- Name: journey journey_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey
    ADD CONSTRAINT journey_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: journey_version journey_version_journey_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_version
    ADD CONSTRAINT journey_version_journey_id_fkey FOREIGN KEY (journey_id) REFERENCES public.journey(journey_id) ON DELETE CASCADE;


--
-- Name: journey_version journey_version_parent_version_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_version
    ADD CONSTRAINT journey_version_parent_version_id_fkey FOREIGN KEY (parent_version_id) REFERENCES public.journey_version(journey_version_id);


--
-- Name: journey_version journey_version_tenant_id_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_version
    ADD CONSTRAINT journey_version_tenant_id_created_by_fkey FOREIGN KEY (tenant_id, created_by) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: journey_version journey_version_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journey_version
    ADD CONSTRAINT journey_version_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: llm_action llm_action_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_action
    ADD CONSTRAINT llm_action_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE SET NULL;


--
-- Name: llm_action llm_action_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_action
    ADD CONSTRAINT llm_action_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: project project_chat_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT project_chat_session_id_fkey FOREIGN KEY (chat_session_id) REFERENCES public.chat_session(chat_id) ON DELETE SET NULL;


--
-- Name: project_context project_context_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_context
    ADD CONSTRAINT project_context_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE CASCADE;


--
-- Name: project_team_member project_team_member_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_team_member
    ADD CONSTRAINT project_team_member_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id);


--
-- Name: project_team_member project_team_member_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_team_member
    ADD CONSTRAINT project_team_member_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: project_team_member project_team_member_tenant_id_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_team_member
    ADD CONSTRAINT project_team_member_tenant_id_user_id_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: project project_tenant_id_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT project_tenant_id_created_by_fkey FOREIGN KEY (tenant_id, created_by) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: project project_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT project_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: project project_tenant_id_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project
    ADD CONSTRAINT project_tenant_id_user_id_fkey FOREIGN KEY (tenant_id, user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: project_version project_version_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_version
    ADD CONSTRAINT project_version_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id);


--
-- Name: user user_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: user user_tenant_id_fkey1; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_tenant_id_fkey1 FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- Name: visualization visualization_journey_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visualization
    ADD CONSTRAINT visualization_journey_id_fkey FOREIGN KEY (journey_id) REFERENCES public.journey(journey_id);


--
-- Name: visualization visualization_message_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visualization
    ADD CONSTRAINT visualization_message_id_fkey FOREIGN KEY (message_id) REFERENCES public.conversation_history(message_id);


--
-- Name: worklist_task worklist_task_chat_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT worklist_task_chat_id_fkey FOREIGN KEY (chat_id) REFERENCES public.chat_session(chat_id) ON DELETE SET NULL;


--
-- Name: worklist_task worklist_task_journey_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT worklist_task_journey_id_fkey FOREIGN KEY (journey_id) REFERENCES public.journey(journey_id) ON DELETE SET NULL;


--
-- Name: worklist_task worklist_task_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT worklist_task_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.project(project_id) ON DELETE SET NULL;


--
-- Name: worklist_task worklist_task_tenant_id_assignee_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT worklist_task_tenant_id_assignee_user_id_fkey FOREIGN KEY (tenant_id, assignee_user_id) REFERENCES public."user"(tenant_id, user_id);


--
-- Name: worklist_task worklist_task_tenant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.worklist_task
    ADD CONSTRAINT worklist_task_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenant(tenant_id);


--
-- PostgreSQL database dump complete
--

\unrestrict 09hrr7MxRdrISqBz2AFUEmEFJf6hIelin8Ha7XprR5Ubqd2lR2cWraNv4RX8QeM

