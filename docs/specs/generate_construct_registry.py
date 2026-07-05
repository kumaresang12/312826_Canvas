"""
Generate Construct Tower — Feature Registry Excel
Includes: Module / Feature / Action catalogue + Bulk Upload template
"""
import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
from openpyxl.utils import get_column_letter

# ── Palette ──────────────────────────────────────────────────────────────────
NAVY   = "0F234E"
BLUE   = "1A56DB"
CYAN   = "06B6D4"
GREEN  = "10B981"
AMBER  = "F59E0B"
RED    = "EF4444"
PURPLE = "7C3AED"
WHITE  = "FFFFFF"
LIGHT  = "F1F5F9"
GREY   = "64748B"
DARK   = "1E293B"
LGREY  = "E2E8F0"

MODULE_COLORS = {
    "Projects":      BLUE,
    "Journey":       CYAN,
    "Agent":         GREEN,
    "Template":      AMBER,
    "HITL":          PURPLE,
    "Collaboration": GREY,
}

def fill(c):   return PatternFill("solid", fgColor=c)
def fnt(bold=False, color=DARK, size=11, italic=False):
    return Font(bold=bold, color=color, size=size, italic=italic, name="Segoe UI")
def ctr():     return Alignment(horizontal="center", vertical="center", wrap_text=True)
def lft():     return Alignment(horizontal="left",   vertical="center", wrap_text=True)
def bdr(color=LGREY, thick_left=None):
    s = Side(style="thin", color=color)
    l = Side(style="medium", color=thick_left) if thick_left else s
    return Border(left=l, right=s, top=s, bottom=s)

def hdr(ws, row, headers, widths, bg=NAVY):
    for col, (h, w) in enumerate(zip(headers, widths), 1):
        c = ws.cell(row=row, column=col, value=h)
        c.fill = fill(bg); c.font = fnt(bold=True, color=WHITE, size=10)
        c.alignment = ctr(); c.border = bdr()
        ws.column_dimensions[get_column_letter(col)].width = w
    ws.row_dimensions[row].height = 22

