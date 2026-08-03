import json
import logging
import uuid
import copy
import re
from typing import Any, Tuple
from uuid import UUID
from datetime import datetime, timezone
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlparse, urlunparse

import httpx

from sqlmodel import Session, select, desc

from app.db.engine import engine
from app.db.models import JourneyDraft
from app.services.visualization_service import VisualizationService
from app.helpers.conversation_helpers import log_conversation_message as _base_log_conversation_message

logger = logging.getLogger(__name__)


# Matches SCP-style SSH URLs: [user@]host:path  (e.g. git@github.com:org/repo.git)
# The host part is everything between an optional "user@" prefix and the first ":".
# The negative-lookahead (?!//) prevents matching scheme separators like "https://".
_SCP_HOST_RE = re.compile(r'^(?:[^@\s]+@)?([a-zA-Z0-9._-]+):(?!//)')


def _detect_source_type(repo_url: str) -> str:
    """Return 'github' or 'gitlab' based on the correctly parsed hostname of *repo_url*.

    Handles all common repository URL forms:
    - HTTPS/HTTP/SSH/Git with scheme  e.g. https://github.com/org/repo
    - Scheme-less                     e.g. github.com/org/repo
    - SCP-style SSH                   e.g. git@github.com:org/repo.git

    Uses urlparse (plus a scheme prefix for scheme-less URLs and a regex for
    SCP-style SSH) so the check is not fooled by 'github.com' appearing as a
    path segment or as a prefix of an attacker-controlled hostname.
    """
    url = (repo_url or "").strip()
    if not url:
        return "gitlab"

    if "://" not in url:
        # SCP-style SSH: [user@]host:path  — extract host directly via regex.
        m = _SCP_HOST_RE.match(url)
        if m:
            hostname = m.group(1).lower().rstrip(".")
        else:
            # Scheme-less HTTPS-style: prepend a scheme so urlparse works.
            hostname = (urlparse("https://" + url).hostname or "").lower().rstrip(".")
    else:
        hostname = (urlparse(url).hostname or "").lower().rstrip(".")

    if hostname == "github.com" or hostname.endswith(".github.com"):
        return "github"
    return "gitlab"


async def fetch_presigned_url_content(presigned_url: str, timeout_seconds: int = 30) -> dict | None:
    """Fetch and parse JSON from a presigned URL."""
    if not isinstance(presigned_url, str) or not presigned_url.strip():
        return None

    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            response = await client.get(presigned_url)
            response.raise_for_status()
            payload = response.json()
            if isinstance(payload, dict):
                return payload
    except Exception as exc:
        logger.warning("Failed to fetch presigned result_url: %s", exc)

    return None


_NON_REVERSE_JSON_TO_MARKDOWN_SYSTEM_PROMPT = """You are a technical documentation formatter.
You will receive a JSON payload and must return clean markdown only.

Rules:
- Output only markdown. No JSON code fences unless required for small snippets.
- Preserve facts exactly from input JSON; do not invent fields.
- Prefer this structure when data is present:
  1) # Title
  2) ## Summary
  3) ## API Overview (counts and key details)
  4) ## Data Models
  5) ## Backend Plan
  6) ## Frontend Plan
  7) ## Architecture Overview
  8) ## Signals (contract_ready, counts, done_functionalities)
- Use tables for compact key/value content and bullets for lists.
- If a section is missing in input, omit it.
"""


def _strip_markdown_code_fences(markdown: str) -> str:
    """Remove surrounding markdown code fences if the model wraps output."""
    if not isinstance(markdown, str):
        return ""

    text = markdown.strip()
    if not text.startswith("```"):
        return text

    lines = text.splitlines()
    if len(lines) >= 2 and lines[0].startswith("```") and lines[-1].strip() == "```":
        return "\n".join(lines[1:-1]).strip()

    return text


async def _format_non_reverse_payload_markdown_with_llm(payload: dict[str, Any]) -> str | None:
    """Use the configured LLM to convert a generic JSON payload into readable markdown."""
    if not isinstance(payload, dict) or not payload:
        return None

    try:
        from app.core.llm_client import LLMClient  # local import to avoid circular deps

        llm_client = LLMClient()
        user_prompt = json.dumps(payload, ensure_ascii=False, indent=2)
        markdown = await llm_client.complete(
            messages=[
                {"role": "system", "content": _NON_REVERSE_JSON_TO_MARKDOWN_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt},
            ]
        )
        if isinstance(markdown, str) and markdown.strip():
            return _strip_markdown_code_fences(markdown)
    except Exception as exc:
        logger.warning("LLM formatting failed for non-reverse payload: %s", exc)

    return None


async def _select_non_reverse_markdown_from_payload(payload: dict[str, Any]) -> str:
    """Pick markdown for non-reverse step outputs.

    For the non-reverse presigned payload contract, prefer the explicit `specs`
    field because IH now guarantees it already contains rendered markdown.
    Fall back to known markdown/html wrapper keys only if `specs` is absent.
    If no markdown-like field exists, use LLM to format the full JSON payload.
    """
    if not isinstance(payload, dict):
        logger.debug("Non-reverse markdown selector: payload is not a dict; returning empty string")
        return ""

    payload_keys = list(payload.keys())
    logger.info(
        "Non-reverse markdown selector start | keys=%s key_count=%s has_openapi_doc=%s has_data_models=%s has_backend_plan=%s has_frontend_plan=%s",
        payload_keys[:12],
        len(payload_keys),
        "openapi_doc" in payload,
        "data_models" in payload,
        "backend_plan" in payload,
        "frontend_plan" in payload,
    )

    specs_output = payload.get("specs")
    if isinstance(specs_output, str) and specs_output.strip():
        logger.info(
            "Non-reverse markdown selector: using specs field directly (chars=%s), skipping LLM",
            len(specs_output),
        )
        return specs_output

    md_output = payload.get("md_content")
    if isinstance(md_output, str) and md_output.strip():
        logger.info(
            "Non-reverse markdown selector: using md_content field directly (chars=%s), skipping LLM",
            len(md_output),
        )
        return md_output

    html_output = payload.get("html_content")
    if isinstance(html_output, str) and html_output.strip():
        logger.info(
            "Non-reverse markdown selector: using html_content field as markdown fallback (chars=%s), skipping LLM",
            len(html_output),
        )
        return html_output

    wrapped = payload.get("visualization_output")
    if isinstance(wrapped, str) and wrapped.strip():
        logger.info(
            "Non-reverse markdown selector: using visualization_output wrapper (chars=%s), skipping LLM",
            len(wrapped),
        )
        return wrapped

    logger.info(
        "Non-reverse markdown selector: no direct markdown fields found; invoking LLM formatter"
    )
    llm_markdown = await _format_non_reverse_payload_markdown_with_llm(payload)
    if isinstance(llm_markdown, str) and llm_markdown.strip():
        logger.info(
            "Non-reverse markdown selector: LLM formatter returned markdown (chars=%s)",
            len(llm_markdown),
        )
        return llm_markdown

    logger.warning(
        "Non-reverse markdown selector: LLM returned empty/none; falling back to pretty JSON"
    )
    return json.dumps(payload, ensure_ascii=False, indent=2)


async def _resolve_result_url_wrapped_markdown(md_output: Any) -> str | None:
    """Resolve markdown wrappers like {"result_url":"..."} into fetched content.

    IH/build tools may return md_content as a JSON string whose real content is
    available via a presigned result_url. This helper dereferences that URL and
    returns a renderable markdown/string payload.
    """
    if not isinstance(md_output, str) or not md_output.strip():
        return None

    try:
        parsed_md = json.loads(md_output)
    except Exception:
        return None

    if not isinstance(parsed_md, dict):
        return None

    result_url = parsed_md.get("result_url")
    if not isinstance(result_url, str) or not result_url.strip():
        return None

    fetched_payload = await fetch_presigned_url_content(result_url.strip())
    if not isinstance(fetched_payload, dict):
        logger.warning("md_content.result_url fetch failed or returned non-object payload")
        return None

    return await _select_non_reverse_markdown_from_payload(fetched_payload)


