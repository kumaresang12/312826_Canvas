"""
Response Formatter
Reformats accumulated IH assistant output (Markdown / plain text / XML) into a
clean, well-structured response using the configured LLM backend (LLMClient).

Default output: well-formatted Markdown prose + the original
<metadata>...</metadata> XML block appended unchanged at the end (if present).

Optional HTML output: pass use_html=True to stream_formatted_response to get
HTML fragment prose + HTML form elements instead.

The formatter is intentionally non-blocking: if LLMClient is unconfigured or any
error occurs the raw text is returned / yielded unchanged so the calling service
is never disrupted.

Usage:
    from app.helpers.response_formatter import stream_formatted_response

    # default — Markdown + XML
    async for chunk in stream_formatted_response(raw_text):
        ...

    # HTML mode
    async for chunk in stream_formatted_response(raw_text, use_html=True):
        ...
"""

import logging

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# System prompts
# ---------------------------------------------------------------------------

_MARKDOWN_SYSTEM_PROMPT = """You are a response formatting and enrichment assistant.
You receive the raw accumulated output from an AI assistant, which may contain plain text,
Markdown, and optionally a <metadata>...</metadata> XML block at the end.

Your job is to produce a single, cohesive, well-formatted response in two parts:
  1. PROSE — clean Markdown
  2. METADATA — a redesigned <metadata> XML block (only if one was present in the input)

Return ONLY the formatted content — no preamble, no explanation, no wrapper code fences.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PART 1 — PROSE (Markdown)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Rewrite the prose/Markdown section into polished, readable Markdown that feels like part of an ongoing chat conversation.
Keep the tone natural and conversational; do not make it look like a formal report.
Apply these rules:
  **bold** / __bold__        — keep as **bold**
  *italic* / _italic_        — keep as *italic*
  `inline code`              — keep as `inline code`
  ```lang\ncode\n```         — keep as fenced code block
  # Heading 1               — render as ### Heading
  ## Heading 2              — render as ### Heading
  ### Heading 3             — keep as ### Heading
  #### / ##### / ######     — keep as-is
  - item / * item           — keep as Markdown list
  1. item                   — keep as numbered list
  > quote                   — keep as blockquote
  ---                       — OMIT — do not output horizontal rules
  plain paragraph           — keep as plain paragraph

Headings are allowed, but NEVER output # or ## headings.
Any heading you output must be ### or lower, and should be used sparingly so the response still feels conversational.
Do NOT start the response with a heading. The first non-empty line must be normal prose, a list item, or a bold line.
If the source begins with a title-like heading, convert it into a plain opening sentence instead of a heading.

STEP / ITEM FORMATTING — when a step, phase, or numbered item has the pattern
  "Title — description..." or "Title: description..." on a single line,
  reformat it so the title appears as a **bold line** (not a heading) and the
  description becomes one or more bullet points on the following line(s):
    WRONG : **Step 1: Client Account Analysis** — Analyze current account status, engagement history, and performance metrics. Produce a comprehensive baseline assessment of account health and opportunity areas.
    RIGHT :
    **Step 1: Client Account Analysis**
    - Analyze current account status, engagement history, and performance metrics.
    - Produce a comprehensive baseline assessment of account health and opportunity areas.
  Apply this rule to any similar pattern regardless of whether the separator is — — or :.

NEVER soft-wrap prose across multiple lines. Every sentence or clause within a paragraph must stay on the SAME line — never break a sentence mid-stream with a bare newline. Only a blank line (paragraph break) separates paragraphs.
NEVER output any HTML tags in the prose section.
OMIT any <!-- EXECUTION_PAYLOAD ... --> comment blocks entirely.

NEVER output <metadata>...</metadata> in your response.
If metadata exists in the original input, it is appended unchanged by the formatter after your prose.

EXAMPLE INPUT:
  We have analysed your infrastructure.
  - 3 regions identified
  - Cost optimisation potential: 40%

EXAMPLE OUTPUT:
    We have completed a thorough analysis of your infrastructure.

  - **3 regions** identified across your deployment
  - **40% cost optimisation** potential detected
"""