# ── Data ─────────────────────────────────────────────────────────────────────
registry = [
    # (module, module_code, feature, action_name, description, api_endpoint)
    # ── PROJECTS ──────────────────────────────────────────────────────────────
    ("Projects", "PROJ", "Project List",    "View Projects",          "Browse all projects in card grid (all / created-by-me / assigned-to-me tabs)", "GET /v1/projects"),
    ("Projects", "PROJ", "Project List",    "Create Project",         "Launch create project flow with new chat session",                              "POST /v1/projects"),
    ("Projects", "PROJ", "Project List",    "Search Projects",        "Full-text search across project name, description, client",                     "GET /v1/projects?search="),
    ("Projects", "PROJ", "Project List",    "Filter Projects",        "Filter by All / Created by Me / Assigned to Me tabs",                          "GET /v1/projects?filter="),
    ("Projects", "PROJ", "Project Detail",  "View Project Detail",    "Read all project fields — name, type, industry, description, dates, client",    "GET /v1/projects/{id}"),
    ("Projects", "PROJ", "Project Detail",  "Edit Project",           "Enter edit mode and save changes to general info fields",                       "PATCH /v1/projects/{id}"),
    ("Projects", "PROJ", "Project Detail",  "Archive Project",        "Archive project with confirmation dialog (owner or creator)",                   "DELETE /v1/projects/{id}"),
    ("Projects", "PROJ", "Project Detail",  "Restore Project",        "Restore archived project (Sub Journey Owner only)",                             "POST /v1/projects/{id}/restore"),
    ("Projects", "PROJ", "Project Detail",  "Favourite Project",      "Bookmark/un-bookmark a project from list or detail header",                     "POST/DELETE /v1/favorites"),
    ("Projects", "PROJ", "Project Context", "View Context",           "Read all context tiles (title, date, description, attachments)",                "GET /v1/projects/{id}/context"),
    ("Projects", "PROJ", "Project Context", "Add Context",            "Open Add Context modal; fill name/description/files (PDF, PPT, XLS)",           "POST /v1/projects/context"),
    ("Projects", "PROJ", "Project Context", "Edit Context",           "Update title, description, or replace attachments on existing context item",     "PATCH /v1/projects/context/{id}"),
    ("Projects", "PROJ", "Project Context", "Upload Context File",    "Drag-and-drop or browse to attach files to a context item",                     "POST /v1/projects/context (multipart)"),
    ("Projects", "PROJ", "Project Context", "Delete Context",         "Remove a context item and its attachments",                                     "DELETE /v1/projects/context/{id}"),
    ("Projects", "PROJ", "Team Members",    "View Team Members",      "See all team members with assigned roles",                                       "GET /v1/projects/{id}/members"),
    ("Projects", "PROJ", "Team Members",    "Add Team Member",        "Search users and assign a project role to them",                                "PATCH /v1/projects/{id} (members)"),
    ("Projects", "PROJ", "Team Members",    "Remove Team Member",     "Remove a user from the project team",                                           "PATCH /v1/projects/{id} (members)"),
    ("Projects", "PROJ", "Team Members",    "Change Member Role",     "Assign role: Sub Journey Owner / Orchestrator / Step Owner / Executor / Reviewer","PATCH /v1/projects/{id} (members)"),
    ("Projects", "PROJ", "Activity Log",    "View Activity Log",      "View time-series log of all project events",                                    "GET /v1/projects/{id}/activity"),
    ("Projects", "PROJ", "Activity Log",    "Filter Activity Log",    "Filter log by date range via date-range dialog",                                 "GET /v1/projects/{id}/activity?from=&to="),

    # ── JOURNEY ───────────────────────────────────────────────────────────────
    ("Journey", "JRNY", "Journey Canvas",   "View Journey",           "Open existing journey session in canvas workspace",                             "GET /v1/sessions/{id}/history"),
    ("Journey", "JRNY", "Journey Canvas",   "Create Journey Session", "Create a new chat session (standalone or project-linked)",                      "POST /v1/sessions"),
    ("Journey", "JRNY", "Journey Canvas",   "Rename Journey Session", "Rename a chat session from the session list",                                   "PATCH /v1/sessions/{id}"),
    ("Journey", "JRNY", "Journey Canvas",   "Delete Journey Session", "Permanently delete a chat session",                                             "DELETE /v1/sessions/{id}"),
    ("Journey", "JRNY", "Journey Canvas",   "Save Journey",           "Save current journey state to server",                                          "PATCH /v1/sessions/{id}"),
    ("Journey", "JRNY", "Phase Management", "Add Phase",              "Open Add Phase popover; name and create a new phase in the journey",            "POST /v1/journey/phases"),
    ("Journey", "JRNY", "Phase Management", "Rename Phase",           "Edit phase title inline on the canvas",                                         "PATCH /v1/journey/phases/{id}"),
    ("Journey", "JRNY", "Phase Management", "Delete Phase",           "Remove a phase and its steps from the journey",                                 "DELETE /v1/journey/phases/{id}"),
    ("Journey", "JRNY", "Phase Management", "Reorder Phase",          "Drag phase to reorder within the journey canvas",                               "PATCH /v1/journey/phases/{id} (order)"),
    ("Journey", "JRNY", "Step Management",  "Add Step",               "Add a new step/activity or sub-step to a phase",                                "POST /v1/journey/steps"),
    ("Journey", "JRNY", "Step Management",  "Configure Step",         "Open step configuration panel (agent, instructions, inputs/outputs)",           "PATCH /v1/journey/steps/{id}"),
    ("Journey", "JRNY", "Step Management",  "Assign Members to Step", "Assign Executor or Reviewer to a specific step",                                "PATCH /v1/journey/steps/{id} (members)"),
    ("Journey", "JRNY", "Step Management",  "Delete Step",            "Remove a step from the journey",                                                "DELETE /v1/journey/steps/{id}"),
    ("Journey", "JRNY", "Step Management",  "Move Step",              "Move step between phases via drag or move menu action",                         "PATCH /v1/journey/steps/{id} (phase)"),
    ("Journey", "JRNY", "Journey Execution","Run Journey",            "Execute all or selected steps (requires Approved journey plan)",                 "POST /v1/journey/execute"),
    ("Journey", "JRNY", "Journey Execution","Approve Journey Plan",   "Approve the AI-generated journey plan to unlock execution",                     "POST /v1/journey/approve"),
    ("Journey", "JRNY", "Journey Execution","View Deliverables",      "Switch to Deliverables tab to view outputs and generated artifacts",             "GET /v1/journey/{id}/deliverables"),
    ("Journey", "JRNY", "Journey Execution","Re-run Journey",         "Re-run journey after all steps reach terminal state",                           "POST /v1/journey/execute (rerun)"),

    # ── AGENT ─────────────────────────────────────────────────────────────────
    ("Agent", "AGNT", "Agent List",       "View Agents",             "Browse all agents in card grid (All / Ready / Published / Failed tabs)",         "GET /v1/agents"),
    ("Agent", "AGNT", "Agent List",       "Search Agents",           "Search agents by name, description, or model",                                   "GET /v1/agents?search="),
    ("Agent", "AGNT", "Agent List",       "Delete Agent",            "Delete an agent via per-card dropdown with confirmation",                        "DELETE /v1/agents/{id}"),
    ("Agent", "AGNT", "Agent Builder",    "Create Agent",            "Launch multi-step wizard: identity, instructions, intelligence, knowledge, catalog, ROI, preview, publish", "POST /v1/agents"),
    ("Agent", "AGNT", "Agent Builder",    "Publish Agent",           "Finalize and publish agent after review step in wizard",                         "POST /v1/agents/{id}/publish"),
    ("Agent", "AGNT", "Agent Builder",    "Rebuild Agent",           "Trigger rebuild of an existing agent (streams build status)",                    "POST /v1/agents/{id}/rebuild"),
    ("Agent", "AGNT", "Agent Builder",    "Update Agent",            "Edit and save changes to an existing agent configuration",                       "PUT /v1/agents/{id}"),
    ("Agent", "AGNT", "Agent Assignment", "Assign Agent to Step",    "Select and assign an agent from the matched list to a journey step",             "PATCH /v1/journey/steps/{id} (agent)"),
    ("Agent", "AGNT", "Agent Assignment", "View Agent Configuration","View assigned agent, model, input/output config for a step",                     "GET /v1/journey/steps/{id}"),

    # ── TEMPLATE ──────────────────────────────────────────────────────────────
    ("Template", "TMPL", "Prompt Library", "View Prompt Library",    "Browse all prompt templates in the library",                                     "GET /v1/prompt-library"),
    ("Template", "TMPL", "Prompt Library", "Use Prompt Template",    "Launch a journey session from a selected prompt template",                       "POST /v1/sessions (from template)"),
    ("Template", "TMPL", "Prompt Library", "Filter Prompt Library",  "Multi-select filter by industry, seller role, partner persona",                  "GET /v1/prompt-library?filter="),

    # ── HITL ──────────────────────────────────────────────────────────────────
    ("HITL", "HITL", "Worklist",         "View Worklist",           "View all HITL tasks assigned to current user across projects",                   "GET /v1/worklist/tasks"),
    ("HITL", "HITL", "Worklist",         "Search Worklist",         "Full-text search across task items",                                             "GET /v1/worklist/tasks?search="),
    ("HITL", "HITL", "Worklist",         "Filter Worklist",         "Filter by client, project, task type",                                           "GET /v1/worklist/tasks?filter="),
    ("HITL", "HITL", "Worklist",         "Complete Task",           "Mark a worklist task as Completed",                                              "PATCH /v1/worklist/tasks/{id}"),
    ("HITL", "HITL", "Worklist",         "Open Task in Journey",    "Navigate to the step in Journey canvas from task row",                           "POST /v1/sessions (journey-linked)"),
    ("HITL", "HITL", "HITL Decision",    "View HITL Request",       "See pending HITL modal when an agent step pauses for human decision",            "GET /v1/hitl/requests (via WS)"),
    ("HITL", "HITL", "HITL Decision",    "Make HITL Decision",      "Choose Retry / Skip / Abort / Custom option in the HITL decision modal",         "POST /v1/hitl/decisions"),

    # ── COLLABORATION ─────────────────────────────────────────────────────────
    ("Collaboration", "COLLAB", "Collaborative View", "View Collaborative Mode", "Enter read-only collab-chat mode (shared view, editing disabled)",  "GET /v1/sessions/{id}/collab"),
    ("Collaboration", "COLLAB", "Collaborative View", "Share Journey",           "Share journey with team members via share action in toolbar",        "POST /v1/sessions/{id}/share"),
]