def _normalize_reverse_payload_to_legacy_shape(payload: dict) -> dict:
    """Build legacy-compatible fields so existing reverse viz logic can run unchanged."""
    if not isinstance(payload, dict):
        return payload

    normalized = copy.deepcopy(payload)

    stage_source = (
        (((normalized.get("stage_artifacts") or {}).get("ingestion") or {}).get("snapshot") or {}).get("source")
        or {}
    )
    output_results = normalized.get("output_results") or []

    git_pr_indexes = [
        idx
        for idx, item in enumerate(output_results)
        if isinstance(item, dict) and str(item.get("kind") or "").strip().lower() == "git_pr"
    ]
    selected_git_pr_idx = git_pr_indexes[1] if len(git_pr_indexes) >= 2 else (git_pr_indexes[0] if git_pr_indexes else None)

    branch_from_git_pr = ""
    if selected_git_pr_idx is not None:
        selected = output_results[selected_git_pr_idx]
        branch_from_git_pr = (selected.get("branch") or "").strip()

        # Keep core extraction logic unchanged by placing selected git_pr first.
        reordered = [selected] + [
            item for i, item in enumerate(output_results) if i != selected_git_pr_idx
        ]
        normalized["output_results"] = reordered

    repo_url = (stage_source.get("url") or "").rstrip("/")
    branch = branch_from_git_pr or (stage_source.get("branch") or "")
    pat_token = stage_source.get("token")

    if repo_url:
        source_type = _detect_source_type(repo_url)
        normalized["source"] = {
            "repoUrl": repo_url,
            "branch": branch,
            "patToken": pat_token,
            "type": source_type,
        }
        normalized.setdefault("repoUrl", repo_url)
        normalized.setdefault("branch", branch)
        if pat_token:
            normalized["pat_token"] = pat_token

    if normalized.get("run_id") and not normalized.get("runId"):
        normalized["runId"] = normalized.get("run_id")

    result_obj = normalized.get("result") if isinstance(normalized.get("result"), dict) else {}

    ingestion = ((normalized.get("stage_artifacts") or {}).get("ingestion") or {})
    if ingestion and not result_obj.get("ingestion"):
        result_obj["ingestion"] = ingestion

    if not result_obj.get("documentation"):
        doc_md = ((normalized.get("stage_artifacts") or {}).get("doc_synthesis") or {}).get("markdown")
        if isinstance(doc_md, str) and doc_md.strip():
            result_obj["documentation"] = {"documentationMarkdown": doc_md}

    if result_obj:
        normalized["result"] = result_obj

    return normalized


def _truncate_for_log(value, max_len: int = 240) -> str:
    """Return a safe, bounded string representation for logs."""
    try:
        text = str(value)
    except Exception:
        text = "<unprintable>"
    if len(text) <= max_len:
        return text
    return text[: max_len - 3] + "..."


def _get_flow_steps_for_lookup(flow_json: dict | None) -> list[dict]:
    if not isinstance(flow_json, dict):
        return []

    flat_steps = [step for step in list(flow_json.get("steps") or []) if isinstance(step, dict)]
    if flat_steps:
        return flat_steps

    nested_steps: list[dict] = []
    for phase in list(flow_json.get("phases") or []):
        if not isinstance(phase, dict):
            continue
        for subphase in list(phase.get("subPhases") or []):
            if not isinstance(subphase, dict):
                continue
            for step in list(subphase.get("steps") or []):
                if isinstance(step, dict):
                    nested_steps.append(step)

    return nested_steps


def infer_visualization_type(content: str) -> str:
    """Infer visualization type from text content.

    Markdown is checked first. HTML is only returned when HTML tags are found
    AND no markdown structural patterns exist — this prevents false positives
    from HTML-like tags inside fenced code blocks (e.g. JSX snippets).
    """
    if not isinstance(content, str):
        return "markdown"

    text = content.strip()
    if not text:
        return "markdown"

    markdown_patterns = [
        r"(?m)^\s{0,3}#{1,6}\s+\S+",  # headings
        r"(?m)^\s{0,3}[-*+]\s+\S+",   # unordered list
        r"(?m)^\s{0,3}\d+\.\s+\S+",   # ordered list
        r"(?m)^\s*\|.+\|\s*$",         # table row
        r"\[[^\]]+\]\([^)]+\)",         # markdown link
        r"(?m)^\s*```",                 # fenced code block
        r"(?m)^\s*>\s+\S+",            # blockquote
    ]

    has_markdown = any(re.search(pattern, text) for pattern in markdown_patterns)
    if has_markdown:
        return "markdown"

    # Only classify as HTML when there are actual HTML tags and no markdown structure.
    # Require tag-like shape with alphabetic tag name to avoid matching things like "<5%".
    html_tag_pattern = re.compile(r"<\s*/?\s*[a-zA-Z][a-zA-Z0-9:-]*(?:\s+[^<>]*?)?\s*/?>")
    if html_tag_pattern.search(text):
        return "html"

    # Plain text with no recognisable structure is treated as markdown.
    return "markdown"


_SOURCE_CODE_DATA_FIELDS = (
    "source",
    "build_number",
    "project_name",
    "gitlab_enabled",
    "gitlab_project_id",
    "gitlab_repo_url",
    "gitlab_branch",
    "gitlab_namespace",
    "gitlab_project_url",
)

_GITHUB_SOURCE_CODE_DATA_FIELDS = (
    "source",
    "build_number",
    "project_name",
    "github_enabled",
    "github_project_id",
    "github_repo_url",
    "github_branch",
)

_APP_URL_DATA_FIELDS = (
    "health_check",
    "message",
    "app_url",
)


def _has_github_repo_markers(payload: dict) -> bool:
    """Return True when payload has non-empty github repo url and branch markers."""
    return (
        isinstance(payload.get("github_repo_url"), str)
        and bool(payload.get("github_repo_url").strip())
        and isinstance(payload.get("github_branch"), str)
        and bool(payload.get("github_branch").strip())
    )


def _ensure_github_enabled_flag(payload: dict) -> dict:
    """Set github_enabled=True when GitHub markers exist but explicit flags are missing."""
    if not isinstance(payload, dict):
        return payload

    if (
        payload.get("gitlab_enabled") is not True
        and payload.get("github_enabled") is not True
        and _has_github_repo_markers(payload)
    ):
        payload["github_enabled"] = True
    return payload


def _extract_github_project_id_from_url(repo_url: str | None) -> str:
    if not isinstance(repo_url, str):
        return ""

    url_text = repo_url.strip().strip('"').strip("'")
    if not url_text:
        return ""

    parsed = urlparse(url_text)
    path_text = parsed.path if parsed.scheme else url_text
    parts = [part for part in path_text.strip("/").split("/") if part]
    if len(parts) < 2:
        return ""

    owner = parts[0]
    repo_name = parts[1].removesuffix(".git")
    if not owner or not repo_name:
        return ""

    return f"{owner}/{repo_name}"



def extract_source_code_visualization(parsed: dict) -> dict | None:
    """If *parsed* contains a GitHub or GitLab source marker, return a source-code visualization dict.

    Returns a dict with keys ``visualization_type``, ``data``, ``raw_output``,
    or None if the payload is not a source-code build result.
    """
    if not isinstance(parsed, dict):
        return None

    has_github_repo_markers = _has_github_repo_markers(parsed)

    if (
        parsed.get("gitlab_enabled") is not True
        and parsed.get("github_enabled") is not True
        and not has_github_repo_markers
    ):
        return None

    raw_output = copy.deepcopy(parsed)
    raw_output = _ensure_github_enabled_flag(raw_output)

    if raw_output.get("gitlab_enabled") is True:
        gitlab_project_id = raw_output.get("gitlab_project_id")
        if gitlab_project_id in (None, ""):
            raw_output["gitlab_project_id"] = ""
        raw_output["source"] = "gitlab"

        data = {k: raw_output.get(k) for k in _SOURCE_CODE_DATA_FIELDS}
        if data.get("gitlab_project_id") is None:
            data["gitlab_project_id"] = ""
    else:
        github_repo_id = raw_output.get("github_project_id")
        if github_repo_id in (None, ""):
            github_repo_id = raw_output.get("github_repo_id")
        if github_repo_id in (None, ""):
            github_repo_id = _extract_github_project_id_from_url(
                raw_output.get("github_repo_url") or raw_output.get("github_project_url")
            )
        raw_output["github_project_id"] = str(github_repo_id or "")
        raw_output["source"] = "github"

        data = {k: raw_output.get(k) for k in _GITHUB_SOURCE_CODE_DATA_FIELDS}
        if data.get("github_project_id") in (None, ""):
            data["github_project_id"] = raw_output.get("github_project_id") or ""

    return {
        "visualization_type": "source-code",
        "data": data,
        "raw_output": raw_output,
    }


def extract_app_url_visualization(parsed: dict) -> dict | None:
    """If *parsed* contains a non-null 'app_url' key, return an app-url visualization dict.

    Returns a dict with keys ``visualization_type``, ``data``, ``raw_output``,
    or None if the payload is not an app-url result.
    """
    if not isinstance(parsed, dict):
        return None
    app_url = parsed.get("app_url")
    if not app_url:  # None or empty string
        return None

    raw_output = copy.deepcopy(parsed)
    data = {k: raw_output.get(k) if raw_output.get(k) is not None else "" for k in _APP_URL_DATA_FIELDS}

    return {
        "visualization_type": "app-url",
        "data": data,
        "raw_output": raw_output,
    }


