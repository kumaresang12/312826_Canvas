"""Generate Control Plane RBAC Excel workbook."""
import openpyxl
from openpyxl.styles import (
    PatternFill, Font, Alignment, Border, Side, GradientFill
)
from openpyxl.utils import get_column_letter
from openpyxl.styles.numbers import FORMAT_TEXT

# ── Colour palette ─────────────────────────────────────────────────────────
NAVY   = "0F234E"
BLUE   = "1A56DB"
CYAN   = "06B6D4"
GREEN  = "10B981"
AMBER  = "F59E0B"
RED    = "EF4444"
WHITE  = "FFFFFF"
LIGHT  = "F1F5F9"
GREY   = "64748B"
DARK   = "1E293B"
LGREY  = "E2E8F0"

def fill(hex_color):
    return PatternFill("solid", fgColor=hex_color)

def font(bold=False, color=DARK, size=11, italic=False):
    return Font(bold=bold, color=color, size=size, italic=italic,
                name="Segoe UI")

def center():
    return Alignment(horizontal="center", vertical="center", wrap_text=True)

def left():
    return Alignment(horizontal="left", vertical="center", wrap_text=True)

def thin_border():
    s = Side(style="thin", color=LGREY)
    return Border(left=s, right=s, top=s, bottom=s)

def write_header_row(ws, row, headers, col_widths, bg=NAVY, fg=WHITE):
    for col, (h, w) in enumerate(zip(headers, col_widths), start=1):
        cell = ws.cell(row=row, column=col, value=h)
        cell.fill = fill(bg)
        cell.font = font(bold=True, color=fg, size=11)
        cell.alignment = center()
        cell.border = thin_border()
        ws.column_dimensions[get_column_letter(col)].width = w

def write_data_row(ws, row, values, colors=None, row_fill=None):
    for col, val in enumerate(values, start=1):
        cell = ws.cell(row=row, column=col, value=val)
        rf = row_fill or (LIGHT if row % 2 == 0 else WHITE)
        cell.fill = fill(rf)
        fg_col = colors[col-1] if colors and col-1 < len(colors) else DARK
        cell.font = font(color=fg_col)
        cell.alignment = left()
        cell.border = thin_border()

wb = openpyxl.Workbook()

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 1 — OVERVIEW
# ══════════════════════════════════════════════════════════════════════════════
ws = wb.active
ws.title = "Overview"
ws.sheet_view.showGridLines = False
ws.row_dimensions[1].height = 45
ws.row_dimensions[2].height = 25

ws.merge_cells("A1:F1")
cell = ws["A1"]
cell.value = "Control Plane RBAC — Architecture Overview"
cell.fill = fill(NAVY)
cell.font = font(bold=True, color=WHITE, size=16)
cell.alignment = center()

ws.merge_cells("A2:F2")
sub = ws["A2"]
sub.value = "Role-Based Access Control for AI Operations Control Plane  |  RAI Platform  |  July 2026"
sub.fill = fill(BLUE)
sub.font = font(color=WHITE, size=10, italic=True)
sub.alignment = center()

sections = [
    (4,  "Sheet",               "Contents",                                           BLUE, WHITE),
    (5,  "Towers",              "4 Platform Towers with AD group mapping",            BLUE, WHITE),
    (6,  "Permission Hierarchy","Tower → Module → Feature → Action hierarchy",        BLUE, WHITE),
    (7,  "Roles",               "All roles per tower with workflow status",            BLUE, WHITE),
    (8,  "Role Permissions",    "Full allow/deny matrix: role × action",              BLUE, WHITE),
    (9,  "Access Groups",       "Groups and their assigned roles (multi-role v2)",    BLUE, WHITE),
    (10, "Group Role Map",      "Join table: which roles belong to which group",      BLUE, WHITE),
    (11, "Users",               "Users, AD groups, group assignments",                BLUE, WHITE),
    (12, "Effective Access",    "Computed effective permissions per user per tower",  BLUE, WHITE),
    (13, "Workflow",            "Approval workflow items and status",                  BLUE, WHITE),
    (14, "DB Schema",           "Database table definitions",                         BLUE, WHITE),
    (15, "Change Log",          "v1 → v2 changes",                                   BLUE, WHITE),
]

ws.row_dimensions[3].height = 8
write_header_row(ws, 4, ["Sheet", "Contents"], [22, 60], bg=NAVY)
for r, (row_num, sheet, contents, bg, fg) in enumerate(sections, start=5):
    ws.row_dimensions[r].height = 22
    write_data_row(ws, r, [sheet, contents])

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 2 — TOWERS
# ══════════════════════════════════════════════════════════════════════════════
ws2 = wb.create_sheet("Towers")
ws2.sheet_view.showGridLines = False

ws2.merge_cells("A1:F1")
ws2["A1"].value = "Platform Towers"
ws2["A1"].fill = fill(NAVY)
ws2["A1"].font = font(bold=True, color=WHITE, size=14)
ws2["A1"].alignment = center()
ws2.row_dimensions[1].height = 35

headers = ["Tower Code", "Tower Name", "AD Group (Keycloak)", "Status", "Description", "Modules Count"]
widths  = [14, 20, 28, 14, 48, 16]
write_header_row(ws2, 2, headers, widths)

tower_colors = {"EM": BLUE, "Construct": GREEN, "IH": CYAN, "MP": AMBER}
towers = [
    ("EM",        "Enterprise Memory", "RAI-EM-Users",        "active",
     "Document management, upload, classification, AI-powered retrieval", 3),
    ("Construct", "Construct",         "RAI-Construct-Users", "active",
     "Journey orchestration, templates, projects, model experiments",   4),
    ("IH",        "Intelligent Hub",   "RAI-IH-Users",        "active",
     "Model routing, agent coordination, inference management",          1),
    ("MP",        "Marketplace",       "RAI-MP-Users",        "active",
     "Discover, publish and consume AI assets across the enterprise",   2),
]
for r, row in enumerate(towers, start=3):
    ws2.row_dimensions[r].height = 22
    colors = [tower_colors.get(row[0], DARK), DARK, DARK, GREEN, GREY, DARK]
    write_data_row(ws2, r, row, colors=colors)

