"""
Generate Control Plane Architecture & Migration Plan Excel
Covers: Migration approach, DB schema, public API contract, tower consumption, event schema
"""
import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
from openpyxl.utils import get_column_letter

# ── Palette ───────────────────────────────────────────────────────────────────
NAVY    = "0F234E"
BLUE    = "1A56DB"
CYAN    = "06B6D4"
GREEN   = "10B981"
AMBER   = "F59E0B"
RED     = "EF4444"
PURPLE  = "7C3AED"
TEAL    = "0D9488"
WHITE   = "FFFFFF"
LIGHT   = "F1F5F9"
GREY    = "64748B"
DARK    = "1E293B"
LGREY   = "E2E8F0"
MUTED   = "94A3B8"
BG_BLUE = "EFF6FF"
BG_GRN  = "ECFDF5"
BG_AMB  = "FFFBEB"
BG_RED  = "FEF2F2"
BG_CYAN = "ECFEFF"
BG_PURP = "F5F3FF"

def fill(c):  return PatternFill("solid", fgColor=c)
def fnt(bold=False, color=DARK, size=11, italic=False):
    return Font(bold=bold, color=color, size=size, italic=italic, name="Segoe UI")
def ctr(): return Alignment(horizontal="center", vertical="center", wrap_text=True)
def lft(): return Alignment(horizontal="left",   vertical="center", wrap_text=True)
def top_lft(): return Alignment(horizontal="left", vertical="top", wrap_text=True)
def bdr(color=LGREY):
    s = Side(style="thin", color=color)
    return Border(left=s, right=s, top=s, bottom=s)
def thick_bdr(left_color=NAVY):
    s  = Side(style="thin",   color=LGREY)
    l  = Side(style="medium", color=left_color)
    return Border(left=l, right=s, top=s, bottom=s)

def title_row(ws, row, text, cols, bg=NAVY, size=15):
    ws.merge_cells(f"A{row}:{get_column_letter(cols)}{row}")
    c = ws[f"A{row}"]
    c.value = text; c.fill = fill(bg); c.font = fnt(bold=True, color=WHITE, size=size)
    c.alignment = ctr(); ws.row_dimensions[row].height = 38

def subtitle_row(ws, row, text, cols, bg=BLUE):
    ws.merge_cells(f"A{row}:{get_column_letter(cols)}{row}")
    c = ws[f"A{row}"]
    c.value = text; c.fill = fill(bg); c.font = fnt(color=WHITE, size=10, italic=True)
    c.alignment = ctr(); ws.row_dimensions[row].height = 20

def hdr_row(ws, row, headers, widths, bg=NAVY):
    for col, (h, w) in enumerate(zip(headers, widths), 1):
        c = ws.cell(row=row, column=col, value=h)
        c.fill = fill(bg); c.font = fnt(bold=True, color=WHITE, size=10)
        c.alignment = ctr(); c.border = bdr()
        ws.column_dimensions[get_column_letter(col)].width = w
    ws.row_dimensions[row].height = 22

def data_row(ws, row, values, row_bg=WHITE, col_styles=None, height=20):
    ws.row_dimensions[row].height = height
    for col, val in enumerate(values, 1):
        c = ws.cell(row=row, column=col, value=val)
        c.fill = fill(row_bg); c.border = bdr(); c.alignment = lft()
        c.font = fnt(size=10)
        if col_styles and col in col_styles:
            s = col_styles[col]
            if "bold" in s:   c.font = fnt(bold=s["bold"], color=s.get("color", DARK), size=10)
            if "color" in s and "bold" not in s: c.font = fnt(color=s["color"], size=10)
            if "align" in s and s["align"] == "center": c.alignment = ctr()
            if "bg" in s:     c.fill = fill(s["bg"])

def spacer(ws, row, height=8):
    ws.row_dimensions[row].height = height

wb = openpyxl.Workbook()

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 1 — EXECUTIVE SUMMARY & MIGRATION APPROACH
# ══════════════════════════════════════════════════════════════════════════════
ws1 = wb.active
ws1.title = "Migration Approach"
ws1.sheet_view.showGridLines = False

title_row(ws1, 1, "Control Plane — Architecture & Migration Approach", 6)
subtitle_row(ws1, 2, "Cross-Tower Project Data Strategy  |  Phase Plan  |  Decision Record  |  July 2026", 6)
spacer(ws1, 3)

# ── Context ───────────────────────────────────────────────────────────────────
ws1.merge_cells("A4:F4")
ws1["A4"].value = "CONTEXT"
ws1["A4"].fill = fill(DARK); ws1["A4"].font = fnt(bold=True, color=WHITE, size=11)
ws1["A4"].alignment = lft(); ws1.row_dimensions[4].height = 22

context_rows = [
    "Currently all towers (EM, Construct, IH, Marketplace) share a single FastAPI backend and a single PostgreSQL database. The Project entity lives in the shared DB with no tower_id — it is already cross-tower at the data level.",
    "Control Plane is being split into a separate repository with its own PostgreSQL database. Projects will be owned and managed exclusively by the Control Plane service.",
    "The goal is: one project created in Control Plane is available to all towers. No tower should own or duplicate project data — they should consume it from the Control Plane.",
    "event_helper.py already fires canvas.project.created / canvas.project.details_updated events to an external notification service. This is the foundation for Phase 2 event-driven sync.",
]
for i, text in enumerate(context_rows, 5):
    ws1.merge_cells(f"A{i}:F{i}")
    c = ws1[f"A{i}"]
    c.value = f"  {'→' if i > 5 else '•'}  {text}"
    c.fill = fill(BG_BLUE if i % 2 == 0 else WHITE)
    c.font = fnt(size=10, color=DARK); c.alignment = lft(); c.border = bdr()
    ws1.row_dimensions[i].height = 32
spacer(ws1, 9)