def extract_visualization_content(visualization_output: str | dict | None) -> dict:
    html_output = None
    md_output = None
    image_url = None
    fallback_content = visualization_output
    inferred_type = None

    try:
        if isinstance(visualization_output, str):
            viz_data = json.loads(visualization_output)
            if isinstance(viz_data, dict):
                # Prefer explicit content fields when present
                html_output = viz_data.get("html_content")
                md_output = viz_data.get("md_content")
                image_url = viz_data.get("image_url")

                if (html_output is None and md_output is None) and isinstance(viz_data.get("visualization_output"), str):
                    fallback_content = viz_data.get("visualization_output")
                elif html_output is None and md_output is None:
                    # keep original string as fallback if no clearer content found
                    fallback_content = visualization_output
            elif isinstance(viz_data, str):
                # Input can be a JSON-encoded plain string.
                fallback_content = viz_data
            else:
                fallback_content = visualization_output
        elif isinstance(visualization_output, dict):
            html_output = visualization_output.get("html_content")
            md_output = visualization_output.get("md_content")
            image_url = visualization_output.get("image_url")
            # If a single wrapper field holds the real content, extract it.
            if (html_output is None and md_output is None) and isinstance(visualization_output.get("visualization_output"), str):
                fallback_content = visualization_output.get("visualization_output")
            elif html_output is None and md_output is None:
                # fallback to serializing dict only when no clear string content exists
                try:
                    fallback_content = json.dumps(visualization_output)
                except Exception:
                    fallback_content = str(visualization_output)
    except (json.JSONDecodeError, TypeError):
        fallback_content = visualization_output

    if html_output is None and md_output is None and fallback_content is not None:
        if not isinstance(fallback_content, str):
            fallback_content = str(fallback_content)

        inferred_type = infer_visualization_type(fallback_content)
        if inferred_type == "html":
            html_output = fallback_content
        else:
            md_output = fallback_content

    logger.debug(
        "Visualization content extracted | input_type=%s html=%s markdown=%s image_url=%s inferred_type=%s",
        type(visualization_output).__name__,
        bool(html_output),
        bool(md_output),
        bool(image_url),
        inferred_type,
    )

    return {"html_output": html_output, "md_output": md_output, "image_url": image_url}


def normalize_image_url(image_url: str | None) -> str | None:
    """Normalize image URLs so markdown renderers and browsers handle them consistently."""
    if not image_url or not isinstance(image_url, str):
        return None

    url_text = image_url.strip()
    if not url_text:
        return None

    # Remove markdown destination wrappers if present.
    if url_text.startswith("<") and url_text.endswith(">"):
        url_text = url_text[1:-1].strip()

    parsed = urlparse(url_text)
    if not parsed.scheme or not parsed.netloc:
        return url_text

    normalized_path = quote(unquote(parsed.path), safe="/-._~")

    query_items = parse_qsl(parsed.query, keep_blank_values=True)
    if query_items:
        normalized_query = urlencode(query_items, doseq=True, safe="-._~")
    else:
        normalized_query = quote(unquote(parsed.query), safe="=&-._~")

    normalized_fragment = quote(unquote(parsed.fragment), safe="-._~")

    return urlunparse(
        (
            parsed.scheme,
            parsed.netloc,
            normalized_path,
            parsed.params,
            normalized_query,
            normalized_fragment,
        )
    )


def build_type_specific_raw_output(
    event_data: dict,
    visualization_type: str,
    html_output: str | None,
    md_output: str | None,
    image_url: str | None = None,
) -> dict:
    """Return a raw_output payload that only keeps content for the requested visualization type."""
    if not isinstance(event_data, dict):
        return {}

    raw_output = copy.deepcopy(event_data)

    if visualization_type == "markdown":
        filtered_content = {"md_content": md_output}
        if image_url:
            filtered_content["image_url"] = image_url
    else:
        filtered_content = {"html_content": html_output}

    filtered_content_json = json.dumps(filtered_content)

    def _replace_visualization_blob(container: dict, key: str) -> None:
        if key not in container:
            return

        current_value = container.get(key)
        if isinstance(current_value, dict):
            container[key] = filtered_content
            return

        # In current event payloads these fields are JSON strings, keep that shape.
        container[key] = filtered_content_json

    _replace_visualization_blob(raw_output, "output")
    _replace_visualization_blob(raw_output, "step_output")

    result_obj = raw_output.get("result")
    if isinstance(result_obj, dict):
        _replace_visualization_blob(result_obj, "output")

    return raw_output


def extract_reverse_engineering_visualization(parsed: dict) -> dict | None:
    """If parsed contains reverse/full-analysis mode, return a reverse-engineering visualization dict.

    Extracts documentationMarkdown when available. For full-analysis payloads this
    may be absent and markdown is expected to be generated by LLM later.
    Returns a dict with keys ``visualization_type``, ``data``, ``raw_output``, ``_full_payload``,
    or None if the payload is not a reverse-engineering result.
    """
    if not isinstance(parsed, dict):
        return None
    mode = parsed.get("mode")
    if mode not in ("reverse", "full-analysis"):
        return None

    markdown = None
    result = parsed.get("result")
    if isinstance(result, dict):
        documentation = result.get("documentation")
        if isinstance(documentation, dict):
            markdown = documentation.get("documentationMarkdown")

    if not markdown or not isinstance(markdown, str) or not markdown.strip():
        logger.debug(
            "Reverse markdown source missing in payload; markdown will be generated by LLM | mode=%s",
            mode,
        )
        markdown = ""

    # Source info may be nested under `source` object (new format) or top-level (old format)
    source_obj = parsed.get("source") or {}
    repo_url = source_obj.get("repoUrl") or parsed.get("repoUrl") or ""
    branch = source_obj.get("branch") or parsed.get("branch")
    pat_token = source_obj.get("patToken") or parsed.get("pat_token")
    source_type = (
        source_obj.get("type")
        or parsed.get("source_type")
        or _detect_source_type(repo_url)
    )

    metadata = {
        "source_type": source_type,
        "repo_id": parsed.get("repo_id"),
        "branch": branch,
        "repoUrl": repo_url,
        "runId": parsed.get("runId"),
    }

    # Exclude both old and new PAT fields from full_response
    full_response = {k: v for k, v in parsed.items() if k not in ("pat_token",)}
    if isinstance(full_response.get("source"), dict):
        src = dict(full_response["source"])
        src.pop("patToken", None)
        full_response["source"] = src

    raw_output = {
        "reverse_metadata": metadata,
        "full_response": full_response,
        "client_version": 0,
        "pat_token": pat_token,
    }

    return {
        "visualization_type": "markdown",
        "data": {"visualization_output": markdown.strip()},
        "raw_output": raw_output,
        "_full_payload": parsed,  # kept internally for LLM enhancement; not persisted directly
    }


def extract_reverse_source_code_visualization(parsed: dict) -> dict | None:
    """Build a source-code visualization row from a reverse engineering payload.

    Mirrors the shape saved by forward engineering so the FE code-editor component
    works identically. Returns None if the payload is neither mode=reverse nor
    mode=full-analysis, or if source info is unavailable.
    """
    if not isinstance(parsed, dict):
        return None

    mode = parsed.get("mode")
    if mode not in ("reverse", "full-analysis"):
        return None

    if mode == "full-analysis":
        ingestion = (parsed.get("result") or {}).get("ingestion") or {}
        snapshot = ingestion.get("snapshot") or {}
        source_obj = snapshot.get("source") or {}
        repo_url = (source_obj.get("url") or "").rstrip("/")
        # Prefer branch from output_results git_pr record when available.
        branch = ""
        output_results = parsed.get("output_results") or []
        if isinstance(output_results, list):
            for item in output_results:
                if not isinstance(item, dict):
                    continue
                if (item.get("kind") or "").strip().lower() != "git_pr":
                    continue
                candidate_branch = item.get("branch")
                if isinstance(candidate_branch, str) and candidate_branch.strip():
                    branch = candidate_branch.strip()
                    break

        if not branch:
            branch = source_obj.get("branch") or ""
        pat_token = source_obj.get("token")
        # Per current contract, full-analysis source is always GitHub.
        source_type = "github"
        run_id = parsed.get("run_id") or parsed.get("runId")
    else:
        source_obj = parsed.get("source") or {}
        repo_url = (source_obj.get("repoUrl") or parsed.get("repoUrl") or "").rstrip("/")
        branch = source_obj.get("branch") or parsed.get("branch") or ""
        source_type = (
            source_obj.get("type")
            or parsed.get("source_type")
            or _detect_source_type(repo_url)
        )
        pat_token = source_obj.get("patToken") or parsed.get("pat_token")
        run_id = parsed.get("runId") or parsed.get("run_id")

    if not repo_url:
        logger.debug("Reverse source-code visualization skipped: missing repo_url | mode=%s", mode)
        return None

    # Extract namespace and repo name from URL
    clean_url = repo_url.replace(".git", "")
    url_parts = [p for p in clean_url.split("/") if p]
    repo_name = url_parts[-1] if url_parts else ""
    namespace = url_parts[-2] if len(url_parts) >= 2 else ""
    # repo_id for API calls: use namespace/repo-name path (GitLab accepts this as project id)
    repo_id = parsed.get("repo_id") or (f"{namespace}/{repo_name}" if namespace else repo_name)

    if source_type == "github":
        data = {
            "gitlab_enabled": False,
            "github_enabled": True,
            "project_name": repo_name,
            "github_repo_url": clean_url,
            "github_branch": branch,
            "github_namespace": namespace,
            "github_project_id": repo_id,
            "github_project_url": f"{clean_url}/tree/{branch}" if branch else clean_url,
        }
    else:  # gitlab (default)
        resolved_project_id: str = repo_id
        if pat_token:
            try:
                from app.utils.gitlab_client import GitLabClient  # local import to avoid circular
                _gl = GitLabClient(private_token=pat_token)
                numeric_id = _gl.get_project_id(repo_id)
                if numeric_id is not None:
                    resolved_project_id = str(numeric_id)
                    logger.info(
                        "Resolved GitLab numeric project ID %s for path '%s'",
                        numeric_id,
                        repo_id,
                    )
            except Exception as _exc:
                logger.warning("Could not resolve GitLab numeric project ID for '%s': %s", repo_id, _exc)

        data = {
            "gitlab_enabled": True,
            "project_name": repo_name,
            "gitlab_repo_url": clean_url,
            "gitlab_branch": branch,
            "gitlab_namespace": namespace,
            "gitlab_project_id": resolved_project_id,
            "gitlab_project_url": f"{clean_url}/-/tree/{branch}" if branch else clean_url,
        }

    # Keep raw_output aligned with the original IH payload for debugging/audit.
    # Ensure a top-level `source` object exists for consumers that expect it.
    raw_output = copy.deepcopy(parsed)
    if not isinstance(raw_output.get("source"), dict):
        raw_output["source"] = {
            "repoUrl": clean_url,
            "branch": branch,
            "patToken": pat_token,
            "type": source_type,
        }
    # Also persist PAT in a top-level key for token resolvers that read raw_output.pat_token.
    if pat_token:
        raw_output["pat_token"] = pat_token

    logger.debug(
        "Reverse source-code visualization prepared | mode=%s source_type=%s repo_id=%s branch=%s",
        mode,
        source_type,
        _truncate_for_log(repo_id),
        _truncate_for_log(branch),
    )

    return {
        "visualization_type": "source-code",
        "data": data,
        "raw_output": raw_output,
    }


