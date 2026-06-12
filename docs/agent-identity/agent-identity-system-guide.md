# Building an Agent Identity System

## A Complete Technical Guide

---

## What You're Building

An **Agent Identity System** is the infrastructure that gives every AI agent in your system a unique, verifiable, and auditable identity — similar to how IAM (Identity & Access Management) works for human users, but designed for the dynamic, ephemeral, and high-volume nature of AI agents.

The system comprises six core pillars:

| Pillar | Purpose |
| --- | --- |
| **Identity Schema** | The data model that defines what an agent "is" |
| **ID Generation** | Cryptographically secure, globally unique identifiers |
| **Authentication** | Proving the agent is who it claims to be |
| **Authorization** | What the agent is allowed to do |
| **Credential Management** | Issuing, rotating, and revoking credentials |
| **Audit Logging** | An immutable record of every action taken |

---

## Step 1 — Design the Identity Schema

Before writing any code, define **what an agent identity consists of**. Every agent instance should carry a structured record:

```json
{
  "agent_id": "agt_01J9K2XZ4P8QRVW3MNBD5T6YCH",
  "name": "support-classifier-v2",
  "type": "classifier",
  "owner_id": "usr_engineer_jane",
  "team": "customer-support",
  "model": "claude-sonnet-4-20250514",
  "status": "active",
  "created_at": "2025-10-14T08:00:00Z",
  "expires_at": "2025-11-14T08:00:00Z",
  "permissions": ["tickets:read", "tickets:classify", "kb:read"],
  "metadata": {
    "environment": "production",
    "version": "2.1.0",
    "task": "classify inbound support tickets"
  }
}
```

**Key schema decisions:**

- `agent_id` — the globally unique, immutable identifier (never reuse or reassign)
- `owner_id` — the human or team accountable for this agent's actions
- `type` — helps scope default permissions (classifier, executor, retriever, etc.)
- `status` — one of `active | suspended | decommissioned`
- `permissions` — a fine-grained, explicit list (never implicit wildcards)
- `expires_at` — all agent identities should be time-bounded; avoid indefinite agents

**Enforce schema validation** using a library like Zod (TypeScript) or Pydantic (Python):

```python
from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Optional
from enum import Enum

class AgentStatus(str, Enum):
    active = "active"
    suspended = "suspended"
    decommissioned = "decommissioned"

class AgentIdentity(BaseModel):
    agent_id: str = Field(..., pattern=r"^agt_[A-Z0-9]{26}$")
    name: str
    type: str
    owner_id: str
    team: str
    model: str
    status: AgentStatus = AgentStatus.active
    created_at: datetime
    expires_at: Optional[datetime]
    permissions: List[str]
    metadata: dict = {}
```

---

## Step 2 — Implement ID Generation

Agent IDs must be **globally unique**, **non-guessable**, and **sortable by creation time** (for efficient database indexing). A good format combines a prefix, timestamp, and random entropy:

```
agt_01J9K2XZ4P8QRVW3MNBD5T6YCH
 ^        ^                  ^
prefix  timestamp (ms)      random entropy (80 bits)
```

Use **ULID** (Universally Unique Lexicographically Sortable Identifier) or a prefixed UUID v4:

```python
import ulid
import secrets

def generate_agent_id(prefix: str = "agt") -> str:
    """Generate a time-sortable, collision-resistant agent ID."""
    return f"{prefix}_{ulid.new()}"

# Or with UUID v4 for simplicity:
import uuid

def generate_agent_id_uuid(prefix: str = "agt") -> str:
    return f"{prefix}_{uuid.uuid4().hex}"
```

**Rules:**

- Always prefix IDs by entity type (`agt_`, `cred_`, `sess_`) for instant visual identification
- Never use sequential integers — they're guessable and leak volume
- Never reuse a decommissioned agent's ID
- Store IDs as strings, not integers

---

## Step 3 — Build the Identity Registry

The **identity registry** is the authoritative database of all agent identities. It's the single source of truth that every other component queries.

### Database Schema (PostgreSQL)