# ── Recommendation ────────────────────────────────────────────────────────────
ws1.merge_cells("A10:F10")
ws1["A10"].value = "RECOMMENDATION: API-FIRST NOW, EVENTS LATER"
ws1["A10"].fill = fill(TEAL); ws1["A10"].font = fnt(bold=True, color=WHITE, size=11)
ws1["A10"].alignment = lft(); ws1.row_dimensions[10].height = 22

rec_rows = [
    ("Phase 1 — API Split (Now)", "Control Plane exposes clean REST API. All towers call CP directly for project data. Simple, ships fast, no new infrastructure.", "3–4 weeks", GREEN),
    ("Phase 2 — Event Cache (When needed)", "CP emits project events via existing notification service. High-frequency-reader towers cache a lightweight project snapshot in their own DB.", "After Phase 1 is stable", AMBER),
    ("Never needed", "Kafka, full event sourcing, CQRS — overkill for current scale. The existing notification service + Redis pub/sub is sufficient.", "N/A", RED),
]
hdr_row(ws1, 11, ["Phase", "Description", "Timeline", "Status"], [28, 60, 22, 16])
for i, (phase, desc, timeline, color) in enumerate(rec_rows, 12):
    ws1.row_dimensions[i].height = 36
    for col, val in enumerate([phase, desc, timeline, ""], 1):
        c = ws1.cell(row=i, column=col, value=val)
        c.fill = fill(color + "22"); c.border = thick_bdr(color)
        c.alignment = lft(); c.font = fnt(bold=(col==1), color=DARK, size=10)
    # color badge
    badge = ws1.cell(row=i, column=4)
    badge.value = ["Recommended", "Phase 2", "Not Planned"][i-12]
    badge.fill = fill(color + "44"); badge.font = fnt(bold=True, color=color, size=9)
    badge.alignment = ctr(); badge.border = bdr()
spacer(ws1, 15)

# ── Golden Rule ───────────────────────────────────────────────────────────────
ws1.merge_cells("A16:F16")
ws1["A16"].value = "THE GOLDEN RULE"
ws1["A16"].fill = fill(PURPLE); ws1["A16"].font = fnt(bold=True, color=WHITE, size=11)
ws1["A16"].alignment = lft(); ws1.row_dimensions[16].height = 22

rules = [
    ("CREATE / UPDATE / DELETE project", "Always call Control Plane API directly", "Ensures single source of truth — no stale writes"),
    ("READ (admin / fresh view)",         "Call Control Plane API directly",          "Acceptable latency for infrequent admin reads"),
    ("READ (frequent / hot path)",        "Read from tower's local project_snapshot", "Fast, no CP dependency — updated via events (Phase 2)"),
]
hdr_row(ws1, 17, ["Operation", "Rule", "Reason"], [30, 38, 46])
for i, (op, rule, reason) in enumerate(rules, 18):
    ws1.row_dimensions[i].height = 28
    colors = [BLUE, GREEN, AMBER]
    cc = colors[i-18]
    for col, val in enumerate([op, rule, reason], 1):
        c = ws1.cell(row=i, column=col, value=val)
        c.fill = fill(cc + "22"); c.border = thick_bdr(cc)
        c.alignment = lft(); c.font = fnt(bold=(col==1), size=10)
spacer(ws1, 21)

# ── Architecture Diagram (text) ───────────────────────────────────────────────
ws1.merge_cells("A22:F22")
ws1["A22"].value = "ARCHITECTURE OVERVIEW (Phase 1)"
ws1["A22"].fill = fill(DARK); ws1["A22"].font = fnt(bold=True, color=WHITE, size=11)
ws1["A22"].alignment = lft(); ws1.row_dimensions[22].height = 22

arch_lines = [
    "┌─────────────────────────────────────────────────────────────────┐",
    "│                    CONTROL PLANE SERVICE                        │",
    "│               (separate repo · own PostgreSQL DB)               │",
    "│                                                                 │",
    "│   POST /v1/cp/projects           GET /v1/cp/projects/{id}       │",
    "│   GET  /v1/cp/projects           PUT /v1/cp/projects/{id}       │",
    "│   DELETE /v1/cp/projects/{id}    POST /v1/cp/projects/{id}/restore │",
    "└──────────────────────────┬──────────────────────────────────────┘",
    "                           │  direct HTTP call (JWT auth)",
    "           ┌───────────────┼──────────────┬──────────────┐",
    "           ▼               ▼              ▼              ▼",
    "          EM           Construct          IH         Marketplace",
    "    (reads project  (reads project  (reads project  (reads project",
    "     for doc scope)  for Journey)    for routing)   for listing)",
]
for i, line in enumerate(arch_lines, 23):
    ws1.merge_cells(f"A{i}:F{i}")
    c = ws1[f"A{i}"]
    c.value = f"  {line}"
    c.fill = fill(LIGHT if i % 2 == 0 else WHITE)
    c.font = Font(name="Courier New", size=9, color=DARK)
    c.alignment = lft(); c.border = bdr()
    ws1.row_dimensions[i].height = 16

# column widths
for col, w in enumerate([28, 60, 22, 16, 10, 10], 1):
    ws1.column_dimensions[get_column_letter(col)].width = w


# ══════════════════════════════════════════════════════════════════════════════
# SHEET 2 — DATABASE SCHEMA
# ══════════════════════════════════════════════════════════════════════════════
ws2 = wb.create_sheet("DB Schema")
ws2.sheet_view.showGridLines = False

title_row(ws2, 1, "Control Plane — Project Database Schema", 7)
subtitle_row(ws2, 2, "Table: public.project  |  Owner: Control Plane PostgreSQL  |  No tower_id — projects are cross-tower by design", 7, bg=TEAL)
spacer(ws2, 3)

# Main table
ws2.merge_cells("A4:G4")
ws2["A4"].value = "TABLE: public.project"
ws2["A4"].fill = fill(DARK); ws2["A4"].font = fnt(bold=True, color=WHITE, size=11)
ws2["A4"].alignment = lft(); ws2.row_dimensions[4].height = 22