ws2.row_dimensions[8].height = 16
ws2["A8"].value = "* Users must have the tower's AD group in their Keycloak JWT to receive any permissions."
ws2["A8"].font = font(color=RED, size=9, italic=True)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 3 — PERMISSION HIERARCHY
# ══════════════════════════════════════════════════════════════════════════════
ws3 = wb.create_sheet("Permission Hierarchy")
ws3.sheet_view.showGridLines = False

ws3.merge_cells("A1:E1")
ws3["A1"].value = "Permission Hierarchy — Tower → Module → Feature → Action"
ws3["A1"].fill = fill(NAVY)
ws3["A1"].font = font(bold=True, color=WHITE, size=14)
ws3["A1"].alignment = center()
ws3.row_dimensions[1].height = 35

headers = ["Tower", "Module", "Feature", "Action Code", "Action Name"]
widths  = [14, 24, 22, 28, 42]
write_header_row(ws3, 2, headers, widths)

hierarchy = [
    ("EM", "Document Management", "Upload",         "upload_document",      "Upload a document"),
    ("EM", "Document Management", "Upload",         "view_upload_status",   "View upload status"),
    ("EM", "Document Management", "Classification", "classify_document",    "Classify a document"),
    ("EM", "Document Management", "Classification", "view_classification",  "View classification"),
    ("EM", "Document Management", "Download",       "download_document",    "Download a document"),
    ("EM", "Document Management", "Download",       "view_document",        "View document"),
    ("EM", "User Administration", "User Mgmt",      "manage_users",         "Manage user accounts"),
    ("EM", "User Administration", "User Mgmt",      "view_users",           "View user list"),
    ("EM", "Analytics",           "Reports",        "view_reports",         "View analytics reports"),
    ("EM", "Analytics",           "Reports",        "export_reports",       "Export reports"),
    ("Construct", "Journey",       "Journey Mgmt",   "view_journey",         "View journey"),
    ("Construct", "Journey",       "Journey Mgmt",   "create_journey",       "Create a journey"),
    ("Construct", "Journey",       "Journey Mgmt",   "edit_journey",         "Edit journey"),
    ("Construct", "Journey",       "Journey Mgmt",   "delete_journey",       "Delete journey"),
    ("Construct", "Template",      "Template Mgmt",  "view_template",        "View template"),
    ("Construct", "Template",      "Template Mgmt",  "create_template",      "Create template"),
    ("Construct", "Template",      "Template Mgmt",  "publish_template",     "Publish template"),
    ("Construct", "Projects",      "Project Mgmt",   "view_project",         "View project"),
    ("Construct", "Projects",      "Project Mgmt",   "create_project",       "Create project"),
    ("Construct", "Design",        "Experiments",    "view_experiment",      "View experiment"),
    ("Construct", "Design",        "Experiments",    "run_experiment",       "Run experiment"),
    ("MP",        "Catalog",       "Asset Catalog",  "browse_catalog",       "Browse catalog"),
    ("MP",        "Catalog",       "Asset Catalog",  "install_asset",        "Install asset"),
    ("MP",        "Publishing",    "Asset Publish",  "publish_asset",        "Publish asset"),
    ("MP",        "Publishing",    "Asset Publish",  "review_asset",         "Review asset submission"),
    ("IH", "Insights",            "Dashboard",      "view_dashboard",       "View dashboard"),
    ("IH", "Insights",            "Dashboard",      "create_dashboard",     "Create dashboard"),
    ("IH", "Insights",            "Export",         "export_data",          "Export data"),
]