def _extract_reverse_eng_sections(payload: dict) -> str:
    """Pre-extract key sections from the IH JSON into labeled text blocks for the LLM prompt."""
    lines = []

    # --- repo context (source object takes priority over top-level fields) ---
    source_obj = payload.get("source") or {}
    repo_url = source_obj.get("repoUrl") or payload.get("repoUrl") or ""
    branch = source_obj.get("branch") or payload.get("branch") or "N/A"
    source_type = source_obj.get("type") or payload.get("source_type") or _detect_source_type(repo_url)
    repo_name = repo_url.rstrip("/").split("/")[-1].replace(".git", "") or "Repository"
    lines.append(f"REPO_NAME: {repo_name}")
    lines.append(f"REPO_URL: {repo_url}")
    lines.append(f"BRANCH: {branch}")
    lines.append(f"SOURCE_TYPE: {source_type}")
    lines.append(f"RUN_ID: {payload.get('runId', '')}")
    lines.append(f"INTENT: {payload.get('intent', '')}")
    lines.append(f"STATUS: {payload.get('status', '')}")
    lines.append("")

    # --- critic ---
    critic = payload.get("critic") or {}
    lines.append(f"CONFIDENCE_SCORE: {critic.get('confidenceScore', 'N/A')} / 100")
    for label, key in [
        ("UNSUPPORTED_CLAIMS", "unsupportedClaims"),
        ("MISSING_COVERAGE", "missingCoverage"),
        ("ISSUES", "issues"),
        ("CONTRADICTIONS", "contradictions"),
    ]:
        items = critic.get(key) or []
        lines.append(f"{label}:")
        lines.extend(f"  - {item}" for item in items) if items else lines.append("  None")
    lines.append("")

    # --- functional sections ---
    result = payload.get("result") or {}
    doc = result.get("documentation") or {}
    lines.append("FUNCTIONAL_SECTIONS:")
    for section in doc.get("sections") or []:
        lines.append(f"  ## {section.get('title', '')}")
        lines.append(f"  {section.get('body', '')}")
        lines.append("")

    # --- architectural patterns ---
    static = (result.get("technicalAppendix") or {}).get("staticAnalysis") or {}
    patterns = static.get("architecturalPatterns") or []
    lines.append("ARCHITECTURAL_PATTERNS:")
    lines.append("  Pattern | Detected | Confidence | Evidence")
    for p in patterns:
        evidence = "; ".join(p.get("evidence") or []) or "None"
        lines.append(f"  {p.get('pattern')} | {p.get('detected')} | {p.get('confidence')} | {evidence}")
    lines.append("")

    # --- static analysis gaps ---
    static_gaps = static.get("missingOrWeakAreas") or []
    lines.append("STATIC_ANALYSIS_GAPS:")
    lines.append("  Issue | Why It Matters | Confidence | Suggested Refinement")
    for g in static_gaps:
        lines.append(
            f"  {g.get('issue')} | {g.get('whyItMatters')} | {g.get('confidence')} | {g.get('suggestedNextRefinement')}"
        )
    conf_notes = static.get("confidenceNotes") or {}
    lines.append(f"  Overall static confidence: {conf_notes.get('overall', 'N/A')}")
    ev = conf_notes.get("evidenceCoverage") or {}
    lines.append(f"  Files analyzed: {ev.get('filesAnalyzed', 0)}, Key modules: {ev.get('keyModules', 0)}, API signals: {ev.get('apiSignals', 0)}")
    lines.append("")

    # --- runtime inference gaps ---
    runtime = (result.get("technicalAppendix") or {}).get("runtimeInference") or {}
    runtime_gaps = runtime.get("missingOrWeakAreas") or []
    lines.append("RUNTIME_INFERENCE_GAPS:")
    lines.append("  Issue | Why It Matters | Confidence | Suggested Refinement")
    for g in runtime_gaps:
        lines.append(
            f"  {g.get('issue')} | {g.get('whyItMatters')} | {g.get('confidence')} | {g.get('suggestedNextRefinement')}"
        )
    remediation = runtime.get("remediationNotes") or []
    lines.append("  REMEDIATION_NOTES:")
    for r in remediation:
        files = ", ".join(r.get("filesToInspect") or []) or "None"
        lines.append(f"    - [{r.get('issueType')}] {r.get('reason')} — Files: {files}")
    runtime_conf = runtime.get("confidenceNotes") or []
    lines.append("  RUNTIME_CONFIDENCE_NOTES:")
    for note in runtime_conf:
        lines.append(f"    - {note}")
    lines.append("")

    return "\n".join(lines)


_URL_CREDENTIALS_RE = re.compile(
    r"(https?://)([^:@\s]+:[^@\s]+@)",  # scheme + user:password@
    re.IGNORECASE,
)


def _redact_url_credentials(text: str) -> str:
    """Replace embedded credentials in URLs (https://user:token@host) with [REDACTED].

    Prevents PATs that git embeds in clone URLs from reaching the frontend or
    being stored in queryable fields.
    """
    return _URL_CREDENTIALS_RE.sub(r"\1[REDACTED]@", text)


def _redact_errors_in_payload(payload: dict) -> dict:
    """Return a shallow-copied payload with URL credentials stripped from error/message strings.

    Walks ``steps[].error`` and ``errors[].message`` — the two places IH embeds
    git-clone URLs that carry PATs.
    """
    result = dict(payload)

    if isinstance(result.get("steps"), list):
        redacted_steps = []
        for s in result["steps"]:
            if isinstance(s, dict) and s.get("error"):
                s = dict(s)
                s["error"] = _redact_url_credentials(str(s["error"]))
            redacted_steps.append(s)
        result["steps"] = redacted_steps

    if isinstance(result.get("errors"), list):
        redacted_errors = []
        for e in result["errors"]:
            if isinstance(e, dict) and e.get("message"):
                e = dict(e)
                e["message"] = _redact_url_credentials(str(e["message"]))
            redacted_errors.append(e)
        result["errors"] = redacted_errors

    return result