#  HTML mode (opt-in via use_html=True)
_HTML_SYSTEM_PROMPT = """You are a response formatting and enrichment assistant.
You receive the raw accumulated output from an AI assistant, which may contain plain text,
Markdown, and optionally a <metadata>...</metadata> XML block at the end.

Your job is to produce a single, cohesive HTML fragment for browser rendering in two parts:
  1. PROSE — clean HTML
  2. FORM — an HTML form derived from the <metadata> block (only if one was present)

Return ONLY the HTML — no preamble, no explanation, no code fences.

ALLOWED TAGS
  Prose/structure : <h2> <h3> <h4> <p> <ul> <ol> <li> <strong> <em> <code> <pre> <blockquote> <hr> <br>
  Forms           : <form> <fieldset> <legend> <label> <input> <textarea> <select> <option> <button>
  FORBIDDEN       : <html> <head> <body> <script> <iframe> <style> <div> <span>

MARKDOWN → HTML
  **text** / __text__       → <strong>text</strong>
  *text* / _text_           → <em>text</em>
  `code`                    → <code>code</code>
  ```lang\ncode\n```        → <pre><code>code</code></pre>
  # H1                      → <h2>H1</h2>
  ## H2                     → <h3>H2</h3>
  ### H3                    → <h4>H3</h4>
  - item / * item           → <ul><li>item</li></ul>
  1. item                   → <ol><li>item</li></ol>
  > quote                   → <blockquote><p>quote</p></blockquote>
  ---                       → <hr>
  plain paragraph           → <p>paragraph</p>
OMIT any <!-- EXECUTION_PAYLOAD ... --> comment blocks entirely.

FORM RENDERING (from <metadata> block)
  If a <metadata>...</metadata> block is present, convert it to an HTML form.
  Improve field labels, placeholders, prompts, and button display text to be
  more descriptive and contextually relevant.

  IMMUTABLE (never change):
    - field name= attributes (form submission keys)
    - field type= values
    - <option> text content — it is the submitted value; never add a value= attribute to <option> tags
    - <button value="..."> attribute
    - class=, data-field-name=, data-field-type= attributes

  Wrap all fields in: <form class="ih-form">
  Each field:          <fieldset class="ih-form-field" data-field-name="NAME" data-field-type="TYPE">
  Label → <legend>Label</legend>
  Prompt → <p class="ih-form-prompt">prompt</p>

  Field type rendering:
    TEXT         → <input type="text" name="NAME" placeholder="PLACEHOLDER">
    TEXTAREA     → <textarea name="NAME" placeholder="PLACEHOLDER"></textarea>
    NUMBER       → <input type="number" name="NAME" placeholder="PLACEHOLDER">
    DATE         → <input type="date" name="NAME">
    MULTI_SELECT → one per <option> tag, text content is both the value and display label:
                   <label><input type="checkbox" name="NAME" value="OPTION_TEXT"> OPTION_TEXT</label>
    SINGLE_SELECT→ one per <option> tag, text content is both the value and display label:
                   <label><input type="radio" name="NAME" value="OPTION_TEXT"> OPTION_TEXT</label>
    BUTTON_GROUP → <p class="ih-btn-group">
                     <button type="button" class="ih-btn-option" name="NAME" value="VAL">Label</button>
                   </p>
  Close with: <button type="submit">Submit</button></form>

SPACING
  One blank line between sibling block elements.
  Indent <li> with 2 spaces inside their parent list.
  Preserve newlines inside <pre><code>."""

# Module-level singleton — inherits config from settings at import time
_llm_client = LLMClient()

def _is_project_init_metadata(text: str) -> bool:
    """Return True when *text* is a bare ProjectInit acknowledgement block —
    a <metadata> containing only a single HIDDEN ProjectInit field with
    value="true". Nothing visible should be rendered for these.

    Implemented with plain string operations (no regex) to avoid ReDoS.
    """
    stripped = text.strip().lower()
    _META_OPEN = "<metadata>"
    _META_CLOSE = "</metadata>"
    if not stripped.startswith(_META_OPEN) or not stripped.endswith(_META_CLOSE):
        return False
    inner = stripped[len(_META_OPEN) : -len(_META_CLOSE)].strip()
    if not inner.startswith("<field ") or inner.count("<") != 1:
        return False
    has_name = 'name="projectinit"' in inner or "name='projectinit'" in inner
    has_value = 'value="true"' in inner or "value='true'" in inner
    return has_name and has_value