wb = openpyxl.Workbook()

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 1 — FEATURE REGISTRY (full catalogue)
# ══════════════════════════════════════════════════════════════════════════════
ws = wb.active
ws.title = "Feature Registry"
ws.sheet_view.showGridLines = False

# Title
ws.merge_cells("A1:I1")
ws["A1"].value = "Construct Tower — Feature Registry"
ws["A1"].fill = fill(NAVY)
ws["A1"].font = fnt(bold=True, color=WHITE, size=15)
ws["A1"].alignment = ctr()
ws.row_dimensions[1].height = 38

ws.merge_cells("A2:I2")
ws["A2"].value = "Module  ·  Feature  ·  Action  catalogue extracted from Construct codebase  |  July 2026"
ws["A2"].fill = fill(BLUE)
ws["A2"].font = fnt(color=WHITE, size=10, italic=True)
ws["A2"].alignment = ctr()
ws.row_dimensions[2].height = 20

ws.row_dimensions[3].height = 6  # spacer

cols = ["Module", "Module Code", "Feature", "Action Name", "Description", "API Endpoint"]
widths = [16, 14, 24, 30, 54, 42]
hdr(ws, 4, cols, widths)

prev_module = None
prev_feature = None
for r, row in enumerate(registry, start=5):
    module, mod_code, feature, action, desc, api = row
    mc = MODULE_COLORS.get(module, GREY)

    # Alternate row background
    row_bg = "F8F9FF" if r % 2 == 0 else WHITE

    # Module cell — bold + colored when it changes
    module_changed  = module  != prev_module
    feature_changed = feature != prev_feature

    vals = [module, mod_code, feature, action, desc, api]
    for col_i, val in enumerate(vals, 1):
        cell = ws.cell(row=r, column=col_i, value=val if (col_i > 2 or module_changed) else "")
        cell.border = bdr(thick_left=mc if col_i == 1 else None)
        cell.alignment = lft()
        ws.row_dimensions[r].height = 20

        if col_i == 1:   # Module
            cell.fill = fill(mc + "22") if not module_changed else fill(mc + "33")
            cell.font = fnt(bold=module_changed, color=mc, size=10)
        elif col_i == 2: # Module code
            cell.fill = fill(mc + "22")
            cell.font = fnt(bold=False, color=mc, size=9)
        elif col_i == 3: # Feature
            cell.fill = fill(row_bg)
            cell.font = fnt(bold=feature_changed, color=DARK, size=10)
        elif col_i == 4: # Action name
            cell.fill = fill(row_bg)
            cell.font = fnt(bold=True, color=DARK, size=10)
        elif col_i == 5: # Description
            cell.fill = fill(row_bg)
            cell.font = fnt(color=GREY, size=9)
            cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        elif col_i == 6: # API
            cell.fill = fill(row_bg)
            cell.font = fnt(color=GREY, size=9)

    prev_module  = module
    prev_feature = feature

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 2 — MODULE SUMMARY
# ══════════════════════════════════════════════════════════════════════════════
ws2 = wb.create_sheet("Module Summary")
ws2.sheet_view.showGridLines = False

