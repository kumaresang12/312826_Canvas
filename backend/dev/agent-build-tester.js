(() => {
  const STORAGE_KEY = "agent-build-tester";
  const TERMINAL = new Set(["PREPARED", "FAILED", "READY", "ERROR"]);
  const BUILDING = new Set(["CREATING", "PREPARING", "UPDATING", "building"]);

  const $ = (id) => document.getElementById(id);

  const els = {
    apiBase: $("apiBase"),
    token: $("token"),
    name: $("name"),
    model: $("model"),
    protocol: $("protocol"),
    runtime: $("runtime"),
    icon: $("icon"),
    test_query: $("test_query"),
    bedrock_agent_role_arn: $("bedrock_agent_role_arn"),
    aws_region: $("aws_region"),
    description: $("description"),
    instructions: $("instructions"),
    instruction_template: $("instruction_template"),
    tools: $("tools"),
    knowledge_files_metadata: $("knowledge_files_metadata"),
    includeEmConfig: $("includeEmConfig"),
    catalog_config: $("catalog_config"),
    payloadPreview: $("payloadPreview"),
    agentIdDisplay: $("agentIdDisplay"),
    statusDisplay: $("statusDisplay"),
    statusLog: $("statusLog"),
    invokeLog: $("invokeLog"),
    sessionId: $("sessionId"),
    chatMessage: $("chatMessage"),
    autoPoll: $("autoPoll"),
    btnBuild: $("btnBuild"),
    btnRebuild: $("btnRebuild"),
    btnPoll: $("btnPoll"),
    btnExecute: $("btnExecute"),
    btnChat: $("btnChat"),
    btnGetAgent: $("btnGetAgent"),
    btnAgentcorePreset: $("btnAgentcorePreset"),
    btnLoadEmDefaults: $("btnLoadEmDefaults"),
    btnRefreshPreview: $("btnRefreshPreview"),
    em_base_url: $("em_base_url"),
    em_tenant_id: $("em_tenant_id"),
    em_classification_context: $("em_classification_context"),
    em_language: $("em_language"),
    em_similarity_percentage: $("em_similarity_percentage"),
    em_chunk_limit: $("em_chunk_limit"),
    em_token_audience: $("em_token_audience"),
    em_ingestion_ids: $("em_ingestion_ids"),
  };

  let agentId = null;
  let pollTimer = null;

  function loadStored() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        if (!els.token.value) els.token.value = "dev-token";
        return;
      }
      const data = JSON.parse(raw);
      if (data.apiBase != null) els.apiBase.value = data.apiBase;
      if (data.token != null) els.token.value = data.token;
      else if (!els.token.value) els.token.value = "dev-token";
      if (data.agentId) {
        agentId = data.agentId;
        els.agentIdDisplay.textContent = agentId;
        setActionEnabled(true);
      }
    } catch {
      /* ignore */
    }
  }

  function saveStored() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        apiBase: els.apiBase.value,
        token: els.token.value,
        agentId,
      }),
    );
  }

  function apiBase() {
    const v = els.apiBase.value.trim().replace(/\/$/, "");
    return v || window.location.origin;
  }

  function authHeaders(extra = {}) {
    const token = els.token.value.trim();
    if (!token) throw new Error("Bearer token is required");
    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  function parseJsonField(raw, label, fallback) {
    const text = (raw || "").trim();
    if (!text) return fallback;
    try {
      return JSON.parse(text);
    } catch (err) {
      throw new Error(`${label} is not valid JSON: ${err.message}`);
    }
  }

  function optionalString(el) {
    const v = el.value.trim();
    return v || null;
  }

  function buildPayload() {
    const tools = parseJsonField(els.tools.value, "tools", []);
    const knowledge_files_metadata = parseJsonField(
      els.knowledge_files_metadata.value,
      "knowledge_files_metadata",
      [],
    );
    const catalogRaw = els.catalog_config.value.trim();
    const catalog_config = catalogRaw
      ? parseJsonField(catalogRaw, "catalog_config", null)
      : null;

    if (!Array.isArray(tools)) throw new Error("tools must be a JSON array");
    if (!Array.isArray(knowledge_files_metadata)) {
      throw new Error("knowledge_files_metadata must be a JSON array");
    }

    const payload = {
      name: els.name.value.trim(),
      model: els.model.value.trim(),
      protocol: els.protocol.value,
      test_query: els.test_query.value.trim() || "Hello, what can you help me with?",
      tools,
      knowledge_files_metadata,
    };

    if (!payload.name) throw new Error("name is required");
    if (!payload.model) throw new Error("model is required");

    const runtime = els.runtime.value;
    if (runtime) payload.runtime = runtime;

    const description = optionalString(els.description);
    if (description != null) payload.description = description;

    const icon = optionalString(els.icon);
    if (icon != null) payload.icon = icon;

    const instructions = optionalString(els.instructions);
    if (instructions != null) payload.instructions = instructions;

    const instruction_template = optionalString(els.instruction_template);
    if (instruction_template != null) payload.instruction_template = instruction_template;

    const roleArn = optionalString(els.bedrock_agent_role_arn);
    if (roleArn != null) payload.bedrock_agent_role_arn = roleArn;

    const region = optionalString(els.aws_region);
    if (region != null) payload.aws_region = region;

    if (catalog_config != null) payload.catalog_config = catalog_config;

    if (els.includeEmConfig.checked) {
      const base_url = els.em_base_url.value.trim();
      const tenant_id = els.em_tenant_id.value.trim();
      const classification_context = els.em_classification_context.value.trim();
      if (!base_url || !tenant_id || !classification_context) {
        throw new Error("em_config requires base_url, tenant_id, and classification_context");
      }
      const ingestion_ids = els.em_ingestion_ids.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      payload.em_config = {
        base_url,
        tenant_id,
        classification_context,
        language: els.em_language.value.trim() || "en",
        similarity_percentage: Number(els.em_similarity_percentage.value) || 60,
        chunk_limit: Number(els.em_chunk_limit.value) || 10,
        ingestion_ids,
        em_token_audience:
          els.em_token_audience.value.trim() || "enterprise-memory-backend-core",
      };
    }

    return payload;
  }

  function refreshPreview() {
    try {
      els.payloadPreview.textContent = JSON.stringify(buildPayload(), null, 2);
    } catch (err) {
      els.payloadPreview.textContent = `// Invalid form\n${err.message}`;
    }
  }

  function appendLog(el, title, data) {
    const stamp = new Date().toISOString();
    const body = typeof data === "string" ? data : JSON.stringify(data, null, 2);
    el.textContent = `[${stamp}] ${title}\n${body}\n\n` + el.textContent;
  }

  function setStatusClass(status) {
    els.statusDisplay.classList.remove("ok", "fail", "building");
    if (!status) return;
    const s = String(status).toUpperCase();
    if (s === "PREPARED" || s === "READY") els.statusDisplay.classList.add("ok");
    else if (s === "FAILED" || s === "ERROR") els.statusDisplay.classList.add("fail");
    else if (BUILDING.has(s) || BUILDING.has(status)) els.statusDisplay.classList.add("building");
  }

  function setActionEnabled(hasAgent) {
    els.btnRebuild.disabled = !hasAgent;
    els.btnPoll.disabled = !hasAgent;
    els.btnExecute.disabled = !hasAgent;
    els.btnChat.disabled = !hasAgent;
    els.btnGetAgent.disabled = !hasAgent;
  }

  function stopPoll() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function maybeStartPoll() {
    stopPoll();
    if (!els.autoPoll.checked || !agentId) return;
    pollTimer = setInterval(() => {
      pollStatus({ quiet: true }).catch((err) => appendLog(els.statusLog, "poll error", err.message));
    }, 3000);
  }

  async function api(path, options = {}) {
    const res = await fetch(`${apiBase()}${path}`, {
      ...options,
      headers: authHeaders(options.headers || {}),
    });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const detail =
        data && typeof data === "object"
          ? data.detail || data.message || JSON.stringify(data)
          : text;
      throw new Error(`${res.status} ${res.statusText}: ${detail}`);
    }
    return data;
  }

  async function buildAgent() {
    saveStored();
    const payload = buildPayload();
    refreshPreview();
    appendLog(els.statusLog, "POST /v1/agents/build", payload);
    const agent = await api("/v1/agents/build", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    agentId = agent.agent_id || agent.agentId;
    els.agentIdDisplay.textContent = agentId || "—";
    els.statusDisplay.textContent = agent.status || "—";
    setStatusClass(agent.status);
    setActionEnabled(Boolean(agentId));
    saveStored();
    appendLog(els.statusLog, "build accepted (202)", agent);
    maybeStartPoll();
  }

  async function rebuildAgent() {
    if (!agentId) throw new Error("No agent_id yet");
    appendLog(els.statusLog, `POST /v1/agents/${agentId}/rebuild`, {});
    const agent = await api(`/v1/agents/${agentId}/rebuild`, { method: "POST", body: "{}" });
    els.statusDisplay.textContent = agent.status || "—";
    setStatusClass(agent.status);
    appendLog(els.statusLog, "rebuild accepted", agent);
    maybeStartPoll();
  }

  async function pollStatus({ quiet = false } = {}) {
    if (!agentId) throw new Error("No agent_id yet");
    const agent = await api(`/v1/agents/${agentId}`);
    els.statusDisplay.textContent = agent.status || "—";
    setStatusClass(agent.status);
    const snapshot = {
      status: agent.status,
      build_id: agent.build_id,
      deploy_url: agent.deploy_url,
      build_error: agent.build_error,
      test_result: agent.test_result,
      runtime_config: agent.runtime_config,
    };
    if (!quiet) appendLog(els.statusLog, "GET agent", snapshot);
    else {
      const err = agent.build_error ? ` error=${agent.build_error}` : "";
      const line = `${new Date().toISOString()} status=${agent.status} runtime=${
        (agent.runtime_config || {}).runtime || "?"
      }${err}`;
      els.statusLog.textContent = line + "\n" + els.statusLog.textContent.split("\n").slice(0, 40).join("\n");
    }
    if (agent.build_error && String(agent.status || "").toUpperCase() === "FAILED") {
      appendLog(els.statusLog, "BUILD ERROR", agent.build_error);
    }
    if (TERMINAL.has(String(agent.status || "").toUpperCase())) stopPoll();
    return agent;
  }

  async function executeAgent() {
    if (!agentId) throw new Error("No agent_id yet");
    const body = {
      message: els.chatMessage.value.trim() || "Hello",
    };
    const sid = els.sessionId.value.trim();
    if (sid) body.session_id = sid;
    appendLog(els.invokeLog, `POST /v1/agents/${agentId}/execute`, body);
    const result = await api(`/v1/agents/${agentId}/execute`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    appendLog(els.invokeLog, "execute result", result);
  }

  async function chatAgent() {
    if (!agentId) throw new Error("No agent_id yet");
    const body = {
      message: els.chatMessage.value.trim() || "Hello",
      history: [],
    };
    const sid = els.sessionId.value.trim();
    if (sid) body.session_id = sid;

    appendLog(els.invokeLog, `POST /v1/agents/${agentId}/chat (SSE)`, body);
    const res = await fetch(`${apiBase()}/v1/agents/${agentId}/chat`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`${res.status}: ${text}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let assembled = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() || "";
      for (const part of parts) {
        for (const line of part.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (data === "[DONE]") continue;
          try {
            const evt = JSON.parse(data);
            if (evt.type === "content" && evt.content) assembled += evt.content;
            else appendLog(els.invokeLog, "chat event", evt);
          } catch {
            assembled += data;
          }
        }
      }
    }
    appendLog(els.invokeLog, "chat assembled", assembled || "(empty)");
  }

  async function loadEmDefaults() {
    const cfg = await api("/v1/agents/em-config");
    els.includeEmConfig.checked = true;
    els.em_base_url.value = cfg.base_url || "";
    els.em_tenant_id.value = cfg.tenant_id || "";
    els.em_classification_context.value = cfg.classification_context || "sop";
    els.em_language.value = cfg.language || "en";
    els.em_similarity_percentage.value = cfg.similarity_percentage ?? 60;
    els.em_chunk_limit.value = cfg.chunk_limit ?? 10;
    els.em_token_audience.value = cfg.em_token_audience || "enterprise-memory-backend-core";
    appendLog(els.statusLog, "em-config defaults", cfg);
    refreshPreview();
  }

  function applyAgentcorePreset() {
    if (!els.protocol.value) els.protocol.value = "http";
    els.runtime.value = "bedrock_agentcore";
    if (!els.name.value.trim()) els.name.value = "AgentCore Smoke Test";
    if (!els.model.value.trim() || els.model.value.trim() === "nova-pro") {
      els.model.value = "gpt-4o-mini";
    }
    if (!els.instructions.value.trim()) {
      els.instructions.value = "You are a helpful assistant. Keep answers short.";
    }
    if (!els.test_query.value.trim()) {
      els.test_query.value = "Hello, what can you help me with?";
    }
    refreshPreview();
  }

  async function loadModels() {
    const data = await api("/v1/agents/models");
    const list = Array.isArray(data.models) ? data.models : [];
    const datalist = $("modelKeys");
    if (datalist && list.length) {
      datalist.innerHTML = list.map((id) => `<option value="${id}"></option>`).join("");
    }
    const current = els.model.value.trim();
    if ((!current || current === "nova-pro") && data.default) {
      els.model.value = data.default;
    }
    appendLog(els.statusLog, "models", {
      source: data.source,
      default: data.default,
      count: list.length,
    });
    refreshPreview();
  }

  function wire() {
    loadStored();
    if (!els.apiBase.value && window.location.port) {
      // Prefer empty (= current origin) when served from backend /dev
      els.apiBase.placeholder = window.location.origin;
    }

    els.btnAgentcorePreset.addEventListener("click", applyAgentcorePreset);
    els.btnRefreshPreview.addEventListener("click", refreshPreview);
    els.btnLoadEmDefaults.addEventListener("click", () =>
      loadEmDefaults().catch((e) => appendLog(els.statusLog, "em-config error", e.message)),
    );

    [
      els.name,
      els.model,
      els.protocol,
      els.runtime,
      els.icon,
      els.test_query,
      els.bedrock_agent_role_arn,
      els.aws_region,
      els.description,
      els.instructions,
      els.instruction_template,
      els.tools,
      els.knowledge_files_metadata,
      els.catalog_config,
      els.includeEmConfig,
      els.em_base_url,
      els.em_tenant_id,
      els.em_classification_context,
      els.em_language,
      els.em_similarity_percentage,
      els.em_chunk_limit,
      els.em_token_audience,
      els.em_ingestion_ids,
    ].forEach((el) => el.addEventListener("input", refreshPreview));
    els.includeEmConfig.addEventListener("change", refreshPreview);

    els.apiBase.addEventListener("change", saveStored);
    els.token.addEventListener("change", saveStored);

    els.btnBuild.addEventListener("click", () =>
      buildAgent().catch((e) => appendLog(els.statusLog, "build error", e.message)),
    );
    els.btnRebuild.addEventListener("click", () =>
      rebuildAgent().catch((e) => appendLog(els.statusLog, "rebuild error", e.message)),
    );
    els.btnPoll.addEventListener("click", () =>
      pollStatus().catch((e) => appendLog(els.statusLog, "poll error", e.message)),
    );
    els.btnGetAgent.addEventListener("click", () =>
      pollStatus().catch((e) => appendLog(els.statusLog, "get error", e.message)),
    );
    els.btnExecute.addEventListener("click", () =>
      executeAgent().catch((e) => appendLog(els.invokeLog, "execute error", e.message)),
    );
    els.btnChat.addEventListener("click", () =>
      chatAgent().catch((e) => appendLog(els.invokeLog, "chat error", e.message)),
    );
    els.autoPoll.addEventListener("change", () => {
      if (els.autoPoll.checked) maybeStartPoll();
      else stopPoll();
    });

    applyAgentcorePreset();
    refreshPreview();
    loadModels().catch((e) => appendLog(els.statusLog, "models error", e.message));
  }

  wire();
})();