```sql
CREATE TABLE agent_identities (
    agent_id        TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    type            TEXT NOT NULL,
    owner_id        TEXT NOT NULL REFERENCES users(user_id),
    team            TEXT NOT NULL,
    model           TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'suspended', 'decommissioned')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at      TIMESTAMPTZ,
    permissions     TEXT[] NOT NULL DEFAULT '{}',
    metadata        JSONB NOT NULL DEFAULT '{}',
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast owner lookups
CREATE INDEX idx_agent_owner ON agent_identities(owner_id);

-- Index for status filtering
CREATE INDEX idx_agent_status ON agent_identities(status);

-- Prevent editing historical records (append-only audit)
CREATE TABLE agent_identity_audit (
    audit_id        TEXT PRIMARY KEY,
    agent_id        TEXT NOT NULL,
    changed_by      TEXT NOT NULL,
    changed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    old_state       JSONB,
    new_state       JSONB,
    change_reason   TEXT
);
```

### Registry Service (Python)

```python
class AgentIdentityRegistry:
    def __init__(self, db):
        self.db = db

    def provision(self, spec: AgentIdentity, created_by: str) -> AgentIdentity:
        """Create and register a new agent identity."""
        spec.agent_id = generate_agent_id()
        spec.created_at = datetime.utcnow()
        self.db.insert("agent_identities", spec.dict())
        self._audit(spec.agent_id, created_by, None, spec.dict(), "provisioned")
        return spec

    def get(self, agent_id: str) -> AgentIdentity:
        row = self.db.query_one("SELECT * FROM agent_identities WHERE agent_id = %s", agent_id)
        if not row:
            raise AgentNotFoundError(agent_id)
        return AgentIdentity(**row)

    def suspend(self, agent_id: str, reason: str, suspended_by: str):
        old = self.get(agent_id)
        self.db.update("agent_identities",
                       {"status": "suspended"}, where={"agent_id": agent_id})
        self._audit(agent_id, suspended_by, old.dict(),
                    {**old.dict(), "status": "suspended"}, reason)

    def decommission(self, agent_id: str, reason: str, actor: str):
        """Permanently retire an agent identity. Cannot be undone."""
        old = self.get(agent_id)
        self.db.update("agent_identities",
                       {"status": "decommissioned", "expires_at": datetime.utcnow()},
                       where={"agent_id": agent_id})
        self._audit(agent_id, actor, old.dict(),
                    {**old.dict(), "status": "decommissioned"}, reason)
        # Revoke all credentials immediately
        CredentialManager(self.db).revoke_all(agent_id, reason="agent_decommissioned")

    def _audit(self, agent_id, actor, old, new, reason):
        self.db.insert("agent_identity_audit", {
            "audit_id": generate_agent_id("aud"),
            "agent_id": agent_id,
            "changed_by": actor,
            "old_state": old,
            "new_state": new,
            "change_reason": reason
        })
```

---

## Step 4 — Implement Authentication

Authentication answers: **"Is this agent really who it claims to be?"**

Use **short-lived JWT tokens** (not long-lived API keys) as the primary authentication mechanism for agents.

### Token Issuance

```python
import jwt
from datetime import datetime, timedelta

SECRET_KEY = "load-from-env-never-hardcode"

def issue_agent_token(agent: AgentIdentity, ttl_minutes: int = 60) -> str:
    """Issue a short-lived JWT for an agent session."""
    now = datetime.utcnow()
    payload = {
        "sub": agent.agent_id,            # Subject: the agent
        "iss": "agent-identity-service",  # Issuer
        "iat": now,                       # Issued at
        "exp": now + timedelta(minutes=ttl_minutes),
        "permissions": agent.permissions,
        "owner": agent.owner_id,
        "type": agent.type,
        "jti": generate_agent_id("tok"),  # Unique token ID (for revocation)
    }
    return jwt.encode(payload, SECRET_KEY, algorithm="RS256")  # Use RS256 in production
```

### Token Verification Middleware

```python
def verify_agent_token(token: str) -> dict:
    """Verify and decode an agent token. Raises on invalid/expired."""
    try:
        payload = jwt.decode(token, PUBLIC_KEY, algorithms=["RS256"])
    except jwt.ExpiredSignatureError:
        raise AuthError("Agent token has expired — request a new one")
    except jwt.InvalidTokenError as e:
        raise AuthError(f"Invalid agent token: {e}")

    # Check token hasn't been revoked (token_id in a revocation list)
    if is_token_revoked(payload["jti"]):
        raise AuthError("Token has been revoked")

    # Check agent is still active in the registry
    agent = registry.get(payload["sub"])
    if agent.status != "active":
        raise AuthError(f"Agent is {agent.status} — cannot authenticate")

    return payload
```

