"""
Response Formatter
Reformats accumulated IH assistant output (Markdown / plain text / XML) into a
clean, well-structured response using the configured LLM backend (LLMClient).

Default output: well-formatted Markdown prose + a contextually redesigned
<metadata>...</metadata> XML block at the end (if the input contains one).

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

# ── Markdown mode (default) ──────────────────────────────────────────────────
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
Rewrite the prose/Markdown section into polished, readable Markdown.
Apply these rules:
  **bold** / __bold__        — keep as **bold**
  *italic* / _italic_        — keep as *italic*
  `inline code`              — keep as `inline code`
  ```lang\ncode\n```         — keep as fenced code block
  # Heading 1               — render as ## Heading
  ## Heading 2              — render as ### Heading
  ### Heading 3             — render as #### Heading
  - item / * item           — keep as Markdown list
  1. item                   — keep as numbered list
  > quote                   — keep as blockquote
  ---                       — OMIT — do not output horizontal rules
  plain paragraph           — keep as plain paragraph

STEP / ITEM FORMATTING — when a step, phase, or numbered item has the pattern
  "Title — description..." or "Title: description..." on a single line,
  reformat it so the title appears as a **bold line** (or sub-heading) and the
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

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PART 2 — METADATA XML (if present in input)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
If the input contains a <metadata>...</metadata> block, you MUST output a redesigned
version at the very end of your reply, separated from the prose by a blank line.

Rules for redesigning the metadata block:
  IMMUTABLE — NEVER change these, the frontend depends on exact values:
    - The <metadata> root tag itself
    - Every <field name="..."> attribute — the frontend submits this as the form key
    - Every <field type="..."> attribute
    - <option> tags: NO value= attribute ever; the text content IS the submitted value and must be
      preserved character-for-character. DO NOT add a value= attribute. DO NOT change the text.
    - <button value="..."> attribute — this is the submitted value, never change it
    - Any class=, data-field-name=, data-field-type= attributes

  YOU SHOULD IMPROVE (make contextually richer, based on the surrounding conversation):
    - <field label="..."> — rewrite to be more descriptive and user-friendly
    - <field placeholder="..."> — rewrite to show a realistic, helpful example input
    - <prompt>...</prompt> inner text — rewrite to a clear, contextual question or instruction
    - <button label="..."> — improve the display label (NOT the value= attribute)
    - <button description="..."> — write a short, helpful clarification

  STRUCTURE:
    - Keep exact XML nesting: <metadata> > <field> > optional <prompt>, <option>*, <button>* children
    - Do not add or remove <field> elements
    - Do not add or remove <option> or <button> elements within any field
    - Keep HIDDEN fields, ConversationTitle fields, and ProjectInit fields entirely as-is

OPTION TAG FORMAT (CRITICAL):
  CORRECT:   <option>Account expansion and revenue growth</option>
  WRONG:     <option value="Account expansion and revenue growth">Some other text</option>
  Options have NO attributes. Text content only. Never add value= or any other attribute.

EXAMPLE INPUT:
  ## Cloud Assessment
  We have analysed your infrastructure.
  - 3 regions identified
  - Cost optimisation potential: 40%

  <metadata>
  <field name="CloudProvider" type="BUTTON_GROUP" label="Cloud">
  <button value="AWS" label="AWS" description="Amazon"/>
  <button value="Azure" label="Azure" description="Microsoft"/>
  </field>
  <field name="Region" type="MULTI_SELECT" label="Region"><prompt>Pick regions.</prompt>
  <option>US East</option>
  <option>EU West</option>
  </field>
  <field name="BudgetRange" type="TEXT" label="Budget" placeholder="Enter budget"><prompt>What is your budget?</prompt></field>
  </metadata>

EXAMPLE OUTPUT:
  ## Cloud Infrastructure Assessment

  We have completed a thorough analysis of your infrastructure.

  - **3 regions** identified across your deployment
  - **40% cost optimisation** potential detected

  <metadata>
  <field name="CloudProvider" type="BUTTON_GROUP" label="Preferred Cloud Provider">
  <button value="AWS" label="Amazon Web Services" description="Best for workloads already using AWS services"/>
  <button value="Azure" label="Microsoft Azure" description="Ideal for Microsoft-centric environments"/>
  </field>
  <field name="Region" type="MULTI_SELECT" label="Deployment Regions"><prompt>Which regions are in scope for this assessment?</prompt>
  <option>US East</option>
  <option>EU West</option>
  </field>
  <field name="BudgetRange" type="TEXT" label="Annual Cloud Budget" placeholder="e.g. $500,000"><prompt>What is your approximate annual cloud spend or target budget for this initiative?</prompt></field>
  </metadata>"""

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


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def stream_formatted_response(raw_text: str, use_html: bool = False):
    """Async generator that sends *raw_text* to the LLM and yields formatted
    content chunks as they stream back so the frontend receives content
    incrementally.

    By default the output is well-formatted **Markdown** prose followed by a
    contextually redesigned ``<metadata>...</metadata>`` XML block (if one was
    present in the input).  Pass ``use_html=True`` to receive an HTML fragment
    with an HTML form instead.

    If LLMClient is not configured or an error occurs before any chunks arrive,
    the raw text is yielded as a single fallback chunk so the caller always gets
    something useful.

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

    system_prompt = _HTML_SYSTEM_PROMPT if use_html else _MARKDOWN_SYSTEM_PROMPT

    logger.info(
        "stream_formatted_response: starting LLM formatter (text length=%d, mode=%s, backend=%s, model=%s)",
        len(raw_text),
        "html" if use_html else "markdown",
        _llm_client.backend,
        _llm_client.model,
    )

    if not _llm_client._is_configured():
        logger.debug("LLMClient not configured — yielding raw text as-is")
        yield raw_text
        return

    chunks_seen = 0
    all_chunks: list[str] = []

    meta_buffer: str = ""
    in_metadata: bool = False

    def _emit(text: str) -> None:
        all_chunks.append(text)

    try:
        async for chunk in _llm_client.stream_complete(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": raw_text},
            ]
        ):
            chunks_seen += 1

            if in_metadata:
                # Accumulate until the closing tag arrives.
                meta_buffer += chunk
                if "</metadata>" in meta_buffer:
                    in_metadata = False
                    close_end = meta_buffer.index("</metadata>") + len("</metadata>")
                    complete_block = meta_buffer[:close_end]
                    remainder = meta_buffer[close_end:]
                    meta_buffer = ""
                    _emit(complete_block)
                    yield complete_block
                    if remainder:
                        _emit(remainder)
                        yield remainder
                # Skip yielding — the block is not yet complete.
                continue

            if "<metadata>" in chunk:
                # Split prose before the opening tag and begin buffering.
                before, _, after = chunk.partition("<metadata>")
                if before:
                    _emit(before)
                    yield before
                meta_buffer = "<metadata>" + after
                if "</metadata>" in meta_buffer:
                    # Entire block arrived in the same chunk — emit immediately.
                    close_end = meta_buffer.index("</metadata>") + len("</metadata>")
                    complete_block = meta_buffer[:close_end]
                    remainder = meta_buffer[close_end:]
                    meta_buffer = ""
                    _emit(complete_block)
                    yield complete_block
                    if remainder:
                        _emit(remainder)
                        yield remainder
                else:
                    in_metadata = True
                continue

            # Normal prose chunk.
            _emit(chunk)
            yield chunk

        if meta_buffer:
            # Malformed output — the LLM never closed the metadata tag.
            logger.warning("Metadata block was not closed by end of stream; flushing buffer as-is")
            _emit(meta_buffer)
            yield meta_buffer

        if chunks_seen == 0:
            logger.warning("Response formatter returned no chunks — yielding raw text as fallback")
            yield raw_text
        else:
            formatted_content = "".join(all_chunks)
            logger.info(
                "[LLM FORMATTED CONTENT] chunks=%d, length=%d",
                chunks_seen,
                len(formatted_content),
            )

            # Log the actual content only at DEBUG level, and consider truncation to avoid huge logs.
            logger.debug(
                "[LLM FORMATTED CONTENT BODY] %s",
                formatted_content,
            )

    except Exception:
        logger.warning("Response formatting failed — yielding raw text unchanged", exc_info=True)
        if chunks_seen == 0:
            yield raw_text
