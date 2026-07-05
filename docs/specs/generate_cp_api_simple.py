"""
Control Plane — Cross-Tower API Design (Simple, AI-feel)
Phase 1 only · Two APIs · Per-tower consumption map
"""
import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from datetime import datetime

# ── AI-feel palette (dark/neon inspired) ─────────────────────────────────────
BG_DARK    = "0A0F1E"   # near-black background
BG_CARD    = "111827"   # card surface
BG_PANEL   = "1F2937"   # panel / row
ACCENT1    = "6366F1"   # indigo  — primary
ACCENT2    = "22D3EE"   # cyan    — highlight
ACCENT3    = "10B981"   # emerald — success / GET
ACCENT4    = "F59E0B"   # amber   — POST / warning
ACCENT5    = "A78BFA"   # violet  — secondary
WHITE      = "FFFFFF"
OFF_WHITE  = "F1F5F9"
MUTED      = "64748B"
LGREY      = "334155"
MID        = "1E3A5F"

# Tower brand colors
T_CONSTRUCT = "06B6D4"   # cyan
T_EM        = "10B981"   # emerald
T_IH        = "8B5CF6"   # violet
T_MP        = "F59E0B"   # amber

def fill(c):
    return PatternFill("solid", fgColor=c)

def fnt(bold=False, color=WHITE, size=11, italic=False, name="Segoe UI"):
    return Font(bold=bold, color=color, size=size, italic=italic, name=name)

def mono(size=9, color=ACCENT2, bold=False):
    return Font(name="Courier New", size=size, color=color, bold=bold)

def ctr():  return Alignment(horizontal="center", vertical="center", wrap_text=True)
def lft():  return Alignment(horizontal="left",   vertical="center", wrap_text=True)
def vtop(): return Alignment(horizontal="left",   vertical="top",    wrap_text=True)

def bdr(color=LGREY):
    s = Side(style="thin", color=color)
    return Border(left=s, right=s, top=s, bottom=s)

def accent_bdr(color=ACCENT1):
    a = Side(style="medium", color=color)
    s = Side(style="thin",   color=LGREY)
    return Border(left=a, right=s, top=s, bottom=s)

def set_col_widths(ws, widths):
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = w

def row_h(ws, row, h):
    ws.row_dimensions[row].height = h

def merge_fill(ws, r, c1, c2, value, bg, font, align=None, height=None):
    ws.merge_cells(f"{get_column_letter(c1)}{r}:{get_column_letter(c2)}{r}")
    cell = ws.cell(row=r, column=c1, value=value)
    cell.fill = fill(bg)
    cell.font = font
    cell.alignment = align or ctr()
    cell.border = bdr(LGREY)
    if height:
        row_h(ws, r, height)
    return cell


wb = openpyxl.Workbook()

# ═════════════════════════════════════════════════════════════════════════════
# SHEET 1 — COVER / OVERVIEW
# ═════════════════════════════════════════════════════════════════════════════
ws = wb.active
ws.title = "Overview"
ws.sheet_view.showGridLines = False
ws.sheet_properties.tabColor = ACCENT1

# Fill entire background
for row in range(1, 60):
    row_h(ws, row, 18)
    for col in range(1, 12):
        c = ws.cell(row=row, column=col, value="")
        c.fill = fill(BG_DARK)

set_col_widths(ws, [3, 18, 2, 18, 2, 18, 2, 18, 2, 18, 3])

# ── Hero banner ───────────────────────────────────────────────────────────────
for r in range(1, 5):
    row_h(ws, r, 10)

row_h(ws, 5, 14)
merge_fill(ws, 6, 1, 11, None, BG_PANEL, fnt(), height=8)

# Gradient-feel top bar
for r in range(7, 10):
    row_h(ws, r, 22)
    ws.merge_cells(f"A{r}:K{r}")
    ws.cell(row=r, column=1).fill = fill(ACCENT1)

row_h(ws, 7, 8)
row_h(ws, 9, 8)