### Credential Types by Use Case

| Use Case | Recommended Credential |
| --- | --- |
| Short-lived task execution | JWT (15–60 min TTL) |
| Long-running background agent | Rotating API key (24h TTL) |
| Agent calling external APIs | Federated workload identity (OIDC) |
| Agent-to-agent communication | Mutual TLS (mTLS) |

---

## Step 5 — Authorization and Permission Scoping

Authentication tells you *who* the agent is. Authorization determines *what it's allowed to do*.

### Define a Permission Taxonomy

Use a `resource:action` naming convention and be explicit — no wildcards in production:

```
tickets:read        — read ticket data
tickets:classify    — update ticket category
tickets:close       — close a ticket
kb:read             — read knowledge base articles
kb:write            — create or edit articles
users:read          — view user profiles
payments:read       — view payment records
payments:write      — create or modify payments    ← requires explicit grant
admin:*             ← NEVER grant to an agent
```

### Policy Enforcement

```python
class AuthorizationEngine:
    def check(self, agent_id: str, permission: str) -> bool:
        """Returns True if agent holds the given permission."""
        agent = registry.get(agent_id)

        if agent.status != "active":
            return False

        if agent.expires_at and datetime.utcnow() > agent.expires_at:
            return False

        return permission in agent.permissions

    def require(self, agent_id: str, permission: str):
        """Raises if the agent doesn't hold the permission."""
        if not self.check(agent_id, permission):
            # Log the denied attempt — don't silently fail
            audit_log.record(
                event="permission_denied",
                agent_id=agent_id,
                attempted_permission=permission
            )
            raise PermissionDeniedError(
                f"Agent {agent_id} does not have permission: {permission}"
            )

# Usage inside any agent-facing API handler:
def classify_ticket(ticket_id: str, token: str):
    claims = verify_agent_token(token)
    authz.require(claims["sub"], "tickets:classify")
    # ... proceed with classification
```

---

## Step 6 — Credential Management

Credentials must be **short-lived**, **rotated automatically**, and **immediately revocable**.

```python
class CredentialManager:
    def __init__(self, db):
        self.db = db

    def issue(self, agent_id: str, ttl_hours: int = 24) -> dict:
        """Issue a new credential for an agent."""
        raw_key = secrets.token_urlsafe(32)
        key_hash = hashlib.sha256(raw_key.encode()).hexdigest()

        credential = {
            "cred_id": generate_agent_id("cred"),
            "agent_id": agent_id,
            "key_hash": key_hash,         # Store ONLY the hash, never the raw key
            "created_at": datetime.utcnow(),
            "expires_at": datetime.utcnow() + timedelta(hours=ttl_hours),
            "status": "active"
        }
        self.db.insert("agent_credentials", credential)

        # Return the raw key ONCE — it is never stored or retrievable again
        return {"cred_id": credential["cred_id"], "key": raw_key}

    def rotate(self, agent_id: str) -> dict:
        """Issue a new credential and schedule the old one for expiry."""
        old_creds = self.db.query(
            "SELECT * FROM agent_credentials WHERE agent_id = %s AND status = 'active'",
            agent_id
        )
        new_cred = self.issue(agent_id)
        # Give a short grace period (5 min) for in-flight requests to finish
        for old in old_creds:
            self.db.update("agent_credentials",
                           {"expires_at": datetime.utcnow() + timedelta(minutes=5)},
                           where={"cred_id": old["cred_id"]})
        return new_cred

    def revoke_all(self, agent_id: str, reason: str):
        """Immediately invalidate ALL credentials for an agent."""
        self.db.update("agent_credentials",
                       {"status": "revoked", "revoke_reason": reason},
                       where={"agent_id": agent_id})
```

**Key principles:**

- Store only the hash of secrets, never the plaintext
- Set an automatic rotation schedule (cron job or scheduler)
- Any decommission or suspension must trigger immediate `revoke_all`
- Keep a credential history for auditing but mark old ones as `revoked`

---

## Step 7 — Build the Audit Log

