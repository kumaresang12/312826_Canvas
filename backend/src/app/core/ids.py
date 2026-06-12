"""Centralized, prefixed, time-sortable ID generation for the Agent Identity System.

IDs follow the form ``{prefix}_{ULID}`` where the ULID is a 26-character
Crockford base32 string that is lexicographically sortable by creation time. Each
entity type carries its own prefix for instant visual identification:

    agt_01J9K2XZ4P8QRVW3MNBD5T6YCH    (agent)
    cred_01J9K2XZ4P8QRVW3MNBD5T6YCH   (credential)
    tok_01J9K2XZ4P8QRVW3MNBD5T6YCH    (token)
    aud_01J9K2XZ4P8QRVW3MNBD5T6YCH    (audit record)

See ``docs/agent-identity/agent-identity-implementation-plan.md`` (Phase 0/1).
"""

from __future__ import annotations

import re

from ulid import ULID

# Per-entity prefixes (never reuse across entity types).
AGENT_ID_PREFIX = "agt"
CREDENTIAL_ID_PREFIX = "cred"
TOKEN_ID_PREFIX = "tok"
AUDIT_ID_PREFIX = "aud"

# Crockford base32 alphabet excludes I, L, O, U to avoid ambiguity.
_ULID_BODY = r"[0-9A-HJKMNP-TV-Z]{26}"
_PREFIX_RE = re.compile(r"^[a-z][a-z0-9]*$")


def generate_prefixed_id(prefix: str) -> str:
    """Return a new ``{prefix}_{ULID}`` identifier.

    Raises ``ValueError`` if the prefix is not a short lowercase token.
    """
    if not prefix or not _PREFIX_RE.match(prefix):
        raise ValueError(f"Invalid id prefix: {prefix!r}")
    return f"{prefix}_{ULID()}"


def id_pattern(prefix: str) -> str:
    """Return the validation regex for a given prefix (anchored)."""
    return rf"^{re.escape(prefix)}_{_ULID_BODY}$"


def is_valid_prefixed_id(value: str, prefix: str) -> bool:
    """Return True if ``value`` is a well-formed id for ``prefix``."""
    return bool(re.match(id_pattern(prefix), value or ""))


def generate_agent_public_id() -> str:
    return generate_prefixed_id(AGENT_ID_PREFIX)


def generate_credential_id() -> str:
    return generate_prefixed_id(CREDENTIAL_ID_PREFIX)


def generate_token_id() -> str:
    return generate_prefixed_id(TOKEN_ID_PREFIX)


def generate_audit_id() -> str:
    return generate_prefixed_id(AUDIT_ID_PREFIX)