# Main title
row_h(ws, 10, 48)
merge_fill(ws, 10, 1, 11,
    "  ◈  CONTROL PLANE  ·  Cross-Tower Project API",
    BG_DARK,
    fnt(bold=True, color=WHITE, size=22),
    lft())

# Subtitle
row_h(ws, 11, 28)
merge_fill(ws, 11, 1, 11,
    "  Phase 1 Design  ·  2 APIs  ·  4 Towers  ·  Zero new infrastructure",
    BG_DARK,
    fnt(italic=True, color=ACCENT2, size=13),
    lft())

# Generated badge
row_h(ws, 12, 22)
merge_fill(ws, 12, 1, 11,
    f"  ⚡ AI-assisted architecture document  ·  Generated {datetime.now().strftime('%B %Y')}  ·  For internal review",
    BG_PANEL,
    fnt(italic=True, color=MUTED, size=10),
    lft())

row_h(ws, 13, 12)

# ── The two APIs — visual cards ───────────────────────────────────────────────
row_h(ws, 14, 22)
merge_fill(ws, 14, 2, 10, "THE TWO APIs EVERY TOWER USES", BG_DARK, fnt(bold=True, color=ACCENT1, size=12), lft())

# API 1 card
for r in range(15, 23):
    row_h(ws, r, 20)

card1_rows = [
    (15, 26, "  GET  /v1/cp/projects",           mono(14, ACCENT3, True)),
    (16, 18, "  List all projects for the tenant",fnt(color=OFF_WHITE, size=11)),
    (17, 16, "  Query params:",                   fnt(color=MUTED, size=10)),
    (18, 16, "    ?status=active",                mono(9, ACCENT2)),
    (19, 16, "    ?search=<text>",                mono(9, ACCENT2)),
    (20, 16, "    ?project_type=<type>",           mono(9, ACCENT2)),
    (21, 16, "  Returns: ProjectItem[]",           mono(9, ACCENT5)),
    (22, 16, "  Auth: Bearer JWT (any tower)",     fnt(color=MUTED, size=9, italic=True)),
]
for r, h, val, f in card1_rows:
    row_h(ws, r, h)
    ws.merge_cells(f"B{r}:E{r}")
    c = ws.cell(row=r, column=2, value=val)
    c.fill = fill(BG_PANEL); c.font = f; c.alignment = lft()

# Left accent strip
for r in range(15, 23):
    ws.cell(row=r, column=2).border = Border(left=Side(style="thick", color=ACCENT3))

# API 2 card
card2_rows = [
    (15, 26, "  GET  /v1/cp/projects/{id}",       mono(14, ACCENT2, True)),
    (16, 18, "  Get full detail for one project",  fnt(color=OFF_WHITE, size=11)),
    (17, 16, "  Path param:",                      fnt(color=MUTED, size=10)),
    (18, 16, "    project_id  (UUID)",             mono(9, ACCENT2)),
    (19, 16, "  Returns:",                         fnt(color=MUTED, size=10)),
    (20, 16, "    project_id, project_name,",      mono(9, ACCENT5)),
    (21, 16, "    client, team_members, models,",  mono(9, ACCENT5)),
    (22, 16, "    em_project_id, context, ...",    mono(9, ACCENT5)),
]
for r, h, val, f in card2_rows:
    row_h(ws, r, h)
    ws.merge_cells(f"G{r}:J{r}")
    c = ws.cell(row=r, column=7, value=val)
    c.fill = fill(BG_PANEL); c.font = f; c.alignment = lft()

for r in range(15, 23):
    ws.cell(row=r, column=7).border = Border(left=Side(style="thick", color=ACCENT2))

row_h(ws, 23, 14)

# ── Architecture flow ─────────────────────────────────────────────────────────
row_h(ws, 24, 22)
merge_fill(ws, 24, 2, 10, "ARCHITECTURE — PHASE 1 (DIRECT API)", BG_DARK, fnt(bold=True, color=ACCENT1, size=12), lft())