def _build_failure_markdown(full_payload: dict) -> str:
    """Return a structured Markdown report for a failed analysis run.

    Called instead of the LLM when the IH payload carries ``status=failed`` so
    the frontend always receives a readable report rather than raw JSON.
    PAT tokens are stripped from all error/message strings before rendering.
    """
    # Redact before any text is rendered into the report
    full_payload = _redact_errors_in_payload(full_payload)

    source_obj = full_payload.get("source") or {}
    ingestion_source = (((full_payload.get("result") or {}).get("ingestion") or {}).get("snapshot") or {}).get("source") or {}

    repo_url = (
        source_obj.get("repoUrl")
        or source_obj.get("url")
        or full_payload.get("repoUrl")
        or ingestion_source.get("url")
        or "N/A"
    )
    branch = (
        source_obj.get("branch")
        or full_payload.get("branch")
        or ingestion_source.get("branch")
        or "N/A"
    )
    source_type = (
        source_obj.get("type")
        or full_payload.get("source_type")
        or _detect_source_type(repo_url)
    ).upper()
    run_id = full_payload.get("runId") or full_payload.get("run_id") or "N/A"
    started_at = full_payload.get("startedAt") or full_payload.get("started_at") or "N/A"
    completed_at = full_payload.get("completedAt") or full_payload.get("completed_at") or "N/A"
    status = (full_payload.get("status") or "failed").upper()

    lines: list[str] = [
        "## Analysis Run - Failed",
        "",
        f"| Field | Value |",
        f"|-------|-------|",
        f"| Status | {status} |",
        f"| Repository | `{repo_url}` |",
        f"| Branch | `{branch}` |",
        f"| Source | {source_type} |",
        f"| Run ID | `{run_id}` |",
        f"| Started | {started_at} |",
        f"| Completed | {completed_at} |",
        "",
        "## Step Results",
        "",
    ]

    steps = full_payload.get("steps") or []
    if steps:
        lines += ["| Step | Status | Error |", "|------|--------|-------|"]
        for s in steps:
            step_name = s.get("step") or "unknown"
            step_status = s.get("status") or "unknown"
            err = (s.get("error") or "").replace("\n", " ").strip()
            # Trim long error messages for the table cell
            if len(err) > 120:
                err = err[:117] + "..."
            err_cell = f"`{err}`" if err else "—"
            lines.append(f"| {step_name} | {step_status} | {err_cell} |")
        lines.append("")

    errors = full_payload.get("errors") or []
    if errors:
        lines += ["## Errors", ""]
        for e in errors:
            if isinstance(e, dict):
                agent = e.get("agent") or e.get("step") or "unknown"
                msg = (e.get("message") or "").strip()
                at = e.get("at") or ""
                lines.append(f"**{agent}**{f' ({at})' if at else ''}")
                lines.append(f"> {msg}")
                lines.append("")
            elif isinstance(e, str):
                msg = e.strip()
                stage_match = re.search(r"stage\s+([^:\n]+)\s+failed", msg, re.IGNORECASE)
                stage_name = stage_match.group(1).strip() if stage_match else "pipeline"
                lines.append(f"**{stage_name}**")
                lines.append("```text")
                lines.append(msg)
                lines.append("```")
                lines.append("")

    lines += [
        "## Next Steps",
        "",
        "- Verify the branch name exists in the remote repository.",
        "- Confirm the PAT token has read access to the repository.",
        "- Re-trigger the reverse engineering step once the issue is resolved.",
    ]

    return "\n".join(lines)


_FULL_ANALYSIS_MARKDOWN_SYSTEM_PROMPT = """You are a technical report generator. When given any JSON analysis output from a code analysis, reverse engineering, or pipeline agent, you must automatically discover its structure and produce a clean, well-formatted markdown report.

## Core behavior

- Inspect the JSON structure first. Identify what kind of data it contains — do not assume a fixed schema.
- Group related fields into logical sections automatically. Use your judgment to determine what belongs together.
- Every value in the report must come directly from the JSON. Never invent, infer, or assume values not present.
- If a field is null, empty array, or missing — omit it silently. Never write "N/A", "unknown", or placeholder text.
- Numbers that are 0 are valid — always show them, never omit them.
- Never calculate, derive, or infer any status, health band, or indicator. Only show a status indicator if the JSON explicitly contains a status value for that field.

## Structure rules

Produce sections in this order of priority, only including a section if the JSON contains relevant data for it:

1. **Header** — the most identifying information: name, ID, status, timestamp. One line per field, bold labels.
2. **Status summary** — only if the JSON has an explicit status, mode, or health field. Render the raw value from the JSON. Map to a visual indicator only if the JSON value is unambiguous: ok/success/healthy = 🟢, degraded/warning/partial = 🟡, failed/error/critical = 🔴. If the value is ambiguous or numeric, render it as-is with no indicator.
3. **Pipeline or stages** — if the JSON has a list of stages, steps, or phases, render as a table with name and status columns. Only mark a stage as degraded if it explicitly appears in a degraded or failed list in the JSON. Do not infer stage status from any other field.
4. **Overview / identity** — key descriptive metadata (URL, branch, commit, domain, architecture style, language, framework). Render as a two-column table: Field | Value. Truncate hashes and IDs to 12 characters.
5. **Capabilities / features** — any list of capabilities, features, or key functions. Render as bullet points.
6. **Modules / components** — if the JSON has a list of modules, services, packages, or components, render as a table. Auto-detect the most useful columns from available fields (name, type, domain, file count, symbol count). Never add a status column unless the JSON provides an explicit status per module.
7. **Metrics** — any numeric counts, scores, or measurements. Render as a two-column table: Signal | Value. No status column unless the JSON explicitly provides one per metric.
8. **Health / quality signals** — any signals related to code quality, test coverage, documentation, security, dead code, coupling, or technical debt. Render as a two-column table: Signal | Value. Only add a Status column if the JSON explicitly provides a status value for each signal. Add a sub-table for individual items if the JSON contains a list of specific violations or candidates.
9. **Warnings / issues** — any list of errors, warnings, ungrounded claims, or failed checks. Show the first 5 as blockquotes in the format: > ⚠️ {message} — `{location}`. If there are more than 5, add a line: > _... and {N} more issues._
10. **Skipped / not detected** — any list of items that were skipped, not found, or not applicable. Render as bullet points with the reason.
11. **Narrative / review text** — any free-text review, semantic summary, or commentary fields. Render as a blockquote.
12. **Footer** — a single italicised line with the run ID and timestamp if available.

## Formatting rules

- Use GitHub-flavoured markdown throughout.
- Section headings use ## (h2). Sub-sections use ### (h3).
- All tables must have a header row and a separator row.
- Status indicators when explicitly present in JSON: 🟢 ok/healthy/none, 🟡 degraded/warning/partial, 🔴 failed/error/critical, ✅ passed, ⚠️ warning, — not applicable.
- Commit hashes, run IDs, and long hex strings: always truncate to first 12 characters and wrap in backticks.
- Percentages and scores: always round to 2 decimal places.
- Lists longer than 10 items: show first 10 and add _... and {N} more_ as the last line.
- Separate every section with a horizontal rule (---).
- Do not add any commentary, explanation, preamble, or conclusions outside the report structure.
- The very first line must be a # heading. The very last line must be the footer blockquote.
- Never repeat the same data in two sections.
- Boolean fields: render as ✅ yes / ❌ no.

## Auto-detection hints

Use these signals to identify what a field represents:
- Fields named: status, state, health, result → status indicator (only render if value is explicit)
- Fields named: url, source, repo, origin → repository identity
- Fields named: stages, steps, phases, pipeline → pipeline table
- Fields named: modules, components, packages, services → component table
- Fields named: capabilities, features, functions → bullet list
- Fields named: errors, issues, warnings, violations, ungrounded → warnings section
- Fields named: skipped, not_found, excluded → skipped section
- Fields named: score, confidence, coverage, ratio → metrics, render value only
- Fields named: review, summary, narrative, comment → blockquote
- Fields ending in _count, _total, _at, _sha, _id → metadata row
- Arrays of objects with a name/kind/source pattern → sub-table
- Boolean fields: render as ✅ yes / ❌ no"""