hdr_row(ws2, 5, ["Column", "Data Type", "Nullable", "Default", "Category", "Notes", "Used By Towers"], [24, 18, 10, 18, 18, 44, 28], bg=NAVY)

schema = [
    # (column, type, nullable, default, category, notes, towers)
    ("project_id",            "UUID",         "NO",  "gen_random_uuid()", "Identity",  "Primary key",                                                           "All"),
    ("tenant_id",             "VARCHAR(255)", "NO",  "—",                 "Identity",  "Tenant scoping — all queries filter by this",                           "All"),
    ("user_id",               "VARCHAR(255)", "YES", "—",                 "Identity",  "Keycloak user ID of creator",                                           "CP"),
    ("created_by",            "VARCHAR(255)", "YES", "—",                 "Identity",  "Display name of creator",                                               "CP"),
    ("title",                 "VARCHAR(100)", "NO",  "—",                 "Core",      "Project name. Unique per tenant. Exposed as project_name in API",        "All"),
    ("status",                "VARCHAR",      "NO",  "'Draft'",           "Core",      "Draft | Active | Archived",                                             "All"),
    ("project_type",          "VARCHAR",      "YES", "—",                 "Core",      "Opportunity | Pre-Opportunity | ITSM",                                  "Construct, IH"),
    ("client",                "VARCHAR",      "YES", "—",                 "Core",      "Client / account name",                                                 "All"),
    ("industry",              "JSONB",        "YES", "—",                 "Core",      "Array of industry strings e.g. [\"Pharma\", \"Finance\"]",              "Construct, EM"),
    ("description",           "VARCHAR",      "YES", "—",                 "Core",      "Free-text project description",                                         "All"),
    ("project_start_date",    "TIMESTAMP",    "YES", "—",                 "Timeline",  "Project start date",                                                    "CP, Construct"),
    ("project_end_date",      "TIMESTAMP",    "YES", "—",                 "Timeline",  "Project end date",                                                      "CP, Construct"),
    ("team_members",          "JSONB",        "YES", "—",                 "Access",    "[{id, first_name, last_name, role}] — controls who can access project",  "All"),
    ("models",                "JSONB",        "YES", "—",                 "AI Config", "Array of LLM model identifiers approved for this project",              "Construct, IH"),
    ("agent_selection_policy","VARCHAR",      "YES", "—",                 "AI Config", "How agents are selected: auto | manual | policy-name",                  "IH, Construct"),
    ("context",               "JSONB",        "YES", "—",                 "Context",   "Project context blob — used to prime AI sessions",                      "Construct, EM"),
    ("attachments",           "JSONB",        "YES", "—",                 "Context",   "Attached file metadata",                                                "Construct, EM"),
    ("chat_session_id",       "UUID",         "YES", "—",                 "Link",      "Linked chat session that created this project",                         "Construct"),
    ("em_project_id",         "VARCHAR",      "NO",  "—",                 "Link",      "External EM reference ID for document scoping",                         "EM"),
    ("ingestion_id",          "VARCHAR",      "YES", "—",                 "Link",      "EM ingestion tracking ID",                                              "EM"),
    ("classification",        "VARCHAR",      "YES", "—",                 "Governance","Data classification level",                                             "CP, EM"),
    ("external_config",       "JSONB",        "YES", "—",                 "Config",    "ITSM/GitHub config: {itsm: {github_url, github_branch, github_token}}", "Construct"),
    ("current_version",       "INT",          "NO",  "0",                 "Audit",     "Optimistic lock / version counter",                                     "CP"),
    ("is_deleted",            "BOOLEAN",      "NO",  "false",             "Audit",     "Soft-delete flag (archive). Hard deletes never happen.",                 "CP"),
    ("created_at",            "TIMESTAMP",    "NO",  "now()",             "Audit",     "Record creation timestamp",                                             "CP"),
    ("updated_at",            "TIMESTAMPTZ",  "YES", "—",                 "Audit",     "Last update timestamp (auto-updated by trigger)",                       "CP"),
    ("deleted_at",            "TIMESTAMP",    "YES", "—",                 "Audit",     "Populated when is_deleted = true",                                      "CP"),
]

cat_colors = {
    "Identity":   BLUE,
    "Core":       TEAL,
    "Timeline":   CYAN,
    "Access":     PURPLE,
    "AI Config":  GREEN,
    "Context":    AMBER,
    "Link":       RED,
    "Governance": GREY,
    "Config":     NAVY,
    "Audit":      MUTED,
}

for r, (col, dtype, nullable, default, cat, notes, towers) in enumerate(schema, 6):
    cc = cat_colors.get(cat, GREY)
    row_bg = "F8FAFF" if r % 2 == 0 else WHITE
    ws2.row_dimensions[r].height = 22
    vals = [col, dtype, nullable, default, cat, notes, towers]
    for ci, val in enumerate(vals, 1):
        cell = ws2.cell(row=r, column=ci, value=val)
        cell.border = bdr(); cell.alignment = lft()
        if ci == 1:   cell.font = fnt(bold=True, color=NAVY, size=10); cell.fill = fill(row_bg)
        elif ci == 2: cell.font = fnt(color=PURPLE, size=9); cell.fill = fill(row_bg)
        elif ci == 3:
            cell.font = fnt(color=RED if nullable=="NO" else GREY, size=9, bold=(nullable=="NO"))
            cell.fill = fill(row_bg); cell.alignment = ctr()
        elif ci == 4: cell.font = fnt(color=GREY, size=9, italic=True); cell.fill = fill(row_bg)
        elif ci == 5:
            cell.font = fnt(bold=True, color=cc, size=9); cell.fill = fill(cc + "22")
        elif ci == 6: cell.font = fnt(color=DARK, size=9); cell.fill = fill(row_bg)
        elif ci == 7: cell.font = fnt(bold=True, color=TEAL, size=9); cell.fill = fill(BG_CYAN)