ws2.merge_cells("A1:F1")
ws2["A1"].value = "Construct Tower — Module Summary"
ws2["A1"].fill = fill(NAVY)
ws2["A1"].font = fnt(bold=True, color=WHITE, size=14)
ws2["A1"].alignment = ctr()
ws2.row_dimensions[1].height = 35

hdr(ws2, 2, ["Module", "Code", "Features", "Total Actions", "Description"], [18, 10, 30, 14, 60])

from collections import defaultdict
module_data = defaultdict(lambda: {"features": set(), "actions": 0, "desc": ""})
for row in registry:
    module, mod_code, feature, action, desc, api = row
    module_data[module]["features"].add(feature)
    module_data[module]["actions"] += 1
    module_data[module]["code"] = mod_code

module_descs = {
    "Projects":      "Full project lifecycle — create, configure team, manage context, activity log, archive/restore",
    "Journey":       "Journey canvas with phases, steps, execution engine, and deliverables",
    "Agent":         "Agent creation wizard, publishing pipeline, and step-level agent assignment",
    "Template":      "Prompt library browser with industry / role filters and one-click journey launch",
    "HITL":          "Worklist task queue and Human-in-the-Loop decision modal for paused agent steps",
    "Collaboration": "Real-time collaborative view and journey sharing",
}

