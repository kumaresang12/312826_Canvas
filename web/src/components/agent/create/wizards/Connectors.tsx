import React, { useState } from "react";
import { LuChevronDown } from "react-icons/lu";

interface ConnectorDef {
  id: string;
  name: string;
  category: string;
  badge: "API" | "MCP";
  description: string;
  icon: string;
}

const CONNECTOR_CATALOG: ConnectorDef[] = [
  // ITSM
  { id: "servicenow", name: "ServiceNow",           category: "ITSM",          badge: "API", description: "Incidents, change requests, CMDB",          icon: "🔧" },
  { id: "jira",       name: "Jira",                 category: "ITSM",          badge: "API", description: "Issues, sprints, projects",                 icon: "🐛" },
  { id: "pagerduty",  name: "PagerDuty",            category: "ITSM",          badge: "API", description: "On-call, incidents, escalations",           icon: "🖥️" },
  // ERP
  { id: "sap",        name: "SAP",                  category: "ERP",           badge: "API", description: "Finance, procurement, supply chain",        icon: "📦" },
  { id: "workday",    name: "Workday",              category: "ERP",           badge: "API", description: "HCM, payroll, financials",                  icon: "📋" },
  { id: "salesforce", name: "Salesforce",           category: "ERP",           badge: "API", description: "Accounts, opportunities, cases",            icon: "☁️" },
  // Communication
  { id: "slack",      name: "Slack",                category: "Communication", badge: "API", description: "Post messages, read channels",              icon: "💬" },
  { id: "teams",      name: "Microsoft Teams",      category: "Communication", badge: "API", description: "Channels, chats, meetings",                 icon: "🟦" },
  { id: "zendesk",    name: "Zendesk",              category: "Communication", badge: "API", description: "Tickets and support workflows",             icon: "🎫" },
  // DevOps
  { id: "github",     name: "GitHub",               category: "DevOps",        badge: "MCP", description: "Repos, issues, pull requests",              icon: "🐙" },
  { id: "gitlab",     name: "GitLab",               category: "DevOps",        badge: "API", description: "Repos, merge requests, CI",                 icon: "🦊" },
  { id: "datadog",    name: "Datadog",              category: "DevOps",        badge: "API", description: "Metrics, logs, monitors",                   icon: "🐶" },
  // Data
  { id: "snowflake",  name: "Snowflake",            category: "Data",          badge: "API", description: "Warehouse queries with RLS",                icon: "❄️" },
  { id: "databricks", name: "Databricks",           category: "Data",          badge: "API", description: "Notebooks, jobs, lakehouse",                icon: "🔷" },
  { id: "confluence", name: "Confluence",           category: "Data",          badge: "API", description: "Wiki pages and spaces",                     icon: "📘" },
  // GxP Regulated
  { id: "veeva",      name: "Veeva Vault",          category: "GxP Regulated", badge: "API", description: "GxP document management (21 CFR Part 11)", icon: "🏥" },
  { id: "mes",        name: "MES (Mfg. Execution)", category: "GxP Regulated", badge: "API", description: "Batch records, equipment logs",             icon: "🏭" },
  // Custom
  { id: "webhook",    name: "Custom Webhook",       category: "Custom",        badge: "API", description: "POST events to any HTTPS endpoint",         icon: "🔗" },
];

const CONNECTOR_CATEGORIES = ["All", "ITSM", "ERP", "Communication", "DevOps", "Data", "GxP Regulated", "Custom"];
const CUSTOM_CATEGORY_OPTIONS = ["SaaS", "ITSM", "ERP", "Communication", "DevOps", "Data", "GxP Regulated", "Internal", "Other"];

interface CustomConnectorForm {
  type: "api" | "mcp";
  name: string;
  category: string;
  description: string;
  icon: string;
  pauseForApproval: boolean;
  baseUrl: string;
  authType: "api-key" | "bearer" | "oauth2" | "none";
  apiKey: string;
  headers: { id: number; key: string; value: string }[];
  rateLimit: string;
  timeout: string;
  allowedMethods: { GET: boolean; POST: boolean; PUT: boolean; DELETE: boolean };
  mcpServerUrl: string;
  mcpAuthType: string;
}

const DEFAULT_CUSTOM_FORM: CustomConnectorForm = {
  type: "api",
  name: "",
  category: "SaaS",
  description: "",
  icon: "🔌",
  pauseForApproval: false,
  baseUrl: "",
  authType: "api-key",
  apiKey: "",
  headers: [],
  rateLimit: "60/min",
  timeout: "30",
  allowedMethods: { GET: true, POST: true, PUT: false, DELETE: false },
  mcpServerUrl: "",
  mcpAuthType: "bearer",
};