spacer(ws2, len(schema)+7)
r2 = len(schema) + 8

# Related tables note
ws2.merge_cells(f"A{r2}:G{r2}")
ws2[f"A{r2}"].value = "RELATED TABLES (remain in Control Plane DB)"
ws2[f"A{r2}"].fill = fill(DARK); ws2[f"A{r2}"].font = fnt(bold=True, color=WHITE, size=11)
ws2[f"A{r2}"].alignment = lft(); ws2.row_dimensions[r2].height = 22

related = [
    ("project_context",     "Stores file attachments and context items per project. FK → project.project_id"),
    ("project_team_member", "Normalised team member rows with roles. FK → project.project_id"),
    ("project_version",     "Version history / audit trail of project changes. FK → project.project_id"),
]
hdr_row(ws2, r2+1, ["Table", "Purpose"], [28, 80], bg=GREY)
for i, (t, p) in enumerate(related, r2+2):
    ws2.row_dimensions[i].height = 22
    for ci, val in enumerate([t, p], 1):
        c = ws2.cell(row=i, column=ci, value=val)
        c.fill = fill(BG_BLUE if i % 2 == 0 else WHITE)
        c.font = fnt(bold=(ci==1), color=NAVY if ci==1 else DARK, size=10)
        c.alignment = lft(); c.border = bdr()

# Uniqueness constraint
r3 = r2 + 6
ws2.merge_cells(f"A{r3}:G{r3}")
ws2[f"A{r3}"].value = "  ⚠  UNIQUE CONSTRAINT: (tenant_id, title) — two projects cannot share the same name within a tenant"
ws2[f"A{r3}"].fill = fill(AMBER+"33"); ws2[f"A{r3}"].font = fnt(bold=True, color=AMBER, size=10)
ws2[f"A{r3}"].alignment = lft(); ws2.row_dimensions[r3].height = 24

for col, w in enumerate([24, 18, 10, 18, 18, 44, 28], 1):
    ws2.column_dimensions[get_column_letter(col)].width = w


# ══════════════════════════════════════════════════════════════════════════════
# SHEET 3 — PUBLIC API CONTRACT
# ══════════════════════════════════════════════════════════════════════════════
ws3 = wb.create_sheet("CP Public API")
ws3.sheet_view.showGridLines = False

title_row(ws3, 1, "Control Plane — Public API Contract (What Each Tower Calls)", 8)
subtitle_row(ws3, 2, "Base URL: https://control-plane.internal/v1/cp  |  Auth: Bearer JWT  |  Content-Type: application/json", 8, bg=TEAL)
spacer(ws3, 3)

ws3.merge_cells("A4:H4")
ws3["A4"].value = "PROJECT ENDPOINTS"
ws3["A4"].fill = fill(DARK); ws3["A4"].font = fnt(bold=True, color=WHITE, size=11)
ws3["A4"].alignment = lft(); ws3.row_dimensions[4].height = 22

hdr_row(ws3, 5, ["Method", "Endpoint", "Who Calls It", "Request Body / Params", "Response", "Auth Scope", "Notes", "Phase"], [10, 36, 22, 44, 44, 20, 36, 10], bg=NAVY)

method_colors = {"GET": GREEN, "POST": BLUE, "PUT": AMBER, "DELETE": RED, "PATCH": PURPLE}

apis = [
    # (method, endpoint, caller, request, response, auth, notes, phase)
    ("POST",   "/projects",
     "Control Plane UI",
     "multipart/form-data: project_name*, project_type, client, industry[], team_members[], models[], agent_selection_policy, project_description, start_date, end_date, itsm_config",
     "{ project_id, em_project_id?, chat_sessions? }",
     "CP Admin role",
     "Creates project. Fires canvas.project.created event to notification service.",
     "1"),

    ("GET",    "/projects",
     "All towers — project list views",
     "Query params: ?project_type=&status=&search=",
     "{ created_by_me: ProjectItem[], assigned_to_me: ProjectItem[] }",
     "Any tower JWT",
     "Towers use this to populate project dropdowns and lists.",
     "1"),

    ("GET",    "/projects/{project_id}",
     "All towers — detail/context reads",
     "Path param: project_id (UUID)",
     "{ project_id, project_name, project_type, client, industry, team_members, description, models, agent_selection_policy, start_date, end_date, status, context, attachments, em_project_id, external_config }",
     "Any tower JWT",
     "Primary read endpoint. EM uses em_project_id. IH uses models + agent_selection_policy. Construct uses context + team_members.",
     "1"),

    ("GET",    "/projects/archived",
     "Control Plane UI",
     "No params",
     "ProjectItem[]",
     "CP Admin role",
     "Returns soft-deleted projects for restore workflow.",
     "1"),

    ("PUT",    "/projects/{project_id}",
     "Control Plane UI",
     "multipart/form-data: any subset of create fields",
     "204 No Content",
     "CP Admin role",
     "Fires canvas.project.details_updated event on success.",
     "1"),

    ("DELETE", "/projects/{project_id}",
     "Control Plane UI",
     "No body",
     "204 No Content",
     "CP Admin role",
     "Soft delete — sets is_deleted=true, deleted_at=now(). Fires canvas.project.archived event.",
     "1"),

    ("POST",   "/projects/{project_id}/restore",
     "Control Plane UI",
     "No body",
     "{ project_id } or 204",
     "CP Admin role",
     "Restores archived project. Fires canvas.project.restored event.",
     "1"),

    ("POST",   "/projects/context",
     "Control Plane UI",
     "multipart/form-data: project_id*, contexts (JSON), files (PDF/PPT/XLS)",
     "{ project_id, ingestion_id, message }",
     "CP Admin role",
     "Uploads context documents. Triggers EM ingestion pipeline.",
     "1"),

    ("PUT",    "/projects/context/{context_id}",
     "Control Plane UI",
     "multipart/form-data: project_id, context_title, context_description, document_list, files",
     "{ updated context }",
     "CP Admin role",
     "Updates an existing context item.",
     "1"),

    ("DELETE", "/projects/{project_id}/context/{context_id}",
     "Control Plane UI",
     "No body",
     "204 No Content",
     "CP Admin role",
     "Removes a context item and its attachments.",
     "1"),

    ("GET",    "/projects/type",
     "Control Plane UI (create form)",
     "No params",
     "ProjectTypeOption[]",
     "Any tower JWT",
     "Reference data for project type dropdown.",
     "1"),

    ("GET",    "/projects/clients",
     "Control Plane UI (create form)",
     "No params",
     "{ client_id, client_name }[]",
     "Any tower JWT",
     "Reference data for client dropdown.",
     "1"),

    ("GET",    "/projects/industries",
     "Control Plane UI (create form)",
     "No params",
     "ProjectIndustryOption[]",
     "Any tower JWT",
     "Reference data for industry multi-select.",
     "1"),
]