for r, (module, data) in enumerate(module_data.items(), start=3):
    mc = MODULE_COLORS.get(module, GREY)
    row_bg = "F8F9FF" if r % 2 == 0 else WHITE
    ws2.row_dimensions[r].height = 28
    vals = [
        module,
        data["code"],
        "\n".join(sorted(data["features"])),
        data["actions"],
        module_descs.get(module, ""),
    ]
    for col_i, val in enumerate(vals, 1):
        cell = ws2.cell(row=r, column=col_i, value=val)
        cell.fill = fill(mc + "22") if col_i <= 2 else fill(row_bg)
        cell.font = fnt(bold=(col_i == 1), color=mc if col_i <= 2 else DARK, size=10)
        cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        cell.border = bdr(thick_left=mc if col_i == 1 else None)
        if col_i == 4:
            cell.font = fnt(bold=True, color=GREEN, size=12)
            cell.alignment = ctr()

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 3 — BULK UPLOAD TEMPLATE
# ══════════════════════════════════════════════════════════════════════════════
ws3 = wb.create_sheet("Bulk Upload Template")
ws3.sheet_view.showGridLines = False

ws3.merge_cells("A1:G1")
ws3["A1"].value = "Construct Tower — Feature Registry Bulk Upload Template"
ws3["A1"].fill = fill(NAVY)
ws3["A1"].font = fnt(bold=True, color=WHITE, size=14)
ws3["A1"].alignment = ctr()
ws3.row_dimensions[1].height = 35

# Instructions
ws3.merge_cells("A2:G2")
ws3["A2"].value = "Instructions: Fill in one row per Action. Required fields are marked *. Do not edit column headers. Submit this file to the Platform Admin team for bulk import."
ws3["A2"].fill = fill("FFF3CD")
ws3["A2"].font = fnt(color=AMBER, size=10, italic=True)
ws3["A2"].alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
ws3.row_dimensions[2].height = 24

ws3.row_dimensions[3].height = 6  # spacer

# Column definitions with validation hints (no Feature Code or Action Code)
template_headers = [
    ("Tower Code *",      "e.g. Construct",                        12),
    ("Module Name *",     "e.g. Projects",                         18),
    ("Module Code *",     "e.g. PROJ",                             12),
    ("Feature Name *",    "e.g. Project List",                     24),
    ("Action Name *",     "e.g. Create Project",                   28),
    ("Description",       "Plain English description of action",   46),
    ("API Endpoint",      "e.g. POST /v1/projects",                34),
]

for col, (header, hint, width) in enumerate(template_headers, 1):
    # Header row
    hc = ws3.cell(row=4, column=col, value=header)
    hc.fill = fill(NAVY)
    hc.font = fnt(bold=True, color=WHITE, size=10)
    hc.alignment = ctr()
    hc.border = bdr()
    ws3.column_dimensions[get_column_letter(col)].width = width

    # Hint row
    hint_c = ws3.cell(row=5, column=col, value=hint)
    hint_c.fill = fill(LIGHT)
    hint_c.font = fnt(color=GREY, size=9, italic=True)
    hint_c.alignment = lft()
    hint_c.border = bdr()
    ws3.row_dimensions[5].height = 18

ws3.row_dimensions[4].height = 22

# 15 blank data rows with alternating fill and borders
for data_row in range(6, 21):
    ws3.row_dimensions[data_row].height = 20
    for col in range(1, 8):
        cell = ws3.cell(row=data_row, column=col, value="")
        cell.fill = fill("F8F9FF" if data_row % 2 == 0 else WHITE)
        cell.border = bdr()
        cell.alignment = lft()
        if col <= 4:  # required fields — subtle yellow tint
            cell.fill = fill("FFFEF0" if data_row % 2 == 0 else "FFFFF8")

# Pre-fill Tower Code for all rows
for data_row in range(6, 21):
    ws3.cell(row=data_row, column=1).value = "Construct"
    ws3.cell(row=data_row, column=1).font = fnt(color=BLUE, size=10)

