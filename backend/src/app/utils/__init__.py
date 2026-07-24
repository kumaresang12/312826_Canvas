# utils package

# Header names whose values must never appear in log output.
_CREDENTIAL_HEADER_NAMES: frozenset[str] = frozenset({"authorization", "x-api-key"})


def redact_headers(headers: dict) -> dict:
    """Return a copy of *headers* with credential values replaced by a redaction marker.

    Builds a new dict via a comprehension so sensitive values (e.g. Bearer
    tokens, API keys) never flow into the returned mapping.  This is
    intentionally different from the copy-then-overwrite pattern, which
    CodeQL's taint-tracking analysis does not recognise as a sanitiser.
    """
    return {
        k: "***REDACTED***" if k.lower() in _CREDENTIAL_HEADER_NAMES else v
        for k, v in headers.items()
    }