for r, (method, endpoint, caller, req, resp, auth, notes, phase) in enumerate(apis, 6):
    mc = method_colors.get(method, GREY)
    row_bg = "F8FAFF" if r % 2 == 0 else WHITE
    ws3.row_dimensions[r].height = 46
    vals = [method, endpoint, caller, req, resp, auth, notes, phase]
    for ci, val in enumerate(vals, 1):
        c = ws3.cell(row=r, column=ci, value=val)
        c.border = bdr(); c.alignment = top_lft()
        if ci == 1:
            c.fill = fill(mc+"33"); c.font = fnt(bold=True, color=mc, size=10); c.alignment = ctr()
        elif ci == 2:
            c.fill = fill(row_bg); c.font = Font(name="Courier New", size=9, color=NAVY, bold=True)
        elif ci == 3:
            c.fill = fill(BG_CYAN); c.font = fnt(bold=True, color=TEAL, size=9)
        elif ci == 4:
            c.fill = fill(row_bg); c.font = Font(name="Courier New", size=8, color=GREY)
        elif ci == 5:
            c.fill = fill(row_bg); c.font = Font(name="Courier New", size=8, color=PURPLE)
        elif ci == 6:
            c.fill = fill(BG_PURP); c.font = fnt(color=PURPLE, size=9); c.alignment = ctr()
        elif ci == 7:
            c.fill = fill(row_bg); c.font = fnt(color=GREY, size=9)
        elif ci == 8:
            c.fill = fill(GREEN+"33"); c.font = fnt(bold=True, color=GREEN, size=10); c.alignment = ctr()

for col, w in enumerate([10, 36, 22, 44, 44, 20, 36, 10], 1):
    ws3.column_dimensions[get_column_letter(col)].width = w


# ══════════════════════════════════════════════════════════════════════════════
# SHEET 4 — TOWER CONSUMPTION MAP
# ══════════════════════════════════════════════════════════════════════════════
ws4 = wb.create_sheet("Tower Consumption")
ws4.sheet_view.showGridLines = False

title_row(ws4, 1, "How Each Tower Consumes Project Data from Control Plane", 7)
subtitle_row(ws4, 2, "Phase 1: Direct API calls  |  Phase 2: Local cache fed by events", 7, bg=TEAL)
spacer(ws4, 3)

tower_colors = {"Construct": BLUE, "EM": GREEN, "IH": PURPLE, "Marketplace": AMBER}

towers_data = [
    {
        "tower": "Construct",
        "color": BLUE,
        "purpose": "Journey orchestration — a Journey is always linked to a project. Steps, agents, and HITL tasks inherit project context and team membership.",
        "fields_needed": "project_id, project_name, status, client, team_members, context, attachments, models, agent_selection_policy",
        "when": "User opens Journey · User assigns step · User filters by project",
        "api_calls": [
            ("GET /v1/cp/projects",            "Populate project dropdown when creating/linking a Journey"),
            ("GET /v1/cp/projects/{id}",        "Load project context, team, models when opening a Journey"),
        ],
        "phase2_cache": "project_snapshot: { project_id, project_name, status, client, team_members, models } — refreshed on project.updated event",
        "create_access": "No — Construct cannot create projects. Read-only consumer.",
    },
    {
        "tower": "EM",
        "color": GREEN,
        "purpose": "Enterprise Memory scopes document retrieval to a project using em_project_id. Without project context, EM returns global docs.",
        "fields_needed": "project_id, em_project_id, client, industry, classification",
        "when": "AI session starts for a project · Document search within project scope",
        "api_calls": [
            ("GET /v1/cp/projects/{id}",  "Get em_project_id to scope document retrieval"),
        ],
        "phase2_cache": "project_em_ref: { project_id, em_project_id, industry, classification } — refreshed on project.created / project.updated",
        "create_access": "No — EM is a consumer only.",
    },
    {
        "tower": "IH",
        "color": PURPLE,
        "purpose": "Intelligent Hub routes agent requests scoped to a project. Uses models list and agent_selection_policy to pick the right LLM/agent.",
        "fields_needed": "project_id, project_name, project_type, models, agent_selection_policy, team_members",
        "when": "Agent routing request arrives with project_id · Agent assignment to journey step",
        "api_calls": [
            ("GET /v1/cp/projects/{id}", "Get models + agent_selection_policy for routing decision"),
        ],
        "phase2_cache": "project_routing_config: { project_id, models, agent_selection_policy } — refreshed on project.updated",
        "create_access": "No — IH is a consumer only.",
    },
    {
        "tower": "Marketplace",
        "color": AMBER,
        "purpose": "Marketplace items (agents, templates, prompts) can be scoped to a project or published globally. Project context drives which items appear.",
        "fields_needed": "project_id, project_name, client, industry, status",
        "when": "User browses Marketplace within a project · Agent published to a project",
        "api_calls": [
            ("GET /v1/cp/projects",      "List available projects for scoping marketplace items"),
            ("GET /v1/cp/projects/{id}", "Get project detail for scoped marketplace view"),
        ],
        "phase2_cache": "project_ref: { project_id, project_name, client, industry, status } — refreshed on project.created / project.archived",
        "create_access": "No — Marketplace is a consumer only.",
    },
]