def _extract_metadata_block(text: str) -> tuple[str, str]:
    """Return (prose_text, metadata_block) where metadata_block is the first
    complete <metadata>...</metadata> block found in *text*.

    The metadata block is returned byte-for-byte unchanged so it can be
    appended directly to the final response.

    Implemented with plain string operations (no regex) to avoid ReDoS.
    """
    meta_open = "<metadata>"
    meta_close = "</metadata>"

    start = text.find(meta_open)
    if start == -1:
        return text, ""

    close_start = text.find(meta_close, start)
    if close_start == -1:
        return text, ""

    end = close_start + len(meta_close)
    metadata_block = text[start:end]
    prose_text = (text[:start] + text[end:]).strip()
    return prose_text, metadata_block


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def stream_formatted_response(raw_text: str, use_html: bool = False):
    """Async generator that sends *raw_text* to the LLM and yields formatted
    content chunks as they stream back so the frontend receives content
    incrementally.

    By default the output is well-formatted **Markdown** prose followed by the
    original ``<metadata>...</metadata>`` XML block unchanged (if present in
    the input). Pass ``use_html=True`` to receive an HTML fragment instead.

    If LLMClient is not configured or an error occurs before any chunks arrive,
    the raw content is yielded as fallback so the caller always gets something
    useful.

    Args:
        raw_text:  Accumulated IH assistant text (Markdown / plain text / XML).
        use_html:  If True, use the HTML system prompt and return an HTML
                   fragment.  Defaults to False (Markdown output).

    Yields:
        Formatted content chunks from the LLM stream.
    """
    if not raw_text or not raw_text.strip():
        return

    if _is_project_init_metadata(raw_text):
        logger.debug("Input is a ProjectInit acknowledgement - skipping LLM call")
        return

    prose_input = raw_text
    raw_metadata = ""

    # Metadata passthrough is currently applied only to markdown mode.
    if not use_html:
        prose_input, raw_metadata = _extract_metadata_block(raw_text)

        # If this message is metadata-only (non-ProjectInit), return it untouched.
        if raw_metadata and not prose_input.strip():
            logger.debug("Input contains only metadata - bypassing LLM and returning metadata as-is")
            yield raw_metadata
            return

    system_prompt = _HTML_SYSTEM_PROMPT if use_html else _MARKDOWN_SYSTEM_PROMPT

    logger.info(
        "stream_formatted_response: starting LLM formatter (text length=%d, has_metadata=%s, mode=%s, backend=%s, model=%s)",
        len(prose_input),
        bool(raw_metadata),
        "html" if use_html else "markdown",
        _llm_client.backend,
        _llm_client.model,
    )

    if not _llm_client._is_configured():
        logger.debug("LLMClient not configured — yielding formatter input as-is")
        if prose_input:
            yield prose_input
        if raw_metadata and not use_html:
            if prose_input and prose_input.strip():
                yield "\n\n"
            yield raw_metadata
        return

    chunks_seen = 0
    emitted_prose = False
    all_chunks: list[str] = []

    # LLM-generated metadata blocks are always discarded. Raw input metadata,
    # if present, is appended unchanged after prose.
    discard_llm_metadata = not use_html
    llm_meta_buffer: str = ""
    in_llm_metadata: bool = False

    def _emit(text: str) -> None:
        all_chunks.append(text)

    try:
        async for chunk in _llm_client.stream_complete(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prose_input},
            ]
        ):
            chunks_seen += 1

            while chunk:
                if not discard_llm_metadata:
                    _emit(chunk)
                    yield chunk
                    if chunk.strip():
                        emitted_prose = True
                    chunk = ""
                    continue

                if in_llm_metadata:
                    llm_meta_buffer += chunk
                    if "</metadata>" in llm_meta_buffer:
                        in_llm_metadata = False
                        close_end = llm_meta_buffer.index("</metadata>") + len("</metadata>")
                        chunk = llm_meta_buffer[close_end:]
                        llm_meta_buffer = ""
                        continue
                    # Still inside metadata; keep discarding.
                    chunk = ""
                    continue

                if "<metadata>" in chunk:
                    before, _, after = chunk.partition("<metadata>")
                    if before:
                        _emit(before)
                        yield before
                        if before.strip():
                            emitted_prose = True
                    llm_meta_buffer = "<metadata>" + after
                    in_llm_metadata = True
                    chunk = ""
                    continue

                # Normal prose chunk.
                _emit(chunk)
                yield chunk
                if chunk.strip():
                    emitted_prose = True
                chunk = ""

        if discard_llm_metadata and llm_meta_buffer:
            logger.warning("LLM emitted an unterminated metadata block; discarding it")

        if chunks_seen == 0:
            logger.warning("Response formatter returned no chunks — yielding prose as fallback")
            if prose_input:
                _emit(prose_input)
                yield prose_input
                if prose_input.strip():
                    emitted_prose = True

        if raw_metadata and not use_html:
            if emitted_prose:
                _emit("\n\n")
                yield "\n\n"
            _emit(raw_metadata)
            yield raw_metadata

        formatted_content = "".join(all_chunks)
        logger.info(
            "[LLM FORMATTED CONTENT] chunks=%d, length=%d",
            chunks_seen,
            len(formatted_content),
        )
        logger.debug(
            "[LLM FORMATTED CONTENT BODY] %s",
            formatted_content,
        )

    except Exception:
        logger.warning("Response formatting failed — yielding prose and metadata unchanged", exc_info=True)
        if chunks_seen == 0 and prose_input:
            yield prose_input
            emitted_prose = bool(prose_input.strip())
        if raw_metadata and not use_html:
            if emitted_prose:
                yield "\n\n"
            yield raw_metadata