flow_lines = [
    "  ┌──────────────────────────────────────────────────────────────┐",
    "  │              CONTROL PLANE  (separate service + DB)           │",
    "  │    GET /v1/cp/projects   ·   GET /v1/cp/projects/{id}         │",
    "  └─────────────────────────┬────────────────────────────────────┘",
    "                            │  HTTP  ·  JWT Bearer Auth",
    "          ┌─────────────────┼─────────────────┬──────────────┐",
    "          ▼                 ▼                 ▼              ▼",
    "       Construct            EM                IH         Marketplace",
    "     (Journey /          (Doc scope        (Agent       (Item scope",
    "      Steps /             via               routing)     by project)",
    "      HITL)              em_project_id)",
]
for i, line in enumerate(flow_lines, 25):
    row_h(ws, i, 17)
    ws.merge_cells(f"A{i}:K{i}")
    c = ws.cell(row=i, column=1, value=line)
    c.fill = fill(BG_PANEL if i % 2 == 0 else BG_DARK)
    c.font = Font(name="Courier New", size=9, color=ACCENT5 if "▼" in line or "│" in line or "┌" in line or "└" in line or "┐" in line else OFF_WHITE)
    c.alignment = lft()

row_h(ws, 36, 12)

# ── Principle boxes ───────────────────────────────────────────────────────────
row_h(ws, 37, 20)
merge_fill(ws, 37, 2, 10, "DESIGN PRINCIPLES", BG_DARK, fnt(bold=True, color=ACCENT1, size=12), lft())

principles = [
    (ACCENT3, "Single Source of Truth", "Control Plane owns all project data. No tower stores or duplicates project records."),
    (ACCENT2, "Read-Only Consumers",    "Construct, EM, IH, Marketplace can only READ projects. Create / Update / Delete happen in CP only."),
    (ACCENT4, "No New Infrastructure",  "Phase 1 uses plain HTTP REST. No Kafka, no message broker, no shared DB. Just an API call."),
    (ACCENT5, "JWT Auth Everywhere",    "Every tower includes its service JWT. Control Plane validates + enforces tenant isolation."),
]

for i, (color, title, desc) in enumerate(principles):
    r = 38 + i * 3
    row_h(ws, r, 22)
    row_h(ws, r+1, 22)
    row_h(ws, r+2, 6)

    ws.merge_cells(f"B{r}:J{r}")
    c = ws.cell(row=r, column=2, value=f"  ◆  {title}")
    c.fill = fill(color + "22"); c.font = fnt(bold=True, color=color, size=11); c.alignment = lft()
    c.border = Border(left=Side(style="thick", color=color), bottom=Side(style="thin", color=LGREY))

    ws.merge_cells(f"B{r+1}:J{r+1}")
    d = ws.cell(row=r+1, column=2, value=f"     {desc}")
    d.fill = fill(BG_PANEL); d.font = fnt(color=OFF_WHITE, size=10); d.alignment = lft()
    d.border = Border(left=Side(style="thick", color=color))

    ws.merge_cells(f"B{r+2}:J{r+2}")
    ws.cell(row=r+2, column=2).fill = fill(BG_DARK)


# ═════════════════════════════════════════════════════════════════════════════
# SHEET 2 — TOWER API MAP
# ═════════════════════════════════════════════════════════════════════════════
ws2 = wb.create_sheet("Tower API Map")
ws2.sheet_view.showGridLines = False
ws2.sheet_properties.tabColor = ACCENT2

set_col_widths(ws2, [3, 20, 32, 28, 36, 36, 3])

# Background
for row in range(1, 100):
    row_h(ws2, row, 18)
    for col in range(1, 8):
        ws2.cell(row=row, column=col).fill = fill(BG_DARK)

# Header
row_h(ws2, 1, 8)
row_h(ws2, 2, 46)
merge_fill(ws2, 2, 1, 7,
    "  ◈  CONTROL PLANE  ·  What Each Tower Calls",
    BG_DARK, fnt(bold=True, color=WHITE, size=20), lft())