row = 4
for td in towers_data:
    cc = td["color"]
    # Tower header
    ws4.merge_cells(f"A{row}:G{row}")
    ws4[f"A{row}"].value = f"  {td['tower'].upper()}"
    ws4[f"A{row}"].fill = fill(cc); ws4[f"A{row}"].font = fnt(bold=True, color=WHITE, size=12)
    ws4[f"A{row}"].alignment = lft(); ws4.row_dimensions[row].height = 26
    row += 1

    detail_rows = [
        ("Purpose",          td["purpose"]),
        ("Fields needed",    td["fields_needed"]),
        ("When called",      td["when"]),
        ("Phase 2 cache",    td["phase2_cache"]),
        ("Create access?",   td["create_access"]),
    ]
    for label, value in detail_rows:
        ws4.row_dimensions[row].height = 28
        lc = ws4.cell(row=row, column=1, value=label)
        lc.fill = fill(cc+"22"); lc.font = fnt(bold=True, color=cc, size=10)
        lc.border = bdr(); lc.alignment = lft()
        ws4.merge_cells(f"B{row}:G{row}")
        vc = ws4.cell(row=row, column=2, value=value)
        vc.fill = fill("F8FAFF"); vc.font = fnt(size=10, color=DARK)
        vc.border = bdr(); vc.alignment = lft()
        row += 1

    # API calls sub-table
    ws4.row_dimensions[row].height = 20
    hdr = ws4.cell(row=row, column=1, value="API Calls")
    hdr.fill = fill(cc+"22"); hdr.font = fnt(bold=True, color=cc, size=10); hdr.border = bdr(); hdr.alignment = lft()
    ws4.merge_cells(f"B{row}:G{row}")
    ws4.cell(row=row, column=2).border = bdr()
    row += 1

    for endpoint, purpose in td["api_calls"]:
        ws4.row_dimensions[row].height = 22
        ec = ws4.cell(row=row, column=1, value="")
        ec.fill = fill(WHITE); ec.border = bdr()
        ws4.cell(row=row, column=2).value = endpoint
        ws4.cell(row=row, column=2).font = Font(name="Courier New", size=9, color=NAVY, bold=True)
        ws4.cell(row=row, column=2).fill = fill(WHITE); ws4.cell(row=row, column=2).border = bdr()
        ws4.merge_cells(f"C{row}:G{row}")
        pc = ws4.cell(row=row, column=3, value=purpose)
        pc.fill = fill(WHITE); pc.font = fnt(color=GREY, size=9); pc.border = bdr(); pc.alignment = lft()
        row += 1

    spacer(ws4, row, 10); row += 1

for col, w in enumerate([22, 28, 12, 12, 12, 12, 12], 1):
    ws4.column_dimensions[get_column_letter(col)].width = w
ws4.column_dimensions["B"].width = 32
ws4.column_dimensions["C"].width = 55


# ══════════════════════════════════════════════════════════════════════════════
# SHEET 5 — EVENT SCHEMA (Phase 2)
# ══════════════════════════════════════════════════════════════════════════════
ws5 = wb.create_sheet("Event Schema (Phase 2)")
ws5.sheet_view.showGridLines = False

title_row(ws5, 1, "Control Plane — Event Schema for Phase 2 (Async Tower Sync)", 7)
subtitle_row(ws5, 2, "Foundation: Extend existing event_helper.py  |  Broker: Notification Service + Redis Pub/Sub  |  No Kafka needed", 7, bg=PURPLE)
spacer(ws5, 3)

# Existing foundation note
ws5.merge_cells("A4:G4")
ws5["A4"].value = "EXISTING FOUNDATION — event_helper.py already fires these events to the notification service"
ws5["A4"].fill = fill(GREEN+"33"); ws5["A4"].font = fnt(bold=True, color=GREEN, size=10)
ws5["A4"].alignment = lft(); ws5.row_dimensions[4].height = 22

existing = ["canvas.project.created", "canvas.project.details_updated", "canvas.journey.created",
            "canvas.journey_step.added", "canvas.journey_step.updated", "canvas.journey_step.removed",
            "canvas.task.assigned", "canvas.session.created"]
ws5.merge_cells("A5:G5")
ws5["A5"].value = "  " + "  ·  ".join(existing)
ws5["A5"].fill = fill(BG_GRN); ws5["A5"].font = Font(name="Courier New", size=9, color=TEAL)
ws5["A5"].alignment = lft(); ws5.row_dimensions[5].height = 22
spacer(ws5, 6)

ws5.merge_cells("A7:G7")
ws5["A7"].value = "PHASE 2 EVENT CATALOGUE — Control Plane emits these; towers subscribe to sync their local project_snapshot"
ws5["A7"].fill = fill(DARK); ws5["A7"].font = fnt(bold=True, color=WHITE, size=11)
ws5["A7"].alignment = lft(); ws5.row_dimensions[7].height = 22

hdr_row(ws5, 8, ["Event Name", "Trigger", "Payload Fields", "Towers that consume", "Action on receipt", "Priority", "Phase"], [32, 28, 44, 24, 44, 12, 10], bg=NAVY)