# ── Lookup sheet (reference for valid values) ─────────────────────────────────
ws3.merge_cells("A22:G22")
ws3["A22"].value = "Valid Module Names and Codes (for reference)"
ws3["A22"].fill = fill(DARK)
ws3["A22"].font = fnt(bold=True, color=WHITE, size=11)
ws3["A22"].alignment = ctr()
ws3.row_dimensions[22].height = 22

ref_hdr = ["Module Name", "Module Code", "Existing Features"]
ref_widths = [18, 14, 60]
for col, (h, w) in enumerate(zip(ref_hdr, ref_widths), 1):
    c = ws3.cell(row=23, column=col, value=h)
    c.fill = fill(GREY); c.font = fnt(bold=True, color=WHITE, size=10)
    c.alignment = ctr(); c.border = bdr()

ref_modules = [
    ("Projects",      "PROJ",   "Project List, Project Detail, Project Context, Team Members, Activity Log"),
    ("Journey",       "JRNY",   "Journey Canvas, Phase Management, Step Management, Journey Execution"),
    ("Agent",         "AGNT",   "Agent List, Agent Builder, Agent Assignment"),
    ("Template",      "TMPL",   "Prompt Library"),
    ("HITL",          "HITL",   "Worklist, HITL Decision"),
    ("Collaboration", "COLLAB", "Collaborative View"),
]
for r2, (mn, mc2, feats) in enumerate(ref_modules, start=24):
    color = MODULE_COLORS.get(mn, GREY)
    ws3.row_dimensions[r2].height = 20
    for col, val in enumerate([mn, mc2, feats], 1):
        c = ws3.cell(row=r2, column=col, value=val)
        c.fill = fill(color + "22")
        c.font = fnt(bold=(col==1), color=color if col<=2 else DARK, size=10)
        c.alignment = lft()
        c.border = bdr(thick_left=color if col==1 else None)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 4 — ROLES × FEATURES MATRIX
# ══════════════════════════════════════════════════════════════════════════════
ws4 = wb.create_sheet("Feature Summary")
ws4.sheet_view.showGridLines = False

ws4.merge_cells("A1:C1")
ws4["A1"].value = "Construct Tower — Feature Summary"
ws4["A1"].fill = fill(NAVY)
ws4["A1"].font = fnt(bold=True, color=WHITE, size=14)
ws4["A1"].alignment = ctr()
ws4.row_dimensions[1].height = 35

all_features = list(dict.fromkeys(f"{row[0]} / {row[2]}" for row in registry))

hdr(ws4, 2,
    ["Module / Feature", "Actions Count", "Description"],
    [36, 16, 60])

from collections import Counter
feat_action_count = Counter(f"{row[0]} / {row[2]}" for row in registry)
feat_desc = {}
for row in registry:
    key = f"{row[0]} / {row[2]}"
    if key not in feat_desc:
        feat_desc[key] = row[4]  # first action's description as feature summary

for r, feat in enumerate(all_features, start=3):
    ws4.row_dimensions[r].height = 20
    row_bg = "F8F9FF" if r % 2 == 0 else WHITE
    module = feat.split(" / ")[0]
    mc = MODULE_COLORS.get(module, GREY)

    c = ws4.cell(row=r, column=1, value=feat)
    c.fill = fill(row_bg); c.font = fnt(bold=True, color=DARK, size=10)
    c.alignment = lft(); c.border = bdr(thick_left=mc)

    cnt = ws4.cell(row=r, column=2, value=feat_action_count[feat])
    cnt.fill = fill(row_bg); cnt.font = fnt(bold=True, color=mc, size=11)
    cnt.alignment = ctr(); cnt.border = bdr()

    d = ws4.cell(row=r, column=3, value=feat_desc.get(feat, ""))
    d.fill = fill(row_bg); d.font = fnt(color=GREY, size=9)
    d.alignment = lft(); d.border = bdr()


# ── Save ──────────────────────────────────────────────────────────────────────
OUT = "/Users/c.sinha/Documents/RAI/UI/docs/specs/Construct-Feature-Registry.xlsx"
wb.save(OUT)
print(f"Saved: {OUT}")