row_h(ws2, 3, 24)
merge_fill(ws2, 3, 1, 7,
    "  Phase 1  ·  2 APIs only  ·  GET /v1/cp/projects  &  GET /v1/cp/projects/{id}",
    BG_PANEL, fnt(italic=True, color=ACCENT2, size=11), lft())

row_h(ws2, 4, 10)

# Column headers
row_h(ws2, 5, 28)
headers = ["", "Tower", "When It Calls CP", "API Called", "Fields It Uses From Response", "Why / Business Context", ""]
hdr_colors = [BG_DARK, ACCENT1, ACCENT1, ACCENT1, ACCENT1, ACCENT1, BG_DARK]
for col, (h, hc) in enumerate(zip(headers, hdr_colors), 1):
    c = ws2.cell(row=5, column=col, value=h)
    c.fill = fill(hc); c.font = fnt(bold=True, color=WHITE, size=10)
    c.alignment = ctr(); c.border = bdr(LGREY)

tower_rows = [
    # (tower, color, when, api, fields, why)
    (
        "Construct",
        T_CONSTRUCT,
        "• User links a Journey to a project\n• User opens an existing Journey\n• Step assignment needs team member list\n• HITL task needs project context",
        "GET /v1/cp/projects\n(to pick a project)\n\nGET /v1/cp/projects/{id}\n(to load detail)",
        "project_id\nproject_name\nstatus\nclient\nteam_members\nmodels\nagent_selection_policy\ncontext\nattachments",
        "Journey always belongs to a project.\nSteps inherit project team for access control.\nContext + attachments feed the AI session.\nModels list controls which LLMs are allowed.",
    ),
    (
        "Enterprise\nMemory  (EM)",
        T_EM,
        "• AI session starts for a project\n• Document search scoped to project\n• Ingestion triggered for a project",
        "GET /v1/cp/projects/{id}\n(project_id known from session)",
        "project_id\nem_project_id\nindustry\nclassification",
        "em_project_id scopes EM document\nretrieval to only this project's docs.\nIndustry + classification drive\nwhich knowledge base to query.",
    ),
    (
        "Intelligent\nHub  (IH)",
        T_IH,
        "• Agent routing request arrives\n  with a project_id\n• Step needs an agent assigned\n• Model selection for a session",
        "GET /v1/cp/projects/{id}\n(project_id from routing payload)",
        "project_id\nmodels\nagent_selection_policy\nteam_members",
        "IH uses models[] to constrain\nwhich LLMs can be used in this project.\nagent_selection_policy tells IH whether\nto auto-pick or use manual assignment.",
    ),
    (
        "Marketplace\n(MP)",
        T_MP,
        "• User browses Marketplace\n  inside a project context\n• Agent published to a project\n• Template scoped to client/industry",
        "GET /v1/cp/projects\n(show project picker)\n\nGET /v1/cp/projects/{id}\n(scoped browse view)",
        "project_id\nproject_name\nclient\nindustry\nstatus",
        "Marketplace filters agents and\ntemplates by client + industry tags\nmatching the selected project.\nOnly Active projects appear in picker.",
    ),
]

row = 6
for tower, color, when, api, fields, why in tower_rows:
    row_h(ws2, row, 6)
    row += 1

    # Calculate row height based on content
    lines = max(when.count("\n"), api.count("\n"), fields.count("\n"), why.count("\n")) + 1
    rh = max(lines * 16 + 20, 100)

    row_h(ws2, row, rh)
    vals = ["", tower, when, api, fields, why, ""]
    for col, val in enumerate(vals, 1):
        c = ws2.cell(row=row, column=col, value=val)
        c.alignment = vtop(); c.border = bdr(LGREY)

        if col == 1 or col == 7:
            c.fill = fill(BG_DARK)
        elif col == 2:
            c.fill = fill(color + "22")
            c.font = fnt(bold=True, color=color, size=12)
            c.alignment = ctr()
            c.border = Border(left=Side(style="thick", color=color), right=Side(style="thin", color=LGREY),
                              top=Side(style="thin", color=LGREY), bottom=Side(style="thin", color=LGREY))
        elif col == 3:
            c.fill = fill(BG_PANEL)
            c.font = fnt(color=OFF_WHITE, size=9)
        elif col == 4:
            c.fill = fill(BG_CARD)
            c.font = Font(name="Courier New", size=9, color=ACCENT2, bold=False)
        elif col == 5:
            c.fill = fill(BG_PANEL)
            c.font = Font(name="Courier New", size=9, color=ACCENT5)
        elif col == 6:
            c.fill = fill(BG_PANEL)
            c.font = fnt(color=MUTED if "." in val else OFF_WHITE, size=9, italic=True)

    row += 1