The audit log is the **immutable record** of everything an agent does. It must be write-only (append-only), tamper-evident, and structured for querying.

### Audit Log Schema

```sql
CREATE TABLE agent_audit_log (
    log_id          TEXT PRIMARY KEY,
    agent_id        TEXT NOT NULL,
    owner_id        TEXT NOT NULL,
    event_type      TEXT NOT NULL,      -- e.g. "api_call", "permission_denied"
    resource        TEXT,               -- e.g. "tickets:ticket_123"
    action          TEXT,               -- e.g. "classify"
    outcome         TEXT NOT NULL,      -- "success" | "denied" | "error"
    ip_address      INET,
    session_token   TEXT,               -- jti from the JWT (for correlation)
    payload_summary JSONB,              -- redacted summary, NOT full payload
    recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent deletions and updates at the database level
CREATE RULE no_update_audit AS ON UPDATE TO agent_audit_log DO INSTEAD NOTHING;
CREATE RULE no_delete_audit AS ON DELETE TO agent_audit_log DO INSTEAD NOTHING;
```

### Audit Logger

```python
class AuditLogger:
    def record(self, agent_id: str, event_type: str,
               resource: str = None, action: str = None,
               outcome: str = "success", context: dict = None):

        entry = {
            "log_id": generate_agent_id("log"),
            "agent_id": agent_id,
            "owner_id": registry.get(agent_id).owner_id,
            "event_type": event_type,
            "resource": resource,
            "action": action,
            "outcome": outcome,
            "payload_summary": self._redact(context or {}),
            "recorded_at": datetime.utcnow().isoformat()
        }
        self.db.insert("agent_audit_log", entry)

    def _redact(self, context: dict) -> dict:
        """Strip PII and sensitive fields before logging."""
        sensitive = {"password", "token", "secret", "ssn", "credit_card"}
        return {k: "[REDACTED]" if k.lower() in sensitive else v
                for k, v in context.items()}

    def query(self, agent_id: str = None, event_type: str = None,
              since: datetime = None) -> list:
        """Query the audit log for investigation or compliance."""
        filters = {}
        if agent_id: filters["agent_id"] = agent_id
        if event_type: filters["event_type"] = event_type
        if since: filters["recorded_at__gte"] = since
        return self.db.query("agent_audit_log", filters)
```

---

## Step 8 — Lifecycle Management

Every agent identity moves through a defined lifecycle. Automate the transitions:

```
PROVISIONED → ACTIVE → SUSPENDED → ACTIVE (if reinstated)
                  ↓
          DECOMMISSIONED (terminal — no recovery)
```

### Automated Expiry Check

```python
import schedule

def expire_stale_agents():
    """Run periodically — decommission agents past their expiry date."""
    expired = db.query("""
        SELECT agent_id FROM agent_identities
        WHERE status = 'active'
        AND expires_at IS NOT NULL
        AND expires_at < NOW()
    """)
    for row in expired:
        registry.decommission(
            row["agent_id"],
            reason="auto_expired",
            actor="system"
        )

schedule.every(15).minutes.do(expire_stale_agents)
```

### Provisioning Workflow

```python
def provision_new_agent(spec: dict, requested_by: str) -> dict:
    """Full provisioning flow with validation and credential issuance."""

    # 1. Validate and build the identity object
    identity = AgentIdentity(**spec)

    # 2. Validate requested permissions are within allowed scope for this type
    allowed = PERMISSION_POLICY[identity.type]
    unauthorized = set(identity.permissions) - set(allowed)
    if unauthorized:
        raise ValueError(f"Permissions not allowed for type '{identity.type}': {unauthorized}")

    # 3. Register the identity
    agent = registry.provision(identity, created_by=requested_by)

    # 4. Issue initial credentials
    credential = cred_manager.issue(agent.agent_id)

    # 5. Log the provisioning event
    audit_log.record(
        agent_id=agent.agent_id,
        event_type="agent_provisioned",
        action="provision",
        outcome="success",
        context={"requested_by": requested_by, "type": agent.type}
    )

    return {
        "agent_id": agent.agent_id,
        "credential": credential,   # Return ONCE — store securely in calling system
        "expires_at": agent.expires_at
    }
```

---

## Step 9 — Runtime Integration

This is where agent identity meets actual agent execution. Every agent process must **inject its identity** at startup and **attach it to every action**.