events = [
    ("controlplane.project.created",
     "POST /projects succeeds",
     "project_id, project_name, tenant_id, client, industry, status, team_members, models, agent_selection_policy, em_project_id, created_at",
     "Construct, EM, IH, Marketplace",
     "Insert row into local project_snapshot table",
     "HIGH", "2"),

    ("controlplane.project.updated",
     "PUT /projects/{id} succeeds",
     "project_id, tenant_id, changed_fields: {}, updated_at",
     "Construct, EM, IH, Marketplace",
     "Update matching row in project_snapshot; log sync_at",
     "HIGH", "2"),

    ("controlplane.project.archived",
     "DELETE /projects/{id} (soft delete)",
     "project_id, tenant_id, archived_at",
     "Construct, EM, IH, Marketplace",
     "Set status='Archived' in project_snapshot; hide from active lists",
     "HIGH", "2"),

    ("controlplane.project.restored",
     "POST /projects/{id}/restore",
     "project_id, tenant_id, restored_at",
     "Construct, EM, IH, Marketplace",
     "Set status='Active' in project_snapshot",
     "MEDIUM", "2"),

    ("controlplane.project.member_added",
     "PUT /projects/{id} with new team member",
     "project_id, tenant_id, member: {id, first_name, last_name, role}",
     "Construct, IH",
     "Append member to project_snapshot.team_members; re-evaluate access",
     "HIGH", "2"),

    ("controlplane.project.member_removed",
     "PUT /projects/{id} removing team member",
     "project_id, tenant_id, member_id",
     "Construct, IH",
     "Remove member from project_snapshot.team_members; revoke access",
     "HIGH", "2"),

    ("controlplane.project.context_added",
     "POST /projects/context succeeds",
     "project_id, tenant_id, ingestion_id, context_title",
     "EM",
     "Trigger EM re-index for project scope",
     "MEDIUM", "2"),

    ("controlplane.project.context_removed",
     "DELETE /projects/{id}/context/{ctx_id}",
     "project_id, tenant_id, context_id",
     "EM",
     "Remove document from EM index for project scope",
     "MEDIUM", "2"),
]

priority_colors = {"HIGH": RED, "MEDIUM": AMBER, "LOW": GREEN}

for r, (event, trigger, payload, consumers, action, priority, phase) in enumerate(events, 9):
    pc = priority_colors.get(priority, GREY)
    row_bg = "F8FAFF" if r % 2 == 0 else WHITE
    ws5.row_dimensions[r].height = 46
    vals = [event, trigger, payload, consumers, action, priority, phase]
    for ci, val in enumerate(vals, 1):
        c = ws5.cell(row=r, column=ci, value=val); c.border = bdr(); c.alignment = top_lft()
        if ci == 1:
            c.fill = fill(PURPLE+"22"); c.font = Font(name="Courier New", size=9, color=PURPLE, bold=True)
        elif ci == 2:
            c.fill = fill(row_bg); c.font = fnt(color=GREY, size=9)
        elif ci == 3:
            c.fill = fill(row_bg); c.font = Font(name="Courier New", size=8, color=DARK)
        elif ci == 4:
            c.fill = fill(BG_CYAN); c.font = fnt(bold=True, color=TEAL, size=9)
        elif ci == 5:
            c.fill = fill(row_bg); c.font = fnt(color=DARK, size=9)
        elif ci == 6:
            c.fill = fill(pc+"33"); c.font = fnt(bold=True, color=pc, size=9); c.alignment = ctr()
        elif ci == 7:
            c.fill = fill(AMBER+"22"); c.font = fnt(bold=True, color=AMBER, size=10); c.alignment = ctr()

spacer(ws5, len(events)+10)
rn = len(events) + 11

# Event envelope structure
ws5.merge_cells(f"A{rn}:G{rn}")
ws5[f"A{rn}"].value = "STANDARD EVENT ENVELOPE (JSON)"
ws5[f"A{rn}"].fill = fill(DARK); ws5[f"A{rn}"].font = fnt(bold=True, color=WHITE, size=11)
ws5[f"A{rn}"].alignment = lft(); ws5.row_dimensions[rn].height = 22

envelope = [
    '{',
    '  "event":      "controlplane.project.created",',
    '  "version":    "1.0",',
    '  "event_id":   "uuid-v4",',
    '  "tenant_id":  "takeda-prod",',
    '  "timestamp":  "2026-07-03T10:00:00Z",',
    '  "source":     "control-plane-service",',
    '  "payload": {',
    '    "project_id":   "uuid",',
    '    "project_name": "Accenture Q3 Strategy",',
    '    "... other fields per event catalogue above ..."',
    '  }',
    '}',
]
for i, line in enumerate(envelope, rn+1):
    ws5.merge_cells(f"A{i}:G{i}")
    c = ws5[f"A{i}"]
    c.value = f"  {line}"
    c.fill = fill(LIGHT if i % 2 == 0 else WHITE)
    c.font = Font(name="Courier New", size=9, color=DARK)
    c.alignment = lft(); c.border = bdr()
    ws5.row_dimensions[i].height = 16

for col, w in enumerate([32, 28, 44, 24, 44, 12, 10], 1):
    ws5.column_dimensions[get_column_letter(col)].width = w


# ══════════════════════════════════════════════════════════════════════════════
# SHEET 6 — MIGRATION CHECKLIST
# ══════════════════════════════════════════════════════════════════════════════
ws6 = wb.create_sheet("Migration Checklist")
ws6.sheet_view.showGridLines = False

title_row(ws6, 1, "Control Plane Migration — Task Checklist", 6)
subtitle_row(ws6, 2, "Phase 1 (API Split) · Phase 2 (Events) · Owner · Status", 6, bg=TEAL)
spacer(ws6, 3)

hdr_row(ws6, 4, ["#", "Task", "Phase", "Owner", "Effort", "Status"], [5, 66, 10, 18, 12, 14])