row_h(ws2, row, 6); row += 1

# ── Note box ──────────────────────────────────────────────────────────────────
row_h(ws2, row, 10); row += 1
row_h(ws2, row, 26)
merge_fill(ws2, row, 2, 6,
    "  ◆  RULE:  Towers NEVER write to the project.  All CREATE / UPDATE / ARCHIVE operations go through Control Plane Admin UI only.",
    ACCENT4+"22", fnt(bold=True, color=ACCENT4, size=10), lft())
ws2.cell(row=row, column=2).border = Border(left=Side(style="thick", color=ACCENT4))
row += 1

row_h(ws2, row, 26)
merge_fill(ws2, row, 2, 6,
    "  ◆  RULE:  Both APIs require a valid Bearer JWT.  Control Plane validates tenant_id from the token — no cross-tenant data leaks.",
    ACCENT3+"22", fnt(bold=True, color=ACCENT3, size=10), lft())
ws2.cell(row=row, column=2).border = Border(left=Side(style="thick", color=ACCENT3))


# ═════════════════════════════════════════════════════════════════════════════
# SHEET 3 — API RESPONSE FIELDS
# ═════════════════════════════════════════════════════════════════════════════
ws3 = wb.create_sheet("API Response Fields")
ws3.sheet_view.showGridLines = False
ws3.sheet_properties.tabColor = ACCENT3

set_col_widths(ws3, [3, 26, 16, 46, 14, 14, 14, 14, 3])

for row in range(1, 80):
    row_h(ws3, row, 18)
    for col in range(1, 10):
        ws3.cell(row=row, column=col).fill = fill(BG_DARK)

# Header
row_h(ws3, 2, 46)
merge_fill(ws3, 2, 1, 9,
    "  ◈  CONTROL PLANE  ·  GET /v1/cp/projects/{id}  — Response Fields",
    BG_DARK, fnt(bold=True, color=WHITE, size=20), lft())
row_h(ws3, 3, 22)
merge_fill(ws3, 3, 1, 9,
    "  Which tower uses which field  ·  Construct  ·  EM  ·  IH  ·  Marketplace",
    BG_PANEL, fnt(italic=True, color=ACCENT2, size=11), lft())
row_h(ws3, 4, 10)

# Column headers
row_h(ws3, 5, 30)
hcols = ["", "Field", "Type", "Description", "Construct", "EM", "IH", "Marketplace", ""]
for col, h in enumerate(hcols, 1):
    c = ws3.cell(row=5, column=col, value=h)
    c.fill = fill(ACCENT1 if 1 < col < 9 else BG_DARK)
    c.font = fnt(bold=True, color=WHITE, size=10)
    c.alignment = ctr(); c.border = bdr(LGREY)