### Agent Initialization Pattern

```python
class IdentifiedAgent:
    """Base class — all agents inherit from this to get identity-aware execution."""

    def __init__(self, agent_id: str, credential_key: str):
        # Authenticate at startup
        self.token = issue_agent_token_from_key(agent_id, credential_key)
        self.claims = verify_agent_token(self.token)
        self.agent_id = self.claims["sub"]
        self.permissions = self.claims["permissions"]

    def call_tool(self, tool_name: str, resource: str, **kwargs):
        """Every tool call goes through identity-aware dispatch."""
        required_permission = TOOL_PERMISSION_MAP[tool_name]

        # Authorization check before execution
        authz.require(self.agent_id, required_permission)

        # Execute
        try:
            result = tools[tool_name](**kwargs)
            audit_log.record(self.agent_id, "tool_call",
                             resource=resource, action=tool_name,
                             outcome="success")
            return result
        except Exception as e:
            audit_log.record(self.agent_id, "tool_call",
                             resource=resource, action=tool_name,
                             outcome="error", context={"error": str(e)})
            raise

# Usage:
agent = IdentifiedAgent(
    agent_id="agt_01J9K2XZ4P8QRVW3MNBD5T6YCH",
    credential_key=os.getenv("AGENT_KEY")   # From secure secret store
)
agent.call_tool("classify_ticket", resource="tickets:ticket_987", ticket_id="987")
```

---

## Step 10 — Security Hardening

Once the core system is built, apply these hardening practices:

**Credential storage for agents:** Never hardcode credentials in agent code. Use a secrets manager:

```python
# Bad
AGENT_KEY = "sk-abc123..."

# Good — pull from Vault, AWS Secrets Manager, or similar at runtime
import boto3
client = boto3.client("secretsmanager")
AGENT_KEY = client.get_secret_value(SecretId="prod/agents/support-classifier")["SecretString"]
```

**Principle of least privilege:** Audit the `permissions` array of every active agent quarterly. Remove any permission that hasn't appeared in the audit log for 30+ days.

**Anomaly detection:** Alert on these patterns in the audit log:

```python
ALERT_RULES = [
    # Same agent from two different IPs within 5 minutes
    "SELECT agent_id FROM agent_audit_log GROUP BY agent_id, DATE_TRUNC('minute', recorded_at) ...",

    # Permission denied rate exceeds 5% for any agent in last hour
    "SELECT agent_id, COUNT(*) FILTER (WHERE outcome='denied') / COUNT(*)::float as deny_rate ...",

    # Any agent accessing resources outside its declared task scope
]
```

**Token binding:** Bind tokens to a specific session context (IP, task ID) and reject if context doesn't match.

**Separation of duties:** The service that issues credentials should not be the same service that verifies them. Keep the signing key strictly isolated.

---

## Summary: The Full Stack

```
        ┌─────────────────────────────────────────────┐
        │                Your AI Agent                  │
        │     (Inherits from IdentifiedAgent base class)│
        └─────────────────────────────────────────────┘
                          │ authenticates with
                          ▼
        ┌─────────────────────────────────────────────┐
        │                Identity Service               │
        │  ┌───────────┐ ┌───────────┐ ┌─────────────┐ │
        │  │ Registry  │ │Auth / Token│ │ Credential Mgr│ │
        │  │ (Postgres)│ │  Service   │ │ (rotate/revoke)│ │
        │  └───────────┘ └───────────┘ └─────────────┘ │
        └─────────────────────────────────────────────┘
                          │ logs all actions to
                          ▼
        ┌─────────────────────────────────────────────┐
        │      Append-Only Audit Log (Postgres)         │
        │   agent_id · event · resource · outcome · ts  │
        └─────────────────────────────────────────────┘
                          │ queried by
                          ▼
        ┌─────────────────────────────────────────────┐
        │       Monitoring / Compliance / Alerting      │
        │ (anomaly detection, expiry enforcement, dashboards)│
        └─────────────────────────────────────────────┘
```

*Built with Python + PostgreSQL examples. The same architecture applies in Node.js, Go, or any cloud-native stack. For enterprise deployments, consider Microsoft Entra Agent ID, HashiCorp Vault, or AWS IAM Roles for the credential and auth layers rather than building those from scratch.*