tasks = [
    # Phase 1
    ("1",  "Create new Control Plane repo with FastAPI skeleton",                                             "1", "Backend",  "S",  "To Do"),
    ("2",  "Provision separate PostgreSQL DB for Control Plane",                                              "1", "Infra",    "S",  "To Do"),
    ("3",  "Migrate project, project_context, project_team_member, project_version tables to CP DB",          "1", "Backend",  "M",  "To Do"),
    ("4",  "Implement all /v1/cp/projects endpoints in CP service",                                           "1", "Backend",  "M",  "To Do"),
    ("5",  "Add JWT validation + RBAC middleware to CP service",                                              "1", "Backend",  "M",  "To Do"),
    ("6",  "Update existing backend to proxy /v1/projects → CP service (or deprecate directly)",              "1", "Backend",  "M",  "To Do"),
    ("7",  "Update Construct frontend to call CP API for project reads",                                      "1", "Frontend", "M",  "To Do"),
    ("8",  "Update EM service to call CP API for em_project_id lookups",                                      "1", "Backend",  "S",  "To Do"),
    ("9",  "Update IH service to call CP API for models + agent_selection_policy",                            "1", "Backend",  "S",  "To Do"),
    ("10", "Update Marketplace to call CP API for project scoping",                                           "1", "Backend",  "S",  "To Do"),
    ("11", "Move Project create/edit UI from Playground side panel to standalone CP Admin page",              "1", "Frontend", "L",  "To Do"),
    ("12", "Add Projects section to Control Plane sidebar (CP Admin → Projects)",                             "1", "Frontend", "S",  "To Do"),
    ("13", "Write data migration script to copy existing projects to CP DB",                                  "1", "Backend",  "M",  "To Do"),
    ("14", "Smoke test: create project in CP, verify Construct Journey can read it",                          "1", "QA",       "S",  "To Do"),
    ("15", "Deprecate /v1/projects route from old backend after validation",                                  "1", "Backend",  "S",  "To Do"),
    # Phase 2
    ("16", "Extend event_helper.py in CP service to emit controlplane.project.* events",                     "2", "Backend",  "M",  "Backlog"),
    ("17", "Add project_snapshot table to Construct DB",                                                     "2", "Backend",  "S",  "Backlog"),
    ("18", "Build subscriber in Construct to consume project events and populate snapshot",                   "2", "Backend",  "M",  "Backlog"),
    ("19", "Add project_snapshot table to EM DB + subscriber",                                               "2", "Backend",  "M",  "Backlog"),
    ("20", "Add project_routing_config table to IH DB + subscriber",                                         "2", "Backend",  "S",  "Backlog"),
    ("21", "Switch Construct Journey read from direct CP API call → local project_snapshot",                  "2", "Backend",  "S",  "Backlog"),
    ("22", "Add cache-miss fallback: if snapshot stale > 5 min, call CP API to refresh",                     "2", "Backend",  "S",  "Backlog"),
    ("23", "Load test: verify towers remain available during CP service downtime (events buffer)",             "2", "QA",       "M",  "Backlog"),
]

effort_colors = {"S": GREEN, "M": AMBER, "L": RED}
status_colors = {"To Do": BLUE, "In Progress": AMBER, "Done": GREEN, "Backlog": GREY}
phase_colors  = {"1": TEAL, "2": PURPLE}

for r, (num, task, phase, owner, effort, status) in enumerate(tasks, 5):
    row_bg = "F8FAFF" if r % 2 == 0 else WHITE
    ws6.row_dimensions[r].height = 26
    ec = effort_colors.get(effort, GREY)
    sc = status_colors.get(status, GREY)
    pc = phase_colors.get(phase, GREY)
    vals = [num, task, phase, owner, effort, status]
    for ci, val in enumerate(vals, 1):
        c = ws6.cell(row=r, column=ci, value=val)
        c.border = bdr(); c.alignment = lft()
        if ci == 1:
            c.fill = fill(row_bg); c.font = fnt(bold=True, color=GREY, size=10); c.alignment = ctr()
        elif ci == 2:
            c.fill = fill(row_bg); c.font = fnt(size=10, color=DARK)
        elif ci == 3:
            c.fill = fill(pc+"33"); c.font = fnt(bold=True, color=pc, size=10); c.alignment = ctr()
        elif ci == 4:
            c.fill = fill(row_bg); c.font = fnt(color=GREY, size=10); c.alignment = ctr()
        elif ci == 5:
            c.fill = fill(ec+"33"); c.font = fnt(bold=True, color=ec, size=10); c.alignment = ctr()
        elif ci == 6:
            c.fill = fill(sc+"22"); c.font = fnt(bold=True, color=sc, size=10); c.alignment = ctr()

# Phase divider
ws6.row_dimensions[19].height = 4

# Legend
rleg = len(tasks) + 7
ws6.merge_cells(f"A{rleg}:F{rleg}")
ws6[f"A{rleg}"].value = "LEGEND"
ws6[f"A{rleg}"].fill = fill(DARK); ws6[f"A{rleg}"].font = fnt(bold=True, color=WHITE, size=10)
ws6[f"A{rleg}"].alignment = lft(); ws6.row_dimensions[rleg].height = 20

legend = [("Effort S", "Small — < 1 day", GREEN), ("Effort M", "Medium — 2–3 days", AMBER),
          ("Effort L", "Large — 1 week+", RED), ("Phase 1", "API Split — must complete before repo cutover", TEAL),
          ("Phase 2", "Event Sync — do when direct API calls become a bottleneck", PURPLE)]
for i, (label, desc, lc) in enumerate(legend, rleg+1):
    ws6.row_dimensions[i].height = 20
    for ci, val in enumerate([label, desc, "", "", "", ""], 1):
        c = ws6.cell(row=i, column=ci, value=val)
        c.fill = fill(lc+"22" if ci <= 2 else WHITE)
        c.font = fnt(bold=(ci==1), color=lc if ci==1 else DARK, size=9)
        c.border = bdr(); c.alignment = lft()

for col, w in enumerate([5, 66, 10, 18, 12, 14], 1):
    ws6.column_dimensions[get_column_letter(col)].width = w


# ── Save ──────────────────────────────────────────────────────────────────────
OUT = "/Users/c.sinha/Documents/RAI/UI/docs/specs/CP-Architecture-Migration.xlsx"
wb.save(OUT)
print(f"Saved: {OUT}")
