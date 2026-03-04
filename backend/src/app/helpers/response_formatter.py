"""
Response Formatter
Converts raw IH assistant text (Markdown / plain text) to clean, well-structured
HTML using the configured LLM backend (LLMClient).

The formatter is intentionally non-blocking: if LLMClient is unconfigured or any
error occurs the raw text is returned / yielded unchanged so the calling service
is never disrupted.

Usage:
    from app.helpers.response_formatter import stream_formatted_response

    async for chunk in stream_formatted_response(raw_text):
        # yield each chunk to the frontend SSE stream
        ...
"""

import logging

from app.core.llm_client import LLMClient

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# System prompt
# ---------------------------------------------------------------------------

_FORMAT_SYSTEM_PROMPT = """You are an HTML formatting assistant.
Convert raw assistant output (Markdown, plain text, or mixed) into a clean HTML fragment for browser rendering.
Return ONLY the HTML — no preamble, no explanation, no code fences.

ALLOWED TAGS
  Prose/structure : <h2> <h3> <h4> <p> <ul> <ol> <li> <strong> <em> <code> <pre> <blockquote> <hr> <br>
  Forms           : <form> <fieldset> <legend> <label> <input> <textarea> <select> <option> <button>
  FORBIDDEN       : <html> <head> <body> <script> <iframe> <style> <div> <span>

MARKDOWN → HTML  (apply every rule — never leave raw Markdown characters in the output)
  **text** / __text__       → <strong>text</strong>
  *text* / _text_           → <em>text</em>
  `code`                    → <code>code</code>
  ```lang\\ncode\\n```      → <pre><code>code</code></pre>
  # H1                      → <h2>H1</h2>
  ## H2                     → <h3>H2</h3>
  ### H3                    → <h4>H3</h4>
  - item / * item           → <ul><li>item</li></ul>
  1. item                   → <ol><li>item</li></ol>
  > quote                   → <blockquote><p>quote</p></blockquote>
  ---                       → <hr>
  plain paragraph           → <p>paragraph</p>

FORM RENDERING
  Triggered when input contains "Please provide the following information:" (usually after a --- separator).
  Each field block has this structure:
    **Label** [field-name:NAME] [field-type:TYPE]
    Optional prompt line
    Type-specific content (see below)

  Wrap all fields in: <form class="ih-form">
  Each field becomes:  <fieldset class="ih-form-field" data-field-name="NAME" data-field-type="TYPE">
  Label → <legend>Label</legend>
  Prompt → <p class="ih-form-prompt">prompt</p>

  Field type rendering:
    TEXT         → <input type="text" name="NAME" placeholder="PLACEHOLDER">
    TEXTAREA     → <textarea name="NAME" placeholder="PLACEHOLDER"></textarea>
    NUMBER       → <input type="number" name="NAME" placeholder="PLACEHOLDER">
    DATE         → <input type="date" name="NAME">
    MULTI_SELECT → bullet options after "*(select all that apply)*"
                   → <label><input type="checkbox" name="NAME" value="OPT"> OPT</label>  (one per option)
    SINGLE_SELECT→ bullet options after "*(select one)*"
                   → <label><input type="radio" name="NAME" value="OPT"> OPT</label>  (one per option)
    BUTTON_GROUP → bullets formatted as: - [value=VAL] Label (optional description)
                   → <p class="ih-btn-group">
                        <button type="button" class="ih-btn-option" name="NAME" value="VAL">Label</button>
                     </p>
                   Use VAL from [value=VAL]; display text is the Label; ignore the parenthetical.

  Close the form with: <button type="submit">Submit</button></form>

SPACING
  One blank line between sibling block elements.
  Indent <li> with 2 spaces inside their parent list.
  Preserve newlines inside <pre><code>.

EXAMPLE
  Input:
    ## Results
    A **critical** finding from *Phase 1*.
    - Alpha
    - Beta
    ---
    Please provide the following information:
    **Cloud Provider** [field-name:CloudProvider] [field-type:BUTTON_GROUP]
    Which cloud do you prefer?
    *(select one)*
    - [value=AWS] AWS (Amazon Web Services)
    - [value=Azure] Azure (Microsoft Azure)

  Output:
    <h2>Results</h2>

    <p>A <strong>critical</strong> finding from <em>Phase 1</em>.</p>

    <ul>
      <li>Alpha</li>
      <li>Beta</li>
    </ul>

    <hr>

    <form class="ih-form">

    <fieldset class="ih-form-field" data-field-name="CloudProvider" data-field-type="BUTTON_GROUP">
    <legend>Cloud Provider</legend>
    <p class="ih-form-prompt">Which cloud do you prefer?</p>
    <p class="ih-btn-group">
    <button type="button" class="ih-btn-option" name="CloudProvider" value="AWS">AWS</button>
    <button type="button" class="ih-btn-option" name="CloudProvider" value="Azure">Azure</button>
    </p>
    </fieldset>

    <button type="submit">Submit</button>

    </form>"""

# Module-level singleton — inherits config from settings at import time
_llm_client = LLMClient()


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def stream_formatted_response(raw_text: str):
    """Async generator that sends *raw_text* to the LLM and yields HTML chunks
    as they stream back so the frontend receives content incrementally.

    If LLMClient is not configured or an error occurs before any chunks arrive,
    the raw text is yielded as a single fallback chunk so the caller always gets
    something useful.

    Args:
        raw_text: Accumulated IH assistant text (Markdown / plain text).

    Yields:
        HTML fragment chunks from the LLM stream.
    """
    if not raw_text or not raw_text.strip():
        return

    logger.info(
        "stream_formatted_response: starting LLM formatter (text length=%d, backend=%s, model=%s)",
        len(raw_text),
        _llm_client.backend,
        _llm_client.model,
    )

    if not _llm_client._is_configured():
        logger.debug("LLMClient not configured — yielding raw text as-is")
        yield raw_text
        return

    chunks_seen = 0
    formatted_chunks: list[str] = []
    try:
        async for chunk in _llm_client.stream_complete(
            messages=[
                {"role": "system", "content": _FORMAT_SYSTEM_PROMPT},
                {"role": "user", "content": raw_text},
            ]
        ):
            chunks_seen += 1
            formatted_chunks.append(chunk)
            yield chunk

        if chunks_seen == 0:
            logger.warning("Response formatter returned no chunks — yielding raw text")
            yield raw_text
        else:
            logger.info(
                "\n\n[LLM FORMATTED CONTENT]:\n%s\n",
                "".join(formatted_chunks),
            )

    except Exception:
        logger.warning(
            "Response formatting failed — yielding raw text unchanged",
            exc_info=True,
        )
        if chunks_seen == 0:
            yield raw_text