export const ConnectorsStep: React.FC<{
  selected: string[];
  onChange: (ids: string[]) => void;
}> = ({ selected, onChange }) => {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState<CustomConnectorForm>(DEFAULT_CUSTOM_FORM);
  const [customConnectors, setCustomConnectors] = useState<ConnectorDef[]>([]);

  const setF = (patch: Partial<CustomConnectorForm>) =>
    setForm((prev) => ({ ...prev, ...patch }));

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);

  const allCatalog = [...CONNECTOR_CATALOG, ...customConnectors];
  const visible = allCatalog.filter((c) => {
    const matchCat    = activeCategory === "All" || c.category === activeCategory;
    const matchSearch = !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.description.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleAddCustom = () => {
    if (!form.name.trim() || (form.type === "api" && !form.baseUrl.trim())) return;
    const id = `custom-${Date.now()}`;
    const newConnector: ConnectorDef = {
      id,
      name: form.name.trim(),
      category: form.category,
      badge: form.type === "mcp" ? "MCP" : "API",
      description: form.description.trim() || form.baseUrl.trim() || form.mcpServerUrl.trim(),
      icon: form.icon || "🔌",
    };
    setCustomConnectors((prev) => [...prev, newConnector]);
    onChange([...selected, id]);
    setForm(DEFAULT_CUSTOM_FORM);
    setShowAddForm(false);
  };

  if (showAddForm) {
    return (
      <div className="simple-step">
        <header className="simple-step__header">
          <h2 className="simple-step__title">Connectors</h2>
          <p className="simple-step__subtitle">
            External systems, APIs and <span style={{ color: "var(--color-accent-teal,#46afb8)" }}>MCP</span> servers the agent can call.
          </p>
        </header>

        {/* Back nav */}
        <div className="add-connector__back-row">
          <button
            type="button"
            className="add-connector__back-btn"
            onClick={() => { setForm(DEFAULT_CUSTOM_FORM); setShowAddForm(false); }}
          >
            ←
          </button>
          <span className="add-connector__back-title">Add connector</span>
        </div>

        {/* Type tabs */}
        <div className="add-connector__tabs">
          <button
            type="button"
            className={`add-connector__tab${form.type === "api" ? " add-connector__tab--active" : ""}`}
            onClick={() => setF({ type: "api" })}
          >
            🔑 API token
          </button>
          <button
            type="button"
            className={`add-connector__tab${form.type === "mcp" ? " add-connector__tab--active" : ""}`}
            onClick={() => setF({ type: "mcp" })}
          >
            🖥 MCP server
          </button>
        </div>

        {/* Name + Category */}
        <div className="add-connector__row">
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">
              Name <span className="simple-step__required">*</span>
            </label>
            <input
              type="text"
              className="simple-step__input"
              placeholder="e.g. Internal CRM"
              value={form.name}
              onChange={(e) => setF({ name: e.target.value })}
            />
          </div>
          <div className="simple-step__field" style={{ flex: 1 }}>
            <label className="simple-step__label">Category</label>
            <div className="simple-step__select-wrap simple-step__select-wrap--full">
              <select
                className="simple-step__select simple-step__select--full"
                value={form.category}
                onChange={(e) => setF({ category: e.target.value })}
              >
                {CUSTOM_CATEGORY_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              <LuChevronDown size={14} className="simple-step__select-icon" />
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="simple-step__field">
          <label className="simple-step__label">Description</label>
          <textarea
            className="simple-step__input"
            rows={3}
            placeholder="What this connector does"
            value={form.description}
            onChange={(e) => setF({ description: e.target.value })}
            style={{ resize: "vertical" }}
          />
        </div>

        {/* Icon + Pause for approval */}
        <div className="add-connector__row" style={{ alignItems: "center" }}>
          <div className="simple-step__field" style={{ flexShrink: 0 }}>
            <label className="simple-step__label">Icon</label>
            <input
              type="text"
              className="simple-step__input"
              style={{ width: 64, textAlign: "center", fontSize: 20 }}
              maxLength={2}
              value={form.icon}
              onChange={(e) => setF({ icon: e.target.value })}
            />
          </div>
          <label className="simple-step__checkbox-row" style={{ marginTop: 20, flex: 1 }}>
            <input
              type="checkbox"
              className="simple-step__checkbox"
              checked={form.pauseForApproval}
              onChange={(e) => setF({ pauseForApproval: e.target.checked })}
            />
            <span style={{ fontSize: 13, color: "var(--color-accent-teal,#46afb8)" }}>
              Pause for human approval before each call
            </span>
          </label>
        </div>

        <hr style={{ margin: "16px 0 4px", border: "none", borderTop: "1px solid var(--color-border-default,#e5e7eb)" }} />

        {form.type === "api" ? (
          <>
            {/* Base URL */}
            <div className="simple-step__field">
              <label className="simple-step__label">
                Base URL <span className="simple-step__required">*</span>
              </label>
              <input
                type="url"
                className="simple-step__input"
                placeholder="https://api.example.com/v1"
                value={form.baseUrl}
                onChange={(e) => setF({ baseUrl: e.target.value })}
              />
            </div>

            {/* Authentication */}
            <div className="simple-step__field">
              <label className="simple-step__label" style={{ color: "var(--color-accent-teal,#46afb8)" }}>Authentication</label>
              <div className="simple-step__select-wrap simple-step__select-wrap--full">
                <select
                  className="simple-step__select simple-step__select--full"
                  value={form.authType}
                  onChange={(e) => setF({ authType: e.target.value as CustomConnectorForm["authType"] })}
                >
                  <option value="api-key">API key</option>
                  <option value="bearer">Bearer token</option>
                  <option value="oauth2">OAuth 2.0</option>
                  <option value="none">No auth</option>
                </select>
                <LuChevronDown size={14} className="simple-step__select-icon" />
              </div>
            </div>

            {/* Auth credential */}
            {form.authType !== "none" && (
              <div className="simple-step__field">
                <label className="simple-step__label">
                  {form.authType === "api-key" ? "API key" : form.authType === "bearer" ? "Bearer token" : "Client secret"}
                </label>
                <input
                  type="password"
                  className="simple-step__input"
                  placeholder="Paste credential"
                  value={form.apiKey}
                  onChange={(e) => setF({ apiKey: e.target.value })}
                />
              </div>
            )}

            {/* Default headers */}
            <div className="simple-step__field">
              <label className="simple-step__label">Default headers</label>
              {(form.headers ?? []).map((h) => (
                <div key={h.id} className="add-connector__header-row">
                  <input
                    type="text"
                    className="simple-step__input"
                    placeholder="Header name"
                    value={h.key}
                    onChange={(e) =>
                      setF({ headers: (form.headers ?? []).map((x) => x.id === h.id ? { ...x, key: e.target.value } : x) })
                    }
                  />
                  <input
                    type="text"
                    className="simple-step__input"
                    placeholder="Value"
                    value={h.value}
                    onChange={(e) =>
                      setF({ headers: (form.headers ?? []).map((x) => x.id === h.id ? { ...x, value: e.target.value } : x) })
                    }
                  />
                  <button
                    type="button"
                    className="add-connector__header-remove"
                    onClick={() => setF({ headers: (form.headers ?? []).filter((x) => x.id !== h.id) })}
                  >×</button>
                </div>
              ))}
              <button
                type="button"
                className="add-connector__add-header-btn"
                onClick={() => setF({ headers: [...(form.headers ?? []), { id: Date.now(), key: "", value: "" }] })}
              >
                + Add header
              </button>
            </div>

            {/* Rate limit + Timeout */}
            <div className="add-connector__row">
              <div className="simple-step__field" style={{ flex: 1 }}>
                <label className="simple-step__label">Rate limit</label>
                <input
                  type="text"
                  className="simple-step__input"
                  placeholder="60/min"
                  value={form.rateLimit}
                  onChange={(e) => setF({ rateLimit: e.target.value })}
                />
              </div>
              <div className="simple-step__field" style={{ flex: 1 }}>
                <label className="simple-step__label">Timeout (seconds)</label>
                <input
                  type="number"
                  className="simple-step__input"
                  min={1}
                  placeholder="30"
                  value={form.timeout}
                  onChange={(e) => setF({ timeout: e.target.value })}
                />
              </div>
            </div>

            {/* Allowed methods */}
            <div className="simple-step__field">
              <label className="simple-step__label" style={{ color: "var(--color-accent-teal,#46afb8)" }}>Allowed methods</label>
              <div className="add-connector__methods">
                {(["GET", "POST", "PUT", "DELETE"] as const).map((m) => (
                  <label key={m} className="simple-step__checkbox-row">
                    <input
                      type="checkbox"
                      className="simple-step__checkbox"
                      checked={form.allowedMethods[m]}
                      onChange={(e) => setF({ allowedMethods: { ...form.allowedMethods, [m]: e.target.checked } })}
                    />
                    <span style={{ fontSize: 13 }}>{m}</span>
                  </label>
                ))}
              </div>
            </div>

            <button type="button" className="add-connector__test-btn">
              ⚡ Test endpoint
            </button>

            <hr style={{ margin: "20px 0 4px", border: "none", borderTop: "1px solid var(--color-border-default,#e5e7eb)" }} />
          </>
        ) : (
          <>
            {/* MCP server URL */}
            <div className="simple-step__field">
              <label className="simple-step__label">
                MCP server URL <span className="simple-step__required">*</span>
              </label>
              <input
                type="url"
                className="simple-step__input"
                placeholder="https://mcp.example.com"
                value={form.mcpServerUrl}
                onChange={(e) => setF({ mcpServerUrl: e.target.value })}
              />
            </div>
            <div className="simple-step__field">
              <label className="simple-step__label">Auth type</label>
              <div className="simple-step__select-wrap simple-step__select-wrap--full">
                <select
                  className="simple-step__select simple-step__select--full"
                  value={form.mcpAuthType}
                  onChange={(e) => setF({ mcpAuthType: e.target.value })}
                >
                  <option value="bearer">Bearer token</option>
                  <option value="apikey">API key</option>
                  <option value="none">No auth</option>
                </select>
                <LuChevronDown size={14} className="simple-step__select-icon" />
              </div>
            </div>
          </>
        )}

        {/* Actions */}
        <div className="add-connector__actions">
          <button
            type="button"
            className="simple-builder__nav-btn simple-builder__nav-btn--secondary"
            onClick={() => { setForm(DEFAULT_CUSTOM_FORM); setShowAddForm(false); }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="simple-builder__nav-btn simple-builder__nav-btn--primary"
            disabled={!form.name.trim() || (form.type === "api" ? !form.baseUrl.trim() : !form.mcpServerUrl.trim())}
            onClick={handleAddCustom}
          >
            Add connector
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="simple-step">
      <header className="simple-step__header">
        <h2 className="simple-step__title">Connectors</h2>
        <p className="simple-step__subtitle">
          External systems, APIs and MCP servers the agent can call.
        </p>
      </header>

      {/* Catalog header */}
      <div className="connector-catalog__bar">
        <span className="connector-catalog__label">CONNECTOR CATALOG</span>
        <button type="button" className="connector-catalog__add-custom" onClick={() => setShowAddForm(true)}>
          + Add custom
        </button>
      </div>

      {/* Search */}
      <div className="connector-catalog__search-wrap">
        <input
          type="text"
          className="simple-step__input connector-catalog__search"
          placeholder="Search connectors..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Category filter chips */}
      <div className="connector-catalog__filters">
        {CONNECTOR_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`connector-catalog__chip${activeCategory === cat ? " connector-catalog__chip--active" : ""}`}
            onClick={() => setActiveCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Connector grid */}
      <div className="connector-catalog__grid">
        {visible.map((c) => {
          const isAdded = selected.includes(c.id);
          return (
            <div key={c.id} className={`connector-card${isAdded ? " connector-card--added" : ""}`}>
              <div className="connector-card__top">
                <span className="connector-card__icon">{c.icon}</span>
                <div className="connector-card__info">
                  <span className="connector-card__name">{c.name}</span>
                  <span className="connector-card__category">{c.category}</span>
                </div>
                <span className={`connector-card__badge connector-card__badge--${c.badge === "MCP" ? "mcp" : "api"}`}>
                  {c.badge}
                </span>
              </div>
              <p className="connector-card__description">{c.description}</p>
              <button
                type="button"
                className={`connector-card__btn${isAdded ? " connector-card__btn--remove" : ""}`}
                onClick={() => toggle(c.id)}
              >
                {isAdded ? "✓ Added" : "+ Add"}
              </button>
            </div>
          );
        })}
        {visible.length === 0 && (
          <p className="connector-catalog__empty">No connectors match your search.</p>
        )}
      </div>

      {/* Selected summary */}
      {selected.length > 0 && (
        <div className="connector-catalog__selected-bar">
          <span>{selected.length} connector{selected.length > 1 ? "s" : ""} added</span>
          <button type="button" className="connector-catalog__clear" onClick={() => onChange([])}>
            Clear all
          </button>
        </div>
      )}
    </div>
  );
};