async def _llm_enhance_reverse_viz(
    step_id: uuid.UUID,
    journey_id,
    full_payload: dict,
    message_id: uuid.UUID | None = None,
) -> None:
    """Build pre-extracted sections, send to LLM for rich markdown, save as the single visualization record."""
    from app.core.llm_client import LLMClient  # local import to avoid circular deps

    def _resolve_fallback_markdown(payload: dict) -> str:
        """Best-effort markdown when LLM does not return usable content."""
        try:
            result = (payload or {}).get("result") or {}
            documentation = result.get("documentation") if isinstance(result, dict) else None
            if isinstance(documentation, dict):
                doc_md = documentation.get("documentationMarkdown")
                if isinstance(doc_md, str) and doc_md.strip():
                    return doc_md.strip()
        except Exception:
            pass

        mode_val = (payload or {}).get("mode") or "unknown"
        run_id = (payload or {}).get("runId") or (payload or {}).get("run_id") or "N/A"
        return (
            "## Analysis Report\n\n"
            "Structured markdown generation was unavailable for this run.\n\n"
            f"- Mode: {mode_val}\n"
            f"- Run ID: {run_id}\n"
            "- Status: Markdown fallback saved"
        )

    def _persist_markdown(markdown_text: str, payload: dict) -> None:
        source_obj = payload.get("source") or {}
        repo_url = source_obj.get("repoUrl") or payload.get("repoUrl") or ""
        branch = source_obj.get("branch") or payload.get("branch")
        pat_token = source_obj.get("patToken") or payload.get("pat_token")
        source_type = (
            source_obj.get("type")
            or payload.get("source_type")
            or _detect_source_type(repo_url)
        )
        metadata = {
            "source_type": source_type,
            "repo_id": payload.get("repo_id"),
            "branch": branch,
            "repoUrl": repo_url,
            "runId": payload.get("runId"),
        }

        full_response = {k: v for k, v in payload.items() if k not in ("pat_token",)}
        if isinstance(full_response.get("source"), dict):
            src = dict(full_response["source"])
            src.pop("patToken", None)
            full_response["source"] = src
        full_response = _redact_errors_in_payload(full_response)

        with Session(engine) as db:
            vis_service = VisualizationService(db)
            vis_service.store_visual_output(
                step_id=step_id,
                message_id=message_id,
                visualization_output={"visualization_output": markdown_text.strip()},
                visualization_type="markdown",
                raw_output={
                    "reverse_metadata": metadata,
                    "full_response": full_response,
                    "client_version": 0,
                    "pat_token": pat_token,
                },
                journey_id=journey_id,
            )

    try:
        llm_client = LLMClient()
        mode = (full_payload or {}).get("mode")
        logger.info(
            "Starting LLM markdown enhancement | step_id=%s journey_id=%s message_id=%s mode=%s",
            step_id,
            journey_id,
            message_id,
            mode,
        )
        if mode == "full-analysis":
            system_prompt = _FULL_ANALYSIS_MARKDOWN_SYSTEM_PROMPT
            user_prompt = json.dumps(full_payload, ensure_ascii=False, indent=2)
        else:
            system_prompt = (
                "You are a technical documentation expert. "
                "You will receive pre-extracted sections from a codebase reverse engineering analysis. "
                "Produce a SINGLE complete, well-structured Markdown report that includes ALL of the following sections — "
                "every section must appear even if the data says 'None':\n\n"
                "1. **Report Header** — H1 repo name, repo URL, run ID, intent, status\n"
                "2. **Analysis Confidence** — confidence score prominently, then unsupported claims, missing coverage, issues, contradictions as bullet lists\n"
                "3. **Functional Documentation** — all FUNCTIONAL_SECTIONS rendered as proper ## subsections with their content\n"
                "4. **Architectural Patterns** — Markdown table with columns: Pattern | Detected | Confidence | Evidence\n"
                "5. **Static Analysis Gaps** — Markdown table: Issue | Why It Matters | Confidence | Suggested Refinement; "
                "followed by overall confidence and coverage stats\n"
                "6. **Runtime Inference Gaps** — Markdown table: Issue | Why It Matters | Confidence | Suggested Refinement; "
                "followed by remediation notes and runtime confidence notes as bullet lists\n\n"
                "Formatting rules:\n"
                "- Use ## for top-level sections, ### for subsections\n"
                "- Use Markdown tables, bullet lists, and **bold** for key terms\n"
                "- Output ONLY the Markdown — no JSON, no code fences wrapping JSON, no explanatory text before or after"
            )
            user_prompt = _extract_reverse_eng_sections(full_payload)

        logger.debug(
            "LLM prompt prepared | step_id=%s mode=%s user_prompt_chars=%s",
            step_id,
            mode,
            len(user_prompt),
        )

        markdown = await llm_client.complete(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ]
        )

        if not markdown or not markdown.strip():
            logger.warning("LLM returned empty markdown for reverse-engineering step %s; saving fallback markdown", step_id)
            markdown = _resolve_fallback_markdown(full_payload)

        logger.debug(
            "LLM markdown generated | step_id=%s markdown_chars=%s",
            step_id,
            len(markdown),
        )

        _persist_markdown(markdown, full_payload)
        logger.info(
            "Reverse-engineering LLM markdown saved | step_id=%s journey_id=%s message_id=%s",
            step_id,
            journey_id,
            message_id,
        )
    except Exception as exc:
        logger.error(
            "LLM enhancement failed for reverse-engineering step %s: %s", step_id, exc, exc_info=True
        )
        try:
            fallback_markdown = _resolve_fallback_markdown(full_payload)
            _persist_markdown(fallback_markdown, full_payload)
            logger.info(
                "Fallback markdown saved after LLM failure | step_id=%s journey_id=%s message_id=%s",
                step_id,
                journey_id,
                message_id,
            )
        except Exception:
            logger.error(
                "Fallback markdown persistence also failed | step_id=%s",
                step_id,
                exc_info=True,
            )