for r, row in enumerate(hierarchy, start=3):
    ws3.row_dimensions[r].height = 20
    colors = [tower_colors.get(row[0], DARK), DARK, DARK, CYAN, GREY]
    write_data_row(ws3, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 4 — ROLES
# ══════════════════════════════════════════════════════════════════════════════
ws4 = wb.create_sheet("Roles")
ws4.sheet_view.showGridLines = False

ws4.merge_cells("A1:G1")
ws4["A1"].value = "Roles — Tower-Scoped Role Definitions"
ws4["A1"].fill = fill(NAVY)
ws4["A1"].font = font(bold=True, color=WHITE, size=14)
ws4["A1"].alignment = center()
ws4.row_dimensions[1].height = 35

headers = ["Role ID", "Tower", "Role Name", "Description", "Status", "Version", "Created By"]
widths  = [18, 12, 22, 46, 14, 10, 18]
write_header_row(ws4, 2, headers, widths)

status_col = {"published": GREEN, "approved": BLUE, "review": AMBER, "draft": GREY}
roles = [
    ("role-em-viewer",    "EM",      "EM Viewer",       "Read-only access to EM documents",              "published", 1, "admin"),
    ("role-em-uploader",  "EM",      "EM Uploader",     "Can upload and classify documents",              "published", 1, "admin"),
    ("role-em-manager",   "EM",      "EM Manager",      "Full EM access including user management",       "approved",  2, "admin"),
    ("role-cn-creator",  "Construct","Construct Creator","Create and edit journeys, templates, and projects", "published", 1, "admin"),
    ("role-cn-publisher","Construct","Construct Publisher","Full Construct access including template publishing","draft", 1, "admin"),
    ("role-ih-analyst",   "IH",      "IH Analyst",      "View reports, create dashboards, export data",   "published", 1, "admin"),
    ("role-cst-builder",  "Construct","Construct Builder","Build pipelines and configure agents",         "published", 1, "admin"),
    ("role-cst-runner",   "Construct","Construct Runner", "Execute pipelines only",                       "published", 1, "admin"),
]
for r, row in enumerate(roles, start=3):
    ws4.row_dimensions[r].height = 22
    sc = status_col.get(row[4], GREY)
    colors = [GREY, tower_colors.get(row[1], DARK), DARK, GREY, sc, DARK, GREY]
    write_data_row(ws4, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 5 — ROLE PERMISSIONS MATRIX
# ══════════════════════════════════════════════════════════════════════════════
ws5 = wb.create_sheet("Role Permissions")
ws5.sheet_view.showGridLines = False

ws5.merge_cells("A1:E1")
ws5["A1"].value = "Role Permissions — Allow / Deny Matrix"
ws5["A1"].fill = fill(NAVY)
ws5["A1"].font = font(bold=True, color=WHITE, size=14)
ws5["A1"].alignment = center()
ws5.row_dimensions[1].height = 35

headers = ["Role", "Tower", "Action Code", "Action Name", "Effect"]
widths  = [22, 12, 28, 40, 10]
write_header_row(ws5, 2, headers, widths)

perms = [
    ("EM Viewer",        "EM",       "view_document",      "View document",            "allow"),
    ("EM Viewer",        "EM",       "download_document",  "Download a document",      "allow"),
    ("EM Viewer",        "EM",       "view_reports",       "View analytics reports",   "allow"),
    ("EM Uploader",      "EM",       "view_document",      "View document",            "allow"),
    ("EM Uploader",      "EM",       "upload_document",    "Upload a document",        "allow"),
    ("EM Uploader",      "EM",       "classify_document",  "Classify a document",      "allow"),
    ("EM Uploader",      "EM",       "delete_document",    "Delete a document",        "deny"),
    ("EM Manager",       "EM",       "view_document",      "View document",            "allow"),
    ("EM Manager",       "EM",       "upload_document",    "Upload a document",        "allow"),
    ("EM Manager",       "EM",       "classify_document",  "Classify a document",      "allow"),
    ("EM Manager",       "EM",       "delete_document",    "Delete a document",        "allow"),
    ("EM Manager",       "EM",       "manage_users",       "Manage user accounts",     "allow"),
    ("Construct Creator","Construct","view_journey",       "View journey",             "allow"),
    ("Construct Creator","Construct","create_journey",     "Create journey",           "allow"),
    ("Construct Creator","Construct","edit_journey",       "Edit journey",             "allow"),
    ("Construct Creator","Construct","view_template",      "View template",            "allow"),
    ("Construct Creator","Construct","create_template",    "Create template",          "allow"),
    ("Construct Creator","Construct","delete_journey",     "Delete journey",           "deny"),
    ("Construct Creator","Construct","publish_template",   "Publish template",         "deny"),
    ("Construct Engineer","Construct","view_project",      "View project",             "allow"),
    ("Construct Engineer","Construct","create_project",    "Create project",           "allow"),
    ("Construct Engineer","Construct","view_experiment",   "View experiment",          "allow"),
    ("Construct Engineer","Construct","run_experiment",    "Run experiment",           "allow"),
    ("IH Admin",         "IH",       "view_router_config", "View router config",       "allow"),
    ("IH Admin",         "IH",       "configure_router",   "Configure router",         "allow"),
    ("MP Consumer",      "MP",       "browse_catalog",     "Browse catalog",           "allow"),
    ("MP Consumer",      "MP",       "install_asset",      "Install asset",            "allow"),
    ("MP Publisher",     "MP",       "browse_catalog",     "Browse catalog",           "allow"),
    ("MP Publisher",     "MP",       "publish_asset",      "Publish asset",            "allow"),
    ("MP Reviewer",      "MP",       "browse_catalog",     "Browse catalog",           "allow"),
    ("MP Reviewer",      "MP",       "review_asset",       "Review asset submission",  "allow"),
]
for r, row in enumerate(perms, start=3):
    ws5.row_dimensions[r].height = 20
    ec = GREEN if row[4] == "allow" else RED
    colors = [DARK, tower_colors.get(row[1], DARK), CYAN, GREY, ec]
    write_data_row(ws5, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 6 — ACCESS GROUPS
# ══════════════════════════════════════════════════════════════════════════════
ws6 = wb.create_sheet("Access Groups")
ws6.sheet_view.showGridLines = False

ws6.merge_cells("A1:G1")
ws6["A1"].value = "Access Groups — Multi-Role Model (v2)"
ws6["A1"].fill = fill(NAVY)
ws6["A1"].font = font(bold=True, color=WHITE, size=14)
ws6["A1"].alignment = center()
ws6.row_dimensions[1].height = 35

headers = ["Group ID", "Tower", "Group Name", "Assigned Roles", "Member Count", "Status", "Effective Permission Count"]
widths  = [18, 12, 26, 46, 16, 14, 26]
write_header_row(ws6, 2, headers, widths)

groups = [
    ("grp-em-viewers",   "EM",      "EM Viewers",          "EM Viewer",                                      12, "published", 3),
    ("grp-em-ops",       "EM",      "EM Operations Team",  "EM Viewer + EM Uploader + EM Manager",            7, "published", 9),
    ("grp-cn-po",        "Construct","Construct PO Team",  "Construct Creator + Construct Viewer",            6, "published", 7),
    ("grp-cn-eng",       "Construct","Construct Engineers","Construct Engineer",                               9, "review",    4),
    ("grp-ih-ops",       "IH",       "IH Operations",      "IH Admin",                                        4, "published", 2),
    ("grp-mp-contrib",   "MP",       "MP Contributors",    "MP Publisher + MP Consumer",                     11, "published", 4),
    ("grp-mp-review",    "MP",       "MP Review Board",    "MP Reviewer",                                     3, "review",    2),
]
for r, row in enumerate(groups, start=3):
    ws6.row_dimensions[r].height = 22
    sc = status_col.get(row[5], GREY)
    colors = [GREY, tower_colors.get(row[1], DARK), DARK, GREY, DARK, sc, GREEN]
    write_data_row(ws6, r, row, colors=colors)

ws6.merge_cells("A10:G10")
ws6["A10"].value = "v2 Change: Each group now holds multiple roles. Effective permissions = UNION of all allow actions across all assigned roles. See 'Group Role Map' sheet."
ws6["A10"].fill = fill("FFF3CD")
ws6["A10"].font = font(color=AMBER, size=9, italic=True)
ws6["A10"].alignment = left()
ws6.row_dimensions[10].height = 22

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 7 — GROUP ROLE MAP (join table)
# ══════════════════════════════════════════════════════════════════════════════
ws7 = wb.create_sheet("Group Role Map")
ws7.sheet_view.showGridLines = False

ws7.merge_cells("A1:E1")
ws7["A1"].value = "cp_group_roles — Join Table (replaces single role_id on access_groups)"
ws7["A1"].fill = fill(RED)
ws7["A1"].font = font(bold=True, color=WHITE, size=13)
ws7["A1"].alignment = center()
ws7.row_dimensions[1].height = 35

headers = ["Group ID", "Group Name", "Role ID", "Role Name", "Tower"]
widths  = [20, 28, 22, 22, 14]
write_header_row(ws7, 2, headers, widths)

joins = [
    ("grp-em-viewers",    "EM Viewers",         "role-em-viewer",     "EM Viewer",          "EM"),
    ("grp-em-ops",        "EM Operations Team", "role-em-viewer",     "EM Viewer",          "EM"),
    ("grp-em-ops",        "EM Operations Team", "role-em-uploader",   "EM Uploader",        "EM"),
    ("grp-em-ops",        "EM Operations Team", "role-em-manager",    "EM Manager",         "EM"),
    ("grp-cn-po",         "Construct PO Team",  "role-cn-creator",    "Construct Creator",  "Construct"),
    ("grp-cn-po",         "Construct PO Team",  "role-cn-viewer",     "Construct Viewer",   "Construct"),
    ("grp-cn-eng",        "Construct Engineers","role-cn-engineer",   "Construct Engineer", "Construct"),
    ("grp-ih-ops",        "IH Operations",      "role-ih-admin",      "IH Admin",           "IH"),
    ("grp-mp-contrib",    "MP Contributors",    "role-mp-publisher",  "MP Publisher",       "MP"),
    ("grp-mp-contrib",    "MP Contributors",    "role-mp-consumer",   "MP Consumer",        "MP"),
    ("grp-mp-review",     "MP Review Board",    "role-mp-reviewer",   "MP Reviewer",        "MP"),
]
for r, row in enumerate(joins, start=3):
    ws7.row_dimensions[r].height = 22
    colors = [GREY, DARK, GREY, DARK, tower_colors.get(row[4], DARK)]
    write_data_row(ws7, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 8 — USERS
# ══════════════════════════════════════════════════════════════════════════════
ws8 = wb.create_sheet("Users")
ws8.sheet_view.showGridLines = False

ws8.merge_cells("A1:F1")
ws8["A1"].value = "User Assignments"
ws8["A1"].fill = fill(NAVY)
ws8["A1"].font = font(bold=True, color=WHITE, size=14)
ws8["A1"].alignment = center()
ws8.row_dimensions[1].height = 35

headers = ["User ID", "Name", "Email", "AD Groups (Keycloak)", "Assigned Groups", "Towers w/ Access"]
widths  = [18, 20, 32, 36, 44, 24]
write_header_row(ws8, 2, headers, widths)

users = [
    ("usr-001", "John Smith",    "j.smith@takeda.com",
     "RAI-EM-Users, RAI-Construct-Users",
     "EM Upload Team, EM Dashboard Team, Construct PO Team",
     "EM, Construct"),
    ("usr-002", "Mary Johnson",  "m.johnson@takeda.com",
     "RAI-EM-Users",
     "EM Admin Team",
     "EM"),
    ("usr-003", "Alex Chen",     "a.chen@takeda.com",
     "RAI-Construct-Users, RAI-MP-Users",
     "Construct PO Team, MP Contributors",
     "Construct, MP"),
    ("usr-004", "Sarah Williams","s.williams@takeda.com",
     "RAI-EM-Users, RAI-Construct-Users",
     "EM Upload Team, Construct Engineers",
     "EM, Construct"),
    ("usr-005", "Raj Patel",     "r.patel@takeda.com",
     "RAI-IH-Users, RAI-MP-Users",
     "IH Operations, MP Review Board",
     "IH, MP"),
]
for r, row in enumerate(users, start=3):
    ws8.row_dimensions[r].height = 22
    colors = [GREY, DARK, GREY, AMBER, CYAN, GREEN]
    write_data_row(ws8, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 9 — EFFECTIVE ACCESS
# ══════════════════════════════════════════════════════════════════════════════
ws9 = wb.create_sheet("Effective Access")
ws9.sheet_view.showGridLines = False

ws9.merge_cells("A1:F1")
ws9["A1"].value = "Effective Permissions — Computed per User per Tower"
ws9["A1"].fill = fill(NAVY)
ws9["A1"].font = font(bold=True, color=WHITE, size=14)
ws9["A1"].alignment = center()
ws9.row_dimensions[1].height = 35

headers = ["User", "Tower", "Groups Contributing", "Roles (Union)", "Effective Actions", "Action Count"]
widths  = [20, 14, 28, 36, 56, 14]
write_header_row(ws9, 2, headers, widths)

effective = [
    ("John Smith",    "EM",       "EM Upload Team + EM Dashboard Team",
     "EM Viewer + EM Uploader",
     "view_document, upload_document, download_document, view_dashboard", 4),
    ("John Smith",    "Construct","Construct PO Team",
     "Construct Creator + Construct Viewer",
     "view_journey, create_journey, edit_journey, view_template, create_template, view_project, view_experiment", 7),
    ("Mary Johnson",  "EM",       "EM Admin Team",
     "EM Manager",
     "view_document, upload_document, download_document, delete_document, manage_metadata, view_dashboard, view_ai_model_config, configure_ai_model", 8),
    ("Alex Chen",     "Construct","Construct PO Team",
     "Construct Creator + Construct Viewer",
     "view_journey, create_journey, edit_journey, view_template, create_template, view_project, view_experiment", 7),
    ("Alex Chen",     "MP",       "MP Contributors",
     "MP Publisher + MP Consumer",
     "browse_catalog, install_asset, publish_asset, unpublish_asset", 4),
    ("Sarah Williams","EM",       "EM Upload Team",
     "EM Uploader",
     "view_document, upload_document, download_document, view_dashboard", 4),
    ("Sarah Williams","Construct","Construct Engineers",
     "Construct Engineer",
     "view_project, create_project, view_experiment, run_experiment", 4),
    ("Raj Patel",     "IH",       "IH Operations",
     "IH Admin",
     "view_router_config, configure_router", 2),
    ("Raj Patel",     "MP",       "MP Review Board",
     "MP Reviewer",
     "browse_catalog, review_asset", 2),
]
for r, row in enumerate(effective, start=3):
    ws9.row_dimensions[r].height = 30
    tc = tower_colors.get(row[1], DARK)
    colors = [DARK, tc, GREY, GREY, CYAN, GREEN]
    write_data_row(ws9, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 10 — WORKFLOW
# ══════════════════════════════════════════════════════════════════════════════
ws10 = wb.create_sheet("Workflow")
ws10.sheet_view.showGridLines = False

ws10.merge_cells("A1:H1")
ws10["A1"].value = "Approval Workflow Items"
ws10["A1"].fill = fill(NAVY)
ws10["A1"].font = font(bold=True, color=WHITE, size=14)
ws10["A1"].alignment = center()
ws10.row_dimensions[1].height = 35

headers = ["Item ID", "Entity Type", "Entity Name", "Status", "Submitted By", "Submitted At", "Reviewed By", "Changes Summary"]
widths  = [16, 16, 26, 14, 18, 20, 18, 44]
write_header_row(ws10, 2, headers, widths)

wf_items = [
    ("wf-001", "role",            "EM Manager v2",        "review",    "admin@rai.com",  "2026-07-01 09:00", "—",             "Added delete_document permission"),
    ("wf-002", "group",           "Construct PO Team",    "review",    "admin@rai.com",  "2026-07-01 10:30", "—",             "Added Construct Publisher role to group"),
    ("wf-003", "role",            "Construct Publisher",  "approved",  "admin@rai.com",  "2026-06-28 14:00", "reviewer@rai",  "New role: full Construct access"),
    ("wf-004", "user_assignment", "Tom Müller → Construct","published","admin@rai.com",  "2026-06-25 11:00", "reviewer@rai",  "Assigned to Construct Devs group"),
    ("wf-005", "group",           "IH Analysts",          "published", "admin@rai.com",  "2026-06-20 09:00", "reviewer@rai",  "Initial group creation with IH Analyst role"),
    ("wf-006", "role",            "IH Analyst",           "published", "admin@rai.com",  "2026-06-18 15:00", "reviewer@rai",  "Published IH Analyst role"),
]
for r, row in enumerate(wf_items, start=3):
    ws10.row_dimensions[r].height = 22
    sc = status_col.get(row[3], GREY)
    colors = [GREY, CYAN, DARK, sc, GREY, GREY, GREY, GREY]
    write_data_row(ws10, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 11 — DB SCHEMA
# ══════════════════════════════════════════════════════════════════════════════
ws11 = wb.create_sheet("DB Schema")
ws11.sheet_view.showGridLines = False

ws11.merge_cells("A1:E1")
ws11["A1"].value = "Database Schema — Control Plane RBAC (PostgreSQL)"
ws11["A1"].fill = fill(NAVY)
ws11["A1"].font = font(bold=True, color=WHITE, size=14)
ws11["A1"].alignment = center()
ws11.row_dimensions[1].height = 35

headers = ["Table", "Column", "Type", "Constraint / Notes", "v2 Change?"]
widths  = [28, 26, 18, 44, 14]
write_header_row(ws11, 2, headers, widths)

schema = [
    ("cp_towers",                "id",           "UUID PK",      "gen_random_uuid()",                               ""),
    ("cp_towers",                "code",         "VARCHAR(20)",  "UNIQUE — EM, Construct, IH, MP",              ""),
    ("cp_towers",                "ad_group",     "VARCHAR(200)", "UNIQUE — Keycloak group name",                    ""),
    ("cp_towers",                "status",       "VARCHAR(20)",  "CHECK (active|inactive)",                         ""),
    ("cp_roles",                 "id",           "UUID PK",      "gen_random_uuid()",                               ""),
    ("cp_roles",                 "tower_id",     "UUID FK",      "REFERENCES cp_towers(id)",                        ""),
    ("cp_roles",                 "status",       "VARCHAR(20)",  "CHECK (draft|review|approved|published)",         ""),
    ("cp_role_permissions",      "role_id",      "UUID FK",      "REFERENCES cp_roles(id) ON DELETE CASCADE",       ""),
    ("cp_role_permissions",      "action_id",    "UUID FK",      "REFERENCES cp_feature_actions(id)",               ""),
    ("cp_role_permissions",      "effect",       "VARCHAR(10)",  "CHECK (allow|deny)",                              ""),
    ("cp_access_groups",         "id",           "UUID PK",      "gen_random_uuid()",                               ""),
    ("cp_access_groups",         "tower_id",     "UUID FK",      "REFERENCES cp_towers(id)",                        ""),
    ("cp_access_groups",         "role_id",      "DROPPED",      "⚠ Removed in v2 — replaced by cp_group_roles",   "REMOVED"),
    ("cp_group_roles ★",         "group_id",     "UUID FK",      "REFERENCES cp_access_groups(id) ON DELETE CASCADE","NEW TABLE"),
    ("cp_group_roles ★",         "role_id",      "UUID FK",      "REFERENCES cp_roles(id) ON DELETE CASCADE",       "NEW TABLE"),
    ("cp_group_roles ★",         "(group_id, role_id)", "PK",   "Composite primary key",                           "NEW TABLE"),
    ("cp_group_roles ★",         "TRIGGER",      "—",            "Enforces group.tower_id = role.tower_id",         "NEW TABLE"),
    ("cp_user_group_assignments","user_id",      "VARCHAR(200)", "Keycloak subject identifier",                     ""),
    ("cp_user_group_assignments","group_id",     "UUID FK",      "REFERENCES cp_access_groups(id)",                 ""),
    ("cp_workflow_items",        "entity_type",  "VARCHAR(50)",  "CHECK (role|group|user_assignment)",              ""),
    ("cp_workflow_items",        "status",       "VARCHAR(20)",  "CHECK (draft|review|approved|published)",         ""),
]
for r, row in enumerate(schema, start=3):
    ws11.row_dimensions[r].height = 22
    is_new = row[4] in ("NEW TABLE", "REMOVED")
    rf = "FFF3CD" if row[4] == "REMOVED" else ("E8F5E9" if row[4] == "NEW TABLE" else None)
    colors = [RED if row[4] == "REMOVED" else (GREEN if row[4] == "NEW TABLE" else DARK),
              CYAN, AMBER, GREY,
              RED if row[4] == "REMOVED" else (GREEN if row[4] == "NEW TABLE" else GREY)]
    write_data_row(ws11, r, row, colors=colors, row_fill=rf)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 12 — CHANGE LOG
# ══════════════════════════════════════════════════════════════════════════════
ws12 = wb.create_sheet("Change Log")
ws12.sheet_view.showGridLines = False

ws12.merge_cells("A1:E1")
ws12["A1"].value = "Change Log — v1 → v2"
ws12["A1"].fill = fill(NAVY)
ws12["A1"].font = font(bold=True, color=WHITE, size=14)
ws12["A1"].alignment = center()
ws12.row_dimensions[1].height = 35

headers = ["Area", "v1 (Before)", "v2 (After)", "Impact", "Migration Required?"]
widths  = [22, 36, 36, 32, 20]
write_header_row(ws12, 2, headers, widths)

changes = [
    ("Access Group — Roles",
     "Single role_id FK on access_groups table",
     "cp_group_roles join table — many roles per group",
     "Groups now carry multiple roles",
     "YES — backfill join table, drop role_id"),
    ("TypeScript Type",
     "roleId: string, roleName: string on AccessGroup",
     "roleIds: string[], roleNames: string[] on AccessGroup",
     "UI updated to show multiple role chips",
     "Yes — type migration"),
    ("Permission Resolution",
     "Permissions from single role only",
     "Union of allow actions across all roles",
     "Users can get more permissions via composition",
     "No — logic change only"),
    ("Tower Scoping Enforcement",
     "Application-layer check only",
     "DB trigger trg_cp_group_role_tower",
     "Data integrity enforced at DB level",
     "Yes — add trigger"),
    ("GroupRoleAssignment type",
     "Not present",
     "New join entity: { groupId, roleId }",
     "Mirrors DB join table in TypeScript",
     "No — additive"),
    ("GroupManagement UI",
     "Single role dropdown per group",
     "Multi-select role checkboxes + effective permissions preview",
     "Admins can compose group permissions visually",
     "No — UI only"),
    ("UserAssignment UI",
     "Hardcoded EFFECTIVE_ACCESS map",
     "resolveUserPermissions() — computed from real data",
     "Accurate live permission display with AD gate",
     "No — UI only"),
]
for r, row in enumerate(changes, start=3):
    ws12.row_dimensions[r].height = 30
    mig_col = RED if "YES" in row[4] else (AMBER if "Yes" in row[4] else GREEN)
    colors = [DARK, RED, GREEN, AMBER, mig_col]
    write_data_row(ws12, r, row, colors=colors)

# ══════════════════════════════════════════════════════════════════════════════
# SHEET 13 — ARCHITECTURE FLOW DIAGRAM
# Step-by-step: Tower → Feature → Role → Permission Mapping → User Group → User
# ══════════════════════════════════════════════════════════════════════════════
wsf = wb.create_sheet("Architecture Flow")
wsf.sheet_view.showGridLines = False
wsf.sheet_view.zoomScale = 90

# Column widths: A=step badge, B=step name, C=description, D=separator, E-I=examples
wsf.column_dimensions["A"].width = 6
wsf.column_dimensions["B"].width = 22
wsf.column_dimensions["C"].width = 38
wsf.column_dimensions["D"].width = 3
wsf.column_dimensions["E"].width = 52
wsf.column_dimensions["F"].width = 52

# ── Title ─────────────────────────────────────────────────────────────────────
wsf.merge_cells("A1:F1")
wsf["A1"].value = "RBAC Architecture — End-to-End Flow"
wsf["A1"].fill = fill(NAVY)
wsf["A1"].font = font(bold=True, color=WHITE, size=16)
wsf["A1"].alignment = center()
wsf.row_dimensions[1].height = 40

wsf.merge_cells("A2:F2")
wsf["A2"].value = "Tower  →  Feature  →  Role  →  Permission Mapping  →  User Group  →  User"
wsf["A2"].fill = fill(BLUE)
wsf["A2"].font = font(bold=True, color=WHITE, size=11, italic=True)
wsf["A2"].alignment = center()
wsf.row_dimensions[2].height = 22

# ── Column headers ────────────────────────────────────────────────────────────
wsf.row_dimensions[3].height = 8   # spacer

for col, (hdr, col_letter) in enumerate([
    ("Step",        "A"),
    ("Layer",       "B"),
    ("What it is",  "C"),
    ("",            "D"),
    ("Examples",    "E"),
    ("More Examples","F"),
], start=1):
    cell = wsf.cell(row=4, column=col, value=hdr)
    cell.fill = fill(DARK)
    cell.font = font(bold=True, color=WHITE, size=10)
    cell.alignment = center()
    cell.border = thin_border()
wsf.row_dimensions[4].height = 20

# ── Step data ─────────────────────────────────────────────────────────────────
STEP_COLOR = {
    1: BLUE,
    2: CYAN,
    3: GREEN,
    4: AMBER,
    5: "7629D8",   # purple
    6: NAVY,
}

steps_data = [
    (1, "Tower",
     "Top-level product domain that scopes all\npermissions. Each tower maps to one Keycloak\nAD group — membership is the gate to access.",
     [("EM", "Enterprise Memory  (RAI-EM-Users)"),
      ("CN", "Construct  (RAI-Construct-Users)"),
      ("IH", "Intelligent Hub  (RAI-IH-Users)"),
      ("MP", "Marketplace  (RAI-MP-Users)")],
    ),
    (2, "Feature",
     "Atomic capability within a tower defined via\na 3-level hierarchy:\nModule  →  Feature  →  Action",
     [("EM", "EM / Documents / upload_document"),
      ("EM", "EM / Documents / delete_document"),
      ("CN", "Construct / Journey / create_journey"),
      ("MP", "MP / Publishing / publish_asset")],
    ),
    (3, "Role",
     "Named permission set scoped to exactly one tower.\nA role carries a list of Feature Actions with\nan explicit allow or deny effect per action.",
     [("EM", "EM Viewer  →  allow: view_document, view_dashboard"),
      ("EM", "EM Uploader  →  allow: upload  |  deny: delete"),
      ("CN", "Construct Creator  →  allow: create_journey, create_template"),
      ("MP", "MP Publisher  →  allow: publish_asset, browse_catalog")],
    ),
    (4, "Permission Mapping",
     "Explicit join between a Role and a Feature Action.\nEach row = one (role, action, effect) record.\nDeny in one role does NOT block allow from another.",
     [("EM", "EM Uploader  |  upload_document  |  ALLOW"),
      ("EM", "EM Uploader  |  delete_document  |  DENY"),
      ("CN", "Construct Creator  |  create_journey  |  ALLOW"),
      ("MP", "MP Publisher  |  publish_asset  |  ALLOW")],
    ),
    (5, "User Group",
     "Scoped to one tower. Holds one or more Roles.\nEffective permissions = UNION of all allow actions\nacross all assigned roles (same-role deny respected).",
     [("EM", "EM Upload Team  →  [EM Uploader]"),
      ("EM", "EM Ops Team  →  [EM Viewer + EM Uploader + EM Manager]"),
      ("CN", "Construct PO Team  →  [Construct Creator + Construct Viewer]"),
      ("MP", "MP Contributors  →  [MP Publisher + MP Consumer]")],
    ),
    (6, "User",
     "Assigned to one or more Groups across towers.\nMust hold each tower's AD group in Keycloak JWT\nbefore any group assignment takes effect.",
     [("EM/CN", "John Smith  →  EM Upload Team, Construct PO Team"),
      ("CN/MP", "Alex Chen  →  Construct PO Team, MP Contributors"),
      ("IH/MP", "Raj Patel  →  IH Operations, MP Review Board"),
      ("EM/CN", "Sarah Williams  →  EM Upload Team, Construct Engineers")],
    ),
]

ROW_START = 5
ROWS_PER_STEP = 5   # main content rows per step
ARROW_ROWS    = 2   # rows for the down-arrow separator

def excel_color(c):
    """Return 6-char hex from string or RGBColor."""
    if isinstance(c, str):
        return c.upper()
    return f"{c.rgb[2:]}"   # RGBColor.rgb = 'FFxxxxxx'; strip leading FF

current_row = ROW_START

for step_idx, (step_num, step_name, step_desc, examples) in enumerate(steps_data):
    color_hex = STEP_COLOR[step_num]
    light_hex = "F0F4FF" if step_num % 2 == 0 else "F8FAF8"

    # ── Step badge (col A) — merged across content rows ───────────────────────
    badge_rows = ROWS_PER_STEP
    wsf.merge_cells(
        start_row=current_row, start_column=1,
        end_row=current_row + badge_rows - 1, end_column=1
    )
    badge_cell = wsf.cell(row=current_row, column=1, value=str(step_num))
    badge_cell.fill = fill(color_hex)
    badge_cell.font = font(bold=True, color=WHITE, size=18)
    badge_cell.alignment = center()
    badge_cell.border = thin_border()

    # ── Step name (col B) — merged ────────────────────────────────────────────
    wsf.merge_cells(
        start_row=current_row, start_column=2,
        end_row=current_row + badge_rows - 1, end_column=2
    )
    name_cell = wsf.cell(row=current_row, column=2, value=step_name)
    name_cell.fill = fill(color_hex)
    name_cell.font = font(bold=True, color=WHITE, size=13)
    name_cell.alignment = Alignment(horizontal="center", vertical="center",
                                    wrap_text=True)
    name_cell.border = thin_border()

    # ── Description (col C) — merged ──────────────────────────────────────────
    wsf.merge_cells(
        start_row=current_row, start_column=3,
        end_row=current_row + badge_rows - 1, end_column=3
    )
    desc_cell = wsf.cell(row=current_row, column=3, value=step_desc)
    desc_cell.fill = fill("FFFFFF")
    desc_cell.font = font(color=DARK, size=10)
    desc_cell.alignment = Alignment(horizontal="left", vertical="center",
                                    wrap_text=True)
    desc_cell.border = Border(
        left=Side(style="medium", color=color_hex),
        right=Side(style="thin", color=LGREY),
        top=Side(style="thin", color=LGREY),
        bottom=Side(style="thin", color=LGREY),
    )

    # ── Separator col D ───────────────────────────────────────────────────────
    for rr in range(current_row, current_row + badge_rows):
        c = wsf.cell(row=rr, column=4)
        c.fill = fill(light_hex)

    # ── Examples (cols E, F) ──────────────────────────────────────────────────
    # Header row for examples
    ex_header = wsf.cell(row=current_row, column=5, value="Examples")
    ex_header.fill = fill(color_hex)
    ex_header.font = font(bold=True, color=WHITE, size=10)
    ex_header.alignment = center()
    ex_header.border = thin_border()
    wsf.merge_cells(
        start_row=current_row, start_column=5,
        end_row=current_row, end_column=6
    )
    wsf.row_dimensions[current_row].height = 24

    # Example rows
    for ex_i, (tag, ex_text) in enumerate(examples):
        ex_row = current_row + 1 + ex_i
        # tag pill in E
        tag_cell = wsf.cell(row=ex_row, column=5, value=f"  {tag}   {ex_text}")
        tag_cell.fill = fill(light_hex)
        tag_cell.font = font(color=DARK, size=10)
        tag_cell.alignment = Alignment(horizontal="left", vertical="center",
                                       wrap_text=False)
        tag_cell.border = Border(
            left=Side(style="medium", color=color_hex),
            right=Side(style="thin", color=LGREY),
            top=Side(style="thin", color=LGREY),
            bottom=Side(style="thin", color=LGREY),
        )
        wsf.merge_cells(
            start_row=ex_row, start_column=5,
            end_row=ex_row, end_column=6
        )
        wsf.row_dimensions[ex_row].height = 20

    current_row += badge_rows

    # ── Arrow separator between steps ──────────────────────────────────────────
    if step_idx < len(steps_data) - 1:
        for rr in range(current_row, current_row + ARROW_ROWS):
            for cc in range(1, 7):
                c = wsf.cell(row=rr, column=cc)
                c.fill = fill(LIGHT)
            wsf.row_dimensions[rr].height = 12

        # Down arrow in centre spanning both arrow rows
        arrow_cell = wsf.cell(row=current_row, column=1, value="↓")
        arrow_cell.fill = fill(LIGHT)
        arrow_cell.font = Font(bold=True, size=16, color=GREY, name="Segoe UI")
        arrow_cell.alignment = center()
        wsf.merge_cells(
            start_row=current_row, start_column=1,
            end_row=current_row + ARROW_ROWS - 1, end_column=1
        )

        # "flows into" label
        lbl = wsf.cell(row=current_row, column=2,
                        value=f"↓  flows into  Step {step_num + 1}")
        lbl.fill = fill(LIGHT)
        lbl.font = Font(italic=True, size=9, color=GREY, name="Segoe UI")
        lbl.alignment = Alignment(horizontal="left", vertical="center")
        wsf.merge_cells(
            start_row=current_row, start_column=2,
            end_row=current_row + ARROW_ROWS - 1, end_column=5
        )

        current_row += ARROW_ROWS

# ── Footer notes ──────────────────────────────────────────────────────────────
current_row += 1
wsf.row_dimensions[current_row].height = 8

notes = [
    ("🔑  AD Gate:",
     "User MUST hold the tower's Keycloak AD group in their JWT.  No AD group = no access, regardless of group assignments.",
     "FFF3CD", AMBER),
    ("⊕  Union Rule:",
     "Effective permissions = union of all ALLOW actions across all roles from all groups in that tower.  A deny in one role does NOT block an allow from a different role.",
     "ECFDF5", GREEN),
    ("✅  Governance:",
     "Every Role, Group, and User Assignment change must pass through Draft → Review → Approved → Published before it becomes active.",
     "EFF6FF", BLUE),
]

for note_label, note_text, bg, border_color in notes:
    current_row += 1
    wsf.row_dimensions[current_row].height = 26
    lbl_cell = wsf.cell(row=current_row, column=1, value=note_label)
    lbl_cell.fill = fill(bg)
    lbl_cell.font = font(bold=True, color=excel_color(border_color), size=10)
    lbl_cell.alignment = Alignment(horizontal="left", vertical="center")
    lbl_cell.border = Border(left=Side(style="medium", color=excel_color(border_color)))
    wsf.merge_cells(start_row=current_row, start_column=1,
                    end_row=current_row, end_column=2)

    txt_cell = wsf.cell(row=current_row, column=3, value=note_text)
    txt_cell.fill = fill(bg)
    txt_cell.font = font(color=DARK, size=10)
    txt_cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
    txt_cell.border = Border(right=Side(style="thin", color=LGREY),
                             top=Side(style="thin", color=LGREY),
                             bottom=Side(style="thin", color=LGREY))
    wsf.merge_cells(start_row=current_row, start_column=3,
                    end_row=current_row, end_column=6)

# Move this sheet to position 2 (right after Overview)
wb.move_sheet("Architecture Flow", offset=-(len(wb.sheetnames) - 2))

# ── Save ──────────────────────────────────────────────────────────────────────
OUT = "/Users/c.sinha/Documents/RAI/UI/docs/specs/Control-Plane-RBAC.xlsx"
wb.save(OUT)
print(f"Saved: {OUT}")