fields = [
    # (field, type, desc, construct, em, ih, mp)
    ("project_id",             "UUID",     "Unique project identifier",                                             "✓","✓","✓","✓"),
    ("project_name",           "string",   "Display name — unique per tenant",                                      "✓","·","·","✓"),
    ("status",                 "string",   "Draft | Active | Archived",                                             "✓","·","·","✓"),
    ("client",                 "string",   "Client / account name",                                                 "✓","·","·","✓"),
    ("industry",               "string[]", "Industry tags e.g. ['Pharma', 'Finance']",                              "✓","✓","·","✓"),
    ("description",            "string",   "Free-text project description",                                         "✓","·","·","·"),
    ("project_type",           "string",   "Opportunity | Pre-Opportunity | ITSM",                                  "✓","·","·","·"),
    ("project_start_date",     "datetime", "Project start date",                                                    "✓","·","·","·"),
    ("project_end_date",       "datetime", "Project end date",                                                      "✓","·","·","·"),
    ("team_members",           "object[]", "[{id, first_name, last_name, role}] — controls who can access project", "✓","·","✓","·"),
    ("models",                 "string[]", "Approved LLM identifiers for this project",                             "✓","·","✓","·"),
    ("agent_selection_policy", "string",   "How agents are selected: auto | manual | policy-name",                  "✓","·","✓","·"),
    ("context",                "object",   "Project context blob — primes AI sessions",                             "✓","·","·","·"),
    ("attachments",            "object[]", "Attached file metadata",                                                "✓","·","·","·"),
    ("em_project_id",          "string",   "External EM reference — scopes document retrieval",                     "·","✓","·","·"),
    ("ingestion_id",           "string",   "EM ingestion tracking ID",                                              "·","✓","·","·"),
    ("classification",         "string",   "Data classification level",                                             "·","✓","·","·"),
    ("external_config",        "object",   "{itsm: {github_url, github_branch}} — ITSM integration config",         "✓","·","·","·"),
    ("created_at",             "datetime", "Record creation timestamp",                                             "✓","·","·","·"),
    ("updated_at",             "datetime", "Last update timestamp",                                                  "·","·","·","·"),
]

tick_colors = {
    "Construct": T_CONSTRUCT,
    "EM":        T_EM,
    "IH":        T_IH,
    "Marketplace": T_MP,
}
tower_order = ["Construct", "EM", "IH", "Marketplace"]

for r, (field, ftype, desc, con, em, ih, mp) in enumerate(fields, 6):
    row_bg = BG_PANEL if r % 2 == 0 else BG_CARD
    row_h(ws3, r, 22)
    checks = [con, em, ih, mp]
    vals = ["", field, ftype, desc, con, em, ih, mp, ""]

    for col, val in enumerate(vals, 1):
        c = ws3.cell(row=r, column=col, value=val)
        c.border = bdr(LGREY)
        if col == 1 or col == 9:
            c.fill = fill(BG_DARK)
        elif col == 2:
            c.fill = fill(row_bg)
            c.font = Font(name="Courier New", size=10, color=ACCENT2, bold=True)
            c.alignment = lft()
        elif col == 3:
            c.fill = fill(row_bg)
            c.font = fnt(color=ACCENT5, size=9, italic=True)
            c.alignment = ctr()
        elif col == 4:
            c.fill = fill(row_bg)
            c.font = fnt(color=OFF_WHITE, size=9)
            c.alignment = lft()
        else:
            ti = col - 5
            tower = tower_order[ti]
            tc = tick_colors[tower]
            is_tick = (val == "✓")
            c.fill = fill(tc + "33") if is_tick else fill(row_bg)
            c.font = fnt(bold=is_tick, color=tc if is_tick else LGREY, size=12)
            c.alignment = ctr()

# Footer legend
rleg = len(fields) + 8
row_h(ws3, rleg, 10)
row_h(ws3, rleg+1, 22)
merge_fill(ws3, rleg+1, 2, 8,
    f"  ✓ = Tower uses this field    ·  = Tower ignores this field    All fields returned in every response — towers just use what they need",
    BG_PANEL, fnt(italic=True, color=MUTED, size=9), lft())


# ═════════════════════════════════════════════════════════════════════════════
# Save
# ═════════════════════════════════════════════════════════════════════════════
OUT = "/Users/c.sinha/Documents/RAI/UI/docs/specs/CP-CrossTower-API.xlsx"
wb.save(OUT)
print(f"Saved: {OUT}")