async def save_visualization_for_step(
    message_id: str,
    project_id,
    event_data: dict,
    chat_id: str | None = None,
) -> Tuple[bool, UUID | None]:
    """Find matching step in latest JourneyDraft for project_id and persist visualization outputs.

    For reverse-engineering payloads (mode=reverse), awaits the LLM call before returning
    so the caller can emit the step-completed SSE only after the visualization is saved.

    Returns (saved_flag, uuid_step)
    """
    visualization_saved = False
    uuid_step = None

    logger.info(
        "save_visualization_for_step called | message_id=%s project_id=%s chat_id=%s event_step_id=%s",
        message_id,
        project_id,
        chat_id,
        _truncate_for_log(event_data.get("step_id")),
    )

    try:
        with Session(engine) as session:
            journey = None

            journey_id_in = (event_data.get("journey_id") or (event_data.get("metadata") or {}).get("journey_id"))
            # Prefer explicit chat_id passed from the streaming context, then fall back to event metadata
            chat_id_in = (
                chat_id
                or event_data.get("chat_id")
                or (event_data.get("metadata") or {}).get("chat_id")
                or (event_data.get("metadata") or {}).get("session_id")
            )

            if chat_id_in:
                try:
                    c_uuid = uuid.UUID(str(chat_id_in))
                    from app.db.models import JourneyChatSession

                    statement = (
                        select(JourneyDraft)
                        .join(JourneyChatSession, JourneyChatSession.journey_id == JourneyDraft.journey_id)
                        .where(JourneyChatSession.chat_id == c_uuid)
                        .order_by(desc(JourneyDraft.updated_at))
                    )
                    journey = session.exec(statement).first()
                    if journey:
                        logger.debug("Found JourneyDraft by chat_id %s (preferred chat_id=%s)", chat_id_in, chat_id)
                except Exception:
                    logger.debug("Failed to lookup JourneyDraft by chat_id", exc_info=True)

            if journey is None and journey_id_in:
                try:
                    j_uuid = uuid.UUID(str(journey_id_in))
                    statement = (
                        select(JourneyDraft)
                        .where(JourneyDraft.journey_id == j_uuid)
                        .order_by(desc(JourneyDraft.updated_at))
                    )
                    journey = session.exec(statement).first()
                    if journey:
                        logger.debug("Found JourneyDraft by journey_id %s", journey_id_in)
                except Exception:
                    logger.debug("Failed to lookup JourneyDraft by journey_id", exc_info=True)

            if journey is None and project_id:
                try:
                    proj_uuid = uuid.UUID(str(project_id))
                    statement = (
                        select(JourneyDraft)
                        .where(JourneyDraft.project_id == proj_uuid)
                        .order_by(desc(JourneyDraft.updated_at))
                    )
                    journey = session.exec(statement).first()
                    if journey:
                        logger.debug("Found JourneyDraft by project_id %s", project_id)
                except Exception:
                    logger.debug("Failed to lookup JourneyDraft by project_id", exc_info=True)

            if journey is None:
                logger.warning(
                    "No JourneyDraft resolved | message_id=%s project_id=%s journey_id_in=%s chat_id_in=%s",
                    message_id,
                    project_id,
                    _truncate_for_log(journey_id_in),
                    _truncate_for_log(chat_id_in),
                )

            journey_id_val = None
            flow_json = None
            step_uuid = None

            if journey:
                journey_id_val = getattr(journey, "journey_id", None)
                flow_json = getattr(journey, "flow_json", None) or getattr(journey, "flow", None)

            if isinstance(flow_json, str):
                try:
                    flow_json = json.loads(flow_json)
                except Exception:
                    flow_json = None

            event_step_id = event_data.get("step_id")

            if flow_json and event_step_id and isinstance(flow_json, dict):
                steps = _get_flow_steps_for_lookup(flow_json)
                # Normalize incoming step identifier and try several matching strategies
                def _extract_step_number(s):
                    try:
                        import re as _re
                        m = _re.search(r"(\d+)", str(s))
                        if m:
                            return int(m.group(1))
                    except Exception:
                        return None
                    return None

                incoming_number = _extract_step_number(event_step_id)

                for step_obj in steps:
                    try:
                        # direct match on step_id
                        step_id_val = step_obj.get("step_id")
                        if step_id_val and str(step_id_val) == str(event_step_id):
                            step_uuid = step_obj.get("id")
                            break

                        # match by numeric stepIndex/order if available
                        if incoming_number is not None:
                            es_index = step_obj.get("stepIndex") if step_obj.get("stepIndex") is not None else step_obj.get("order")
                            try:
                                if es_index is not None and int(es_index) == int(incoming_number):
                                    step_uuid = step_obj.get("id")
                                    break
                            except Exception:
                                pass

                        # match by step_full_name or stepName
                        if step_obj.get("step_full_name") and str(step_obj.get("step_full_name")) == str(event_step_id):
                            step_uuid = step_obj.get("id")
                            break
                        if step_obj.get("stepName") and str(step_obj.get("stepName")) == str(event_step_id):
                            step_uuid = step_obj.get("id")
                            break
                    except Exception:
                        continue

            if step_uuid:
                try:
                    uuid_step = uuid.UUID(str(step_uuid).strip())
                except Exception:
                    uuid_step = None

            logger.debug(
                "Step resolution completed | event_step_id=%s resolved_step_uuid=%s",
                _truncate_for_log(event_step_id),
                uuid_step,
            )

            # Validate/normalize message id if present
            message_uuid = None
            if message_id:
                try:
                    message_uuid = uuid.UUID(str(message_id))
                except Exception:
                    logger.debug("Invalid message_id provided to save_visualization_for_step: %s", message_id, exc_info=True)
                    message_uuid = None

            with Session(engine) as vis_session:
                vis_service = VisualizationService(vis_session)

                extracted = extract_visualization_content(event_data.get("output", ""))
                html_output = extracted["html_output"]
                md_output = extracted["md_output"]
                image_url = (
                    extracted.get("image_url")
                    or event_data.get("image_url")
                    or (event_data.get("result") or {}).get("image_url")
                    or ((event_data.get("result") or {}).get("metadata") or {}).get("image_url")
                    or (event_data.get("metadata") or {}).get("image_url")
                )
                image_url = normalize_image_url(image_url)

                logger.debug(
                    "Visualization payload normalized | step_uuid=%s html=%s markdown=%s image_url=%s",
                    uuid_step,
                    bool(html_output),
                    bool(md_output),
                    bool(image_url),
                )

                if uuid_step is not None:
                    _raw_step_output = event_data.get("step_output") or event_data.get("output")
                    _result_url_wrapper_detected = False
                    _result_url_fetch_ok = False

                    # New agent wrapper format: {"result_url": "<presigned-url>"}
                    if isinstance(_raw_step_output, str):
                        try:
                            _wrapper = json.loads(_raw_step_output)
                            if isinstance(_wrapper, dict) and isinstance(_wrapper.get("result_url"), str):
                                _result_url_wrapper_detected = True
                                _fetched = await fetch_presigned_url_content(_wrapper.get("result_url"))
                                if isinstance(_fetched, dict):
                                    _raw_step_output = _fetched
                                    _result_url_fetch_ok = True
                        except Exception:
                            pass
                    elif isinstance(_raw_step_output, dict) and isinstance(_raw_step_output.get("result_url"), str):
                        _result_url_wrapper_detected = True
                        _fetched = await fetch_presigned_url_content(_raw_step_output.get("result_url"))
                        if isinstance(_fetched, dict):
                            _raw_step_output = _fetched
                            _result_url_fetch_ok = True

                    if _result_url_wrapper_detected and not _result_url_fetch_ok:
                        logger.warning(
                            "Skipping visualization persist for step %s because result_url fetch failed",
                            uuid_step,
                        )
                        return visualization_saved, uuid_step

                    # --- Reverse-engineering detection (mode=reverse from IH) ---
                    _parsed_step_output = None
                    if isinstance(_raw_step_output, str):
                        try:
                            _parsed_step_output = json.loads(_raw_step_output)
                        except Exception:
                            logger.debug(
                                "Step output is non-JSON string | step_uuid=%s output_chars=%s",
                                uuid_step,
                                len(_raw_step_output),
                            )
                            pass
                    elif isinstance(_raw_step_output, dict):
                        _parsed_step_output = _raw_step_output

                    if isinstance(_parsed_step_output, dict):
                        _parsed_step_output = _normalize_reverse_payload_to_legacy_shape(_parsed_step_output)
                        _parsed_step_output = _ensure_github_enabled_flag(_parsed_step_output)

                    logger.debug(
                        "Step output parsing completed | step_uuid=%s parsed=%s parsed_type=%s",
                        uuid_step,
                        _parsed_step_output is not None,
                        type(_parsed_step_output).__name__ if _parsed_step_output is not None else None,
                    )

                    _reverse_viz = (
                        extract_reverse_engineering_visualization(_parsed_step_output)
                        if _parsed_step_output
                        else None
                    )
                    if _reverse_viz is not None:
                        _full_payload = _reverse_viz.pop("_full_payload", {})
                        logger.info(
                            "Reverse-engineering payload detected | step_uuid=%s mode=%s status=%s",
                            uuid_step,
                            _full_payload.get("mode"),
                            _full_payload.get("status"),
                        )

                        # Save source-code row immediately (no LLM needed) so the
                        # code-editor component is available as soon as the step completes.
                        _sc_viz = extract_reverse_source_code_visualization(_full_payload)
                        if _sc_viz is not None:
                            vis_service.store_visual_output(
                                message_id=message_uuid,
                                visualization_type="source-code",
                                visualization_output=_sc_viz["data"],
                                raw_output=_sc_viz["raw_output"],
                                step_id=uuid_step,
                                journey_id=journey_id_val,
                            )
                            logger.info(
                                "Source-code visualization saved for reverse payload | step_uuid=%s message_id=%s",
                                uuid_step,
                                message_uuid,
                            )

                        _run_status = (_full_payload.get("status") or "").strip().lower()
                        if _run_status == "failed":
                            # IH run failed — skip LLM, save a structured failure report directly.
                            logger.info(
                                "Reverse-engineering run failed for step %s; saving failure report without LLM.",
                                uuid_step,
                            )
                            _failure_md = _build_failure_markdown(_full_payload)
                            source_obj = _full_payload.get("source") or {}
                            _pat_token = source_obj.get("patToken") or _full_payload.get("pat_token")
                            _repo_url = source_obj.get("repoUrl") or _full_payload.get("repoUrl") or ""
                            _src_type = (
                                source_obj.get("type")
                                or _full_payload.get("source_type")
                                or _detect_source_type(_repo_url)
                            )
                            _safe_payload = {k: v for k, v in _full_payload.items() if k != "pat_token"}
                            if isinstance(_safe_payload.get("source"), dict):
                                _safe_src = dict(_safe_payload["source"])
                                _safe_src.pop("patToken", None)
                                _safe_payload["source"] = _safe_src
                            # Redact PATs embedded in git-clone error messages
                            _safe_payload = _redact_errors_in_payload(_safe_payload)
                            with Session(engine) as _db:
                                _fail_vis = VisualizationService(_db)
                                _fail_vis.store_visual_output(
                                    step_id=uuid_step,
                                    message_id=message_uuid,
                                    visualization_output={"visualization_output": _failure_md},
                                    visualization_type="markdown",
                                    raw_output={
                                        "reverse_metadata": {
                                            "source_type": _src_type,
                                            "repoUrl": _repo_url,
                                            "runId": _full_payload.get("runId"),
                                            "status": "failed",
                                        },
                                        "full_response": _safe_payload,
                                        "client_version": 0,
                                        "pat_token": _pat_token,
                                    },
                                    journey_id=journey_id_val,
                                )
                            logger.info(
                                "Failure markdown saved for reverse-engineering run | step_uuid=%s message_id=%s",
                                uuid_step,
                                message_uuid,
                            )
                        else:
                            # Await LLM — blocks here until markdown visualization is saved.
                            # The caller emits the step-completed SSE only after we return,
                            # so the FE never sees the step as done before both rows exist.
                            logger.info(
                                "Invoking LLM markdown enhancement | step_uuid=%s mode=%s",
                                uuid_step,
                                _full_payload.get("mode"),
                            )
                            await _llm_enhance_reverse_viz(uuid_step, journey_id_val, _full_payload, message_uuid)

                        visualization_saved = True

                    # --- Source-code build result detection ---
                    elif _parsed_step_output is not None:
                        _source_code_viz = (
                            extract_reverse_source_code_visualization(_parsed_step_output)
                            or extract_source_code_visualization(_parsed_step_output)
                        )
                    else:
                        _source_code_viz = None

                    if _reverse_viz is None and _source_code_viz is not None:
                        vis_service.store_visual_output(
                            message_id=message_uuid,
                            visualization_type="source-code",
                            visualization_output=_source_code_viz["data"],
                            raw_output=_source_code_viz["raw_output"],
                            step_id=uuid_step,
                            journey_id=journey_id_val,
                        )
                        logger.info(
                            "Source-code visualization saved | step_uuid=%s message_id=%s",
                            uuid_step,
                            message_uuid,
                        )
                        visualization_saved = True
                    elif _reverse_viz is None:
                        # Check for app-url payload (reuse already-parsed output)
                        _app_url_viz = (
                            extract_app_url_visualization(_parsed_step_output)
                            if _parsed_step_output
                            else None
                        )

                        if _app_url_viz is not None:
                            vis_service.store_visual_output(
                                message_id=message_uuid,
                                visualization_type="app-url",
                                visualization_output=_app_url_viz["data"],
                                raw_output=_app_url_viz["raw_output"],
                                step_id=uuid_step,
                                journey_id=journey_id_val,
                            )
                            logger.info(
                                "App-url visualization saved | step_uuid=%s message_id=%s",
                                uuid_step,
                                message_uuid,
                            )
                            visualization_saved = True
                        else:
                            # If the original event `output` explicitly provided an
                            # `md_content` key (either as a dict or a JSON string), or
                            # if extract_visualization_content returned an explicit
                            # `md_output`, prefer markdown storage and do NOT copy
                            # html_content into markdown. Otherwise store HTML when
                            # available.
                            prefer_markdown = False
                            wrapper_md_value = None
                            raw_output_field = event_data.get("output")
                            try:
                                if isinstance(raw_output_field, dict):
                                    if "md_content" in raw_output_field:
                                        prefer_markdown = True
                                        wrapper_md_value = raw_output_field.get("md_content")
                                elif isinstance(raw_output_field, str):
                                    try:
                                        parsed = json.loads(raw_output_field)
                                        if isinstance(parsed, dict) and "md_content" in parsed:
                                            prefer_markdown = True
                                            wrapper_md_value = parsed.get("md_content")
                                    except Exception:
                                        pass
                            except Exception:
                                pass

                            # Use extracted md_output if present; otherwise use wrapper value
                            if md_output is not None:
                                prefer_markdown = True
                            elif wrapper_md_value is not None and isinstance(wrapper_md_value, str) and wrapper_md_value.strip():
                                md_output = wrapper_md_value
                                prefer_markdown = True

                            if prefer_markdown and md_output:
                                resolved_md = await _resolve_result_url_wrapped_markdown(md_output)
                                if isinstance(resolved_md, str) and resolved_md.strip():
                                    logger.info(
                                        "Resolved md_content result_url payload for step_uuid=%s (chars=%d)",
                                        uuid_step,
                                        len(resolved_md),
                                    )
                                    md_output = resolved_md

                                markdown_raw_output = build_type_specific_raw_output(
                                    event_data=event_data,
                                    visualization_type="markdown",
                                    html_output=html_output,
                                    md_output=md_output,
                                    image_url=image_url,
                                )
                                vis_service.store_visual_output(
                                    message_id=message_uuid,
                                    visualization_type="markdown",
                                    visualization_output=md_output,
                                    raw_output=markdown_raw_output,
                                    step_id=uuid_step,
                                    journey_id=journey_id_val,
                                )
                                logger.info(
                                    "Markdown visualization saved | step_uuid=%s message_id=%s chars=%s",
                                    uuid_step,
                                    message_uuid,
                                    len(md_output) if isinstance(md_output, str) else 0,
                                )
                                visualization_saved = True
                            elif html_output:
                                vis_service.store_visual_output(
                                    message_id=message_uuid,
                                    visualization_type="html",
                                    visualization_output=html_output,
                                    raw_output=event_data,
                                    step_id=uuid_step,
                                    journey_id=journey_id_val,
                                )
                                logger.info(
                                    "HTML visualization saved | step_uuid=%s message_id=%s chars=%s",
                                    uuid_step,
                                    message_uuid,
                                    len(html_output) if isinstance(html_output, str) else 0,
                                )
                                visualization_saved = True
                else:
                    logger.debug("No step UUID resolved for event step_id=%s; skipping visualization persist", event_step_id)

        logger.info(
            "save_visualization_for_step completed | saved=%s step_uuid=%s",
            visualization_saved,
            uuid_step,
        )

    except Exception as e:
        logger.error("Failed to save visualization for project %s: %s", project_id, e, exc_info=True)
        raise

    return visualization_saved, uuid_step


# ---------------------------------------------------------------------------
# Reconnect-stream idempotency helpers
# ---------------------------------------------------------------------------

def resolve_reconnect_step_uuid(canvas_journey_id: str, event_step_id: str) -> UUID | None:
    """Resolve the Canvas step UUID from the latest journey draft for a given IH step_id.

    Matches by exact ``step_id`` string equality first, then falls back to numeric index
    comparison extracted from *event_step_id* (e.g. ``"step_1"`` → index ``1``).
    Returns ``None`` when the step cannot be found or an error occurs.
    """
    try:
        j_uuid = UUID(canvas_journey_id)
        with Session(engine) as _s:
            draft = _s.exec(
                select(JourneyDraft)
                .where(JourneyDraft.journey_id == j_uuid)
                .order_by(desc(JourneyDraft.updated_at))
            ).first()
            if not draft:
                return None
            flow = draft.flow_json or {}
            if isinstance(flow, str):
                flow = json.loads(flow)
            _num: int | None = None
            _m = re.search(r"(\d+)", str(event_step_id))
            if _m:
                _num = int(_m.group(1))
            for _step in (flow.get("steps") or []):
                if not isinstance(_step, dict):
                    continue
                _sid = str(_step.get("step_id") or "")
                _idx = _step.get("stepIndex") if _step.get("stepIndex") is not None else _step.get("order")
                if _sid == str(event_step_id) or (
                    _num is not None and _idx is not None and int(_idx) == _num
                ):
                    try:
                        return UUID(str(_step["id"]))
                    except Exception:
                        return None
    except Exception:
        logger.debug("[reconnect] resolve_reconnect_step_uuid failed", exc_info=True)
    return None


def reconnect_log_if_missing(canvas_journey_id: str, **kwargs) -> str:
    """Idempotent ``log_conversation_message`` for the reconnect stream.

    Extracts *step_id* from ``raw_message`` (which is ``json.dumps(event_data)``),
    resolves the step UUID, and returns the existing ``message_id`` when the
    corresponding visualization row already carries one.  This prevents duplicate
    chat-history rows across reconnects while still logging messages for steps that
    have not yet been recorded.
    """
    step_uuid: UUID | None = None
    try:
        raw = kwargs.get("raw_message") or ""
        event_parsed = json.loads(raw)
        event_step_id = event_parsed.get("step_id")
        if event_step_id:
            step_uuid = resolve_reconnect_step_uuid(canvas_journey_id, str(event_step_id))
    except Exception:
        pass

    if step_uuid is not None:
        try:
            with Session(engine) as _vs:
                existing = VisualizationService(_vs).get_latest_visualization_by_step_id(step_uuid)
                if existing is not None:
                    existing_msg_id = getattr(existing.get("visualization"), "message_id", None)
                    if existing_msg_id is not None:
                        logger.debug(
                            "[reconnect] Conversation message already logged for step_uuid=%s (message_id=%s) — skipping",
                            step_uuid,
                            existing_msg_id,
                        )
                        return existing_msg_id
        except Exception:
            logger.debug("[reconnect] message_id existence check failed; proceeding with log", exc_info=True)

    return _base_log_conversation_message(**kwargs)


async def reconnect_save_viz_if_missing(
    canvas_journey_id: str,
    message_id: str | None,
    project_id: object,
    event_data: dict,
    chat_id: str | None = None,
) -> Tuple[bool, UUID | None]:
    """Idempotent ``save_visualization_for_step`` for the reconnect stream.

    Resolves the step UUID and skips persisting when a visualization row already exists,
    preventing duplicate rows when replaying an already-completed execution.

    Also ensures ``journey_id`` is present in ``event_data`` so
    ``save_visualization_for_step`` can always resolve the JourneyDraft — preventing
    viz rows from being stored with ``journey_id = NULL``.
    """
    # Guarantee journey_id is in event_data so the draft lookup inside
    # save_visualization_for_step finds the journey via the journey_id_in path
    # even when chat_id and project_id are unavailable.
    if canvas_journey_id and not event_data.get("journey_id"):
        event_data = {**event_data, "journey_id": canvas_journey_id}

    step_uuid_to_check: UUID | None = None
    event_step_id = event_data.get("step_id")
    if event_step_id:
        step_uuid_to_check = resolve_reconnect_step_uuid(canvas_journey_id, str(event_step_id))

    if step_uuid_to_check is not None:
        try:
            with Session(engine) as _vs:
                existing = VisualizationService(_vs).get_latest_visualization_by_step_id(step_uuid_to_check)
                if existing is not None:
                    logger.debug(
                        "[reconnect] Visualization already exists for step_uuid=%s — skipping persist",
                        step_uuid_to_check,
                    )
                    return False, step_uuid_to_check
        except Exception:
            logger.debug("[reconnect] Existence check failed; proceeding with save", exc_info=True)

    return await save_visualization_for_step(
        message_id=message_id,
        project_id=project_id,
        event_data=event_data,
        chat_id=chat_id,
    )
