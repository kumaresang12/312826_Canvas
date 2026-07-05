"""Generate Control Plane RBAC PowerPoint presentation."""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt
import copy

# ── Brand colours ─────────────────────────────────────────────────────────────
NAVY      = RGBColor(0x0F, 0x23, 0x4E)   # slide background / headings
BLUE      = RGBColor(0x1A, 0x56, 0xDB)   # primary accent
CYAN      = RGBColor(0x06, 0xB6, 0xD4)   # secondary accent
GREEN     = RGBColor(0x10, 0xB9, 0x81)   # success / allow
AMBER     = RGBColor(0xF5, 0x9E, 0x0B)   # warning
RED       = RGBColor(0xEF, 0x44, 0x44)   # deny / alert
WHITE     = RGBColor(0xFF, 0xFF, 0xFF)
LIGHT     = RGBColor(0xF1, 0xF5, 0xF9)   # light bg for tables
GREY      = RGBColor(0x64, 0x74, 0x8B)   # secondary text
DARK      = RGBColor(0x1E, 0x29, 0x3B)

prs = Presentation()
prs.slide_width  = Inches(13.33)
prs.slide_height = Inches(7.5)

BLANK = prs.slide_layouts[6]   # completely blank layout

# ── Helpers ───────────────────────────────────────────────────────────────────

def add_rect(slide, l, t, w, h, fill=None, line=None, line_w=Pt(0)):
    shape = slide.shapes.add_shape(1, Inches(l), Inches(t), Inches(w), Inches(h))
    shape.line.fill.background() if line is None else None
    if fill:
        shape.fill.solid()
        shape.fill.fore_color.rgb = fill
    else:
        shape.fill.background()
    if line:
        shape.line.color.rgb = line
        shape.line.width = line_w
    else:
        shape.line.fill.background()
    return shape


def add_text(slide, text, l, t, w, h,
             size=14, bold=False, color=WHITE, align=PP_ALIGN.LEFT,
             wrap=True):
    tb = slide.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(h))
    tb.word_wrap = wrap
    tf = tb.text_frame
    tf.word_wrap = wrap
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    return tb


def slide_bg(slide, color=NAVY):
    add_rect(slide, 0, 0, 13.33, 7.5, fill=color)


def header_band(slide, title, subtitle=None):
    add_rect(slide, 0, 0, 13.33, 1.2, fill=NAVY)
    add_rect(slide, 0, 1.2, 13.33, 0.04, fill=BLUE)
    add_text(slide, title, 0.4, 0.1, 12.5, 0.7, size=28, bold=True, color=WHITE)
    if subtitle:
        add_text(slide, subtitle, 0.4, 0.75, 12.5, 0.4, size=13, color=RGBColor(0x94, 0xA3, 0xB8))


def add_pill(slide, label, l, t, w=1.4, h=0.32, fill=BLUE, text_color=WHITE, size=10):
    add_rect(slide, l, t, w, h, fill=fill)
    add_text(slide, label, l+0.05, t+0.03, w-0.1, h-0.06, size=size,
             bold=True, color=text_color, align=PP_ALIGN.CENTER)


# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 1 — TITLE
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, NAVY)
add_rect(s, 0, 0, 0.08, 7.5, fill=BLUE)
add_rect(s, 0, 3.4, 13.33, 0.06, fill=BLUE)

add_text(s, "AI Operations Control Plane", 0.5, 1.2, 12.0, 1.0,
         size=38, bold=True, color=WHITE)
add_text(s, "RBAC Architecture", 0.5, 2.2, 12.0, 0.9,
         size=36, bold=True, color=CYAN)
add_text(s, "Role-Based Access Control — Business & Technical Overview", 0.5, 3.55, 12.0, 0.5,
         size=16, color=RGBColor(0x94, 0xA3, 0xB8))

add_text(s, "RAI Platform  ·  July 2026  ·  Control Plane Admin Module", 0.5, 6.8, 12.0, 0.4,
         size=11, color=RGBColor(0x64, 0x74, 0x8B))

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 2 — AGENDA
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Agenda", "What we will cover in this presentation")

items = [
    ("01", "What is RBAC & Why We Need It",       "Business context and problem statement"),
    ("02", "Architecture Flow Diagram",           "End-to-end: Identity → Tower → Group → Role → Access"),
    ("03", "Permission Resolution Swimlane",      "Step-by-step evaluation across all layers"),
    ("04", "The 4 Platform Towers",               "EM · Construct · IH · Marketplace"),
    ("05", "Permission Hierarchy",                "Tower → Module → Feature → Action"),
    ("06", "Roles & Permission Mapping",          "How we define what a role can do"),
    ("07", "Access Groups (Multi-Role)",          "Groups carry multiple roles — union semantics"),
    ("08", "User Assignment & AD Gate",           "How users get access through Keycloak"),
    ("09", "Approval Workflow",                   "4-stage governance: Draft → Review → Approved → Published"),
    ("10", "Admin UI Screens + DB Schema",        "7 screens built · Key database tables"),
]

for i, (num, title, sub) in enumerate(items):
    row = i % 5
    col = i // 5
    lx = 0.4 + col * 6.45
    ty = 1.45 + row * 1.12
    add_rect(s, lx, ty, 6.1, 0.95, fill=WHITE,
             line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
    add_rect(s, lx, ty, 0.55, 0.95, fill=BLUE)
    add_text(s, num, lx+0.02, ty+0.18, 0.5, 0.5, size=16, bold=True,
             color=WHITE, align=PP_ALIGN.CENTER)
    add_text(s, title, lx+0.65, ty+0.05, 5.3, 0.42, size=12, bold=True, color=DARK)
    add_text(s, sub,   lx+0.65, ty+0.5,  5.3, 0.38, size=10, color=GREY)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 2b — RBAC ARCHITECTURE END-TO-END FLOW  (vertical step-by-step)
# Tower → Feature → Role → Permission Mapping → User Group → User
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "RBAC Architecture — End-to-End Flow",
            "Tower  →  Feature  →  Role  →  Permission Mapping  →  User Group  →  User")

# ── Layout constants ──────────────────────────────────────────────────────────
STEP_TOP   = 1.30   # y of first step box
STEP_PITCH = 0.88   # vertical distance between step tops
BOX_H      = 0.60   # height of each main step box
LABEL_W    = 1.65   # left label column width
MAIN_X     = 1.95   # x of centre flow column
MAIN_W     = 3.20   # width of centre box
EXAMPLE_X  = 5.45   # x of example column
EXAMPLE_W  = 7.45   # width available for example content
ARROW_X    = MAIN_X + MAIN_W / 2 - 0.08   # centre of arrow

steps = [
    # (step#, title, description, color, examples list)
    ("1", "Tower",
     "Top-level domain that scopes all permissions.\nEach tower maps to one Keycloak AD group.",
     BLUE,
     ["EM  (RAI-EM-Users)",
      "Construct  (RAI-Construct-Users)",
      "IH  (RAI-IH-Users)",
      "Marketplace  (RAI-MP-Users)"]),

    ("2", "Feature",
     "Functional capability within a tower\n(Module → Feature → Action hierarchy).",
     CYAN,
     ["EM / Documents / Upload Document",
      "EM / Documents / Delete Document",
      "Construct / Journey / Create Journey",
      "MP / Publishing / Publish Asset"]),

    ("3", "Role",
     "Named permission set scoped to one tower.\nDefines which Feature actions are allowed or denied.",
     GREEN,
     ["EM Viewer  →  allow: view_document, view_dashboard",
      "EM Uploader  →  allow: upload, download  |  deny: delete",
      "Construct Creator  →  allow: create_journey, create_template",
      "MP Publisher  →  allow: publish_asset, browse_catalog"]),

    ("4", "Permission Mapping",
     "Explicit allow / deny record linking a Role\nto each Feature Action.",
     AMBER,
     ["role: EM Uploader  |  action: upload_document  |  effect: ALLOW",
      "role: EM Uploader  |  action: delete_document  |  effect: DENY",
      "role: Construct Creator  |  action: create_journey  |  effect: ALLOW",
      "role: MP Publisher  |  action: publish_asset  |  effect: ALLOW"]),

    ("5", "User Group",
     "Collection of users scoped to one tower.\nA group holds one or more Roles — permissions = union.",
     RGBColor(0x76, 0x29, 0xD8),
     ["EM Upload Team  →  [EM Uploader]",
      "EM Ops Team  →  [EM Viewer + EM Uploader + EM Manager]",
      "Construct PO Team  →  [Construct Creator + Construct Viewer]",
      "MP Contributors  →  [MP Publisher + MP Consumer]"]),

    ("6", "User",
     "Assigned to one or more Groups.\nMust hold the tower's AD group in Keycloak to gain access.",
     NAVY,
     ["John Smith  →  EM Upload Team, Construct PO Team",
      "Alex Chen  →  Construct PO Team, MP Contributors",
      "Raj Patel  →  IH Operations, MP Review Board",
      "Sarah Williams  →  EM Upload Team, Construct Engineers"]),
]

for i, (num, title, desc, color, examples) in enumerate(steps):
    ty = STEP_TOP + i * STEP_PITCH

    # ── Step number badge ─────────────────────────────────────────────────────
    add_rect(s, 0.28, ty + 0.04, 0.46, 0.50, fill=color)
    add_text(s, num, 0.28, ty + 0.04, 0.46, 0.50,
             size=17, bold=True, color=WHITE, align=PP_ALIGN.CENTER)

    # ── Step label column ─────────────────────────────────────────────────────
    add_rect(s, 0.78, ty, LABEL_W, BOX_H, fill=color)
    add_text(s, title, 0.82, ty + 0.10, LABEL_W - 0.08, 0.42,
             size=13, bold=True, color=WHITE, align=PP_ALIGN.LEFT)

    # ── Description column ────────────────────────────────────────────────────
    add_rect(s, MAIN_X, ty, MAIN_W, BOX_H,
             fill=WHITE, line=color, line_w=Pt(1.5))
    add_text(s, desc, MAIN_X + 0.12, ty + 0.06, MAIN_W - 0.2, BOX_H - 0.1,
             size=9, color=DARK)

    # ── Example tags ──────────────────────────────────────────────────────────
    ex_bg = RGBColor(0xF8, 0xFA, 0xFF) if i % 2 == 0 else WHITE
    add_rect(s, EXAMPLE_X, ty, EXAMPLE_W, BOX_H,
             fill=ex_bg, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
    for j, ex in enumerate(examples[:2]):   # show first 2 lines
        add_rect(s, EXAMPLE_X + 0.10, ty + 0.08 + j * 0.24,
                 0.06, 0.17, fill=color)
        add_text(s, ex,
                 EXAMPLE_X + 0.23, ty + 0.06 + j * 0.24,
                 EXAMPLE_W - 0.30, 0.22,
                 size=8.5, color=DARK)
    if len(examples) > 2:
        add_text(s, f"+ {len(examples) - 2} more…",
                 EXAMPLE_X + 0.23, ty + 0.38, EXAMPLE_W - 0.30, 0.18,
                 size=8, color=GREY)

    # ── Vertical connector arrow to next step ─────────────────────────────────
    if i < len(steps) - 1:
        arrow_top = ty + BOX_H + 0.02
        arrow_bot = ty + STEP_PITCH - 0.04
        arr_cx    = 1.00   # x centre of arrow (aligns with badge)
        add_rect(s, arr_cx - 0.02, arrow_top, 0.04,
                 arrow_bot - arrow_top, fill=RGBColor(0xCB, 0xD5, 0xE1))
        add_text(s, "▼", arr_cx - 0.12, arrow_bot - 0.20, 0.24, 0.22,
                 size=10, bold=True, color=GREY, align=PP_ALIGN.CENTER)

# ── Column headers ─────────────────────────────────────────────────────────────
add_rect(s, 0.78, 1.15, LABEL_W,    0.14, fill=GREY)
add_rect(s, MAIN_X,    1.15, MAIN_W,     0.14, fill=GREY)
add_rect(s, EXAMPLE_X, 1.15, EXAMPLE_W,  0.14, fill=GREY)
add_text(s, "Step",    0.78,    1.14, LABEL_W,    0.14, size=8, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
add_text(s, "What it is",  MAIN_X, 1.14, MAIN_W,  0.14, size=8, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
add_text(s, "Examples",  EXAMPLE_X, 1.14, EXAMPLE_W, 0.14, size=8, bold=True, color=WHITE, align=PP_ALIGN.CENTER)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 2c — PERMISSION RESOLUTION SWIMLANE (horizontal)
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Permission Resolution — Step-by-Step Flow",
            "What happens when the system evaluates 'can user X do action Y in tower Z?'")

# ── Swimlane rows ─────────────────────────────────────────────────────────────
SWIM_LABELS = ["User", "Keycloak", "Tower", "Group(s)", "Role(s)", "Permissions"]
SWIM_COLORS = [NAVY, BLUE, CYAN, GREEN, AMBER, RED]
SWIM_TOP    = 1.35
SWIM_H      = 0.78
LABEL_W     = 1.55
CONTENT_W   = 11.38
TOTAL_W     = LABEL_W + CONTENT_W

for i, (lbl, color) in enumerate(zip(SWIM_LABELS, SWIM_COLORS)):
    ty = SWIM_TOP + i * SWIM_H
    # lane background
    lane_bg = RGBColor(0xF8, 0xFA, 0xFF) if i % 2 == 0 else WHITE
    add_rect(s, 0.3, ty, TOTAL_W, SWIM_H, fill=lane_bg,
             line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
    # label pill
    add_rect(s, 0.3, ty, LABEL_W, SWIM_H, fill=color)
    add_text(s, lbl, 0.3, ty + SWIM_H/2 - 0.16, LABEL_W, 0.32,
             size=11, bold=True, color=WHITE, align=PP_ALIGN.CENTER)

# ── Steps (columns) ───────────────────────────────────────────────────────────
steps = [
    # (col_header, [lane0_text, lane1_text, lane2_text, lane3_text, lane4_text, lane5_text])
    ("1\nRequest",    ["Sends API\nrequest", "Returns JWT\nwith AD groups", "—", "—", "—", "—"]),
    ("2\nAD Gate",    ["—", "Validates\nAD group", "Checks tower's\nAD group", "—", "—", "Access denied\nif no match"]),
    ("3\nGroups",     ["—", "—", "Matches\ntower", "Finds user's\ngroups in tower", "—", "—"]),
    ("4\nRoles",      ["—", "—", "—", "Collects\nroleIds[]", "Loads each\nrole's actions", "—"]),
    ("5\nUnion",      ["—", "—", "—", "—", "Applies allow\n+ deny per role", "Union of all\nallows"]),
    ("6\nDecision",   ["Gets ✅ allow\nor ❌ deny", "—", "—", "—", "—", "Final effective\npermissions"]),
]

STEP_W  = CONTENT_W / len(steps)
STEP_X0 = 0.3 + LABEL_W

# Column headers
for col, (header, _) in enumerate(steps):
    lx = STEP_X0 + col * STEP_W
    add_rect(s, lx + 0.04, SWIM_TOP - 0.42, STEP_W - 0.08, 0.36, fill=NAVY)
    add_text(s, header, lx + 0.06, SWIM_TOP - 0.41, STEP_W - 0.12, 0.34,
             size=9, bold=True, color=WHITE, align=PP_ALIGN.CENTER)

# Cells
ACTIVE_COLORS = [NAVY, BLUE, CYAN, GREEN, AMBER, RED]
for col, (header, lane_texts) in enumerate(steps):
    lx = STEP_X0 + col * STEP_W
    for row, txt in enumerate(lane_texts):
        ty  = SWIM_TOP + row * SWIM_H
        is_active = txt != "—"
        cell_color = ACTIVE_COLORS[row] if is_active else None
        if is_active:
            add_rect(s, lx + 0.07, ty + 0.1, STEP_W - 0.14, SWIM_H - 0.2,
                     fill=cell_color)
            add_text(s, txt, lx + 0.1, ty + 0.12, STEP_W - 0.2, SWIM_H - 0.25,
                     size=8.5, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
        else:
            # faint dash
            add_text(s, "·", lx + STEP_W/2 - 0.1, ty + SWIM_H/2 - 0.12,
                     0.2, 0.24, size=14, color=RGBColor(0xCB, 0xD5, 0xE1),
                     align=PP_ALIGN.CENTER)

# Flow arrows across top
for col in range(len(steps) - 1):
    lx = STEP_X0 + (col + 0.88) * STEP_W
    add_text(s, "→", lx, SWIM_TOP - 0.44, 0.3, 0.36,
             size=14, bold=True, color=GREY, align=PP_ALIGN.CENTER)

add_text(s, "Each column = one evaluation step.  Active cells (coloured) show which layer acts at that step.",
         0.3, 6.35, 12.6, 0.35, size=10, color=GREY)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 3 — WHY RBAC
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Why RBAC for the Control Plane?", "Business context")

problems = [
    ("🔓", "No Access Control",        "Anyone with platform access could perform any action on any tower"),
    ("🏗️", "Multiple Towers",          "4 distinct product towers (EM, Construct, IH, MP) with different risk profiles"),
    ("👥", "Team-Based Access",        "Different teams need different permissions — Ops vs Dev vs Viewer"),
    ("🔄", "Change Governance",        "Permissions must go through review & approval before going live"),
    ("🔑", "AD Integration",           "Access must be gated by existing enterprise AD/Keycloak groups"),
]

for i, (icon, title, body) in enumerate(problems):
    lx = 0.4 + (i % 3) * 4.15
    ty = 1.5 + (i // 3) * 2.0
    add_rect(s, lx, ty, 3.9, 1.75, fill=WHITE, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
    add_text(s, icon,  lx+0.18, ty+0.18, 0.6, 0.6, size=24, color=DARK)
    add_text(s, title, lx+0.85, ty+0.15, 2.9, 0.45, size=13, bold=True, color=DARK)
    add_text(s, body,  lx+0.18, ty+0.75, 3.55, 0.85, size=11, color=GREY)

add_rect(s, 0.4, 5.75, 12.5, 0.6, fill=RGBColor(0xEF, 0xF6, 0xFF), line=BLUE, line_w=Pt(1))
add_text(s, "✅  Solution: A tower-scoped RBAC model with AD gate, multi-role groups, and a 4-stage approval workflow.",
         0.6, 5.82, 12.1, 0.45, size=12, bold=True, color=BLUE)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 4 — 4 TOWERS
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "The 4 Platform Towers", "Each tower is an independent product domain with its own AD group and permission scope")

towers = [
    ("EM",        "Enterprise Model",  BLUE,  "RAI-EM-Users",
     "Document management, upload, classification, model training"),
    ("MP",        "Marketplace",       AMBER, "RAI-MP-Users",
     "AI-assisted project & journey authoring, collaboration"),
    ("Construct", "Construct",         GREEN, "RAI-Construct-Users",
     "Journey orchestration, templates, projects and model experiments"),
    ("IH",        "Intelligent Hub",    CYAN,  "RAI-IH-Users",
     "Insights, reporting, analytics, data exploration"),
]

for i, (code, name, color, ad, desc) in enumerate(towers):
    lx = 0.35 + i * 3.15
    add_rect(s, lx, 1.4, 3.0, 4.8, fill=WHITE, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
    add_rect(s, lx, 1.4, 3.0, 0.55, fill=color)
    add_text(s, code, lx+0.1, 1.42, 2.8, 0.5, size=22, bold=True,
             color=WHITE, align=PP_ALIGN.CENTER)
    add_text(s, name, lx+0.1, 2.05, 2.8, 0.5, size=14, bold=True,
             color=DARK, align=PP_ALIGN.CENTER)
    add_rect(s, lx+0.15, 2.65, 2.7, 0.55, fill=RGBColor(0xF1, 0xF5, 0xF9))
    add_text(s, "AD Group", lx+0.2, 2.66, 2.6, 0.22, size=8, bold=True, color=GREY)
    add_text(s, ad, lx+0.2, 2.87, 2.6, 0.28, size=9, bold=True, color=color)
    add_text(s, desc, lx+0.15, 3.35, 2.7, 1.4, size=10, color=GREY)
    add_text(s, "Keycloak membership required", lx+0.15, 5.6, 2.7, 0.35,
             size=9, color=RED)

add_text(s, "🔑  A user MUST have the tower's AD group in Keycloak to receive any permissions for that tower — regardless of group assignments.",
         0.4, 6.45, 12.5, 0.45, size=11, color=GREY)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 5 — PERMISSION HIERARCHY
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Permission Hierarchy", "4-level hierarchy: Tower → Module → Feature → Action")

levels = [
    ("Tower",   "Top-level product domain",   BLUE,  "EM, Construct, IH, MP"),
    ("Module",  "Functional area within tower", CYAN, "Document Mgmt, User Admin, Analytics…"),
    ("Feature", "Specific capability",          GREEN, "Upload, Classification, Reporting…"),
    ("Action",  "Atomic operation",             AMBER, "view_document, upload_document, delete_document…"),
]
arrow = "▼"

lx = 1.5
for i, (level, desc, color, example) in enumerate(levels):
    ty = 1.45 + i * 1.2
    add_rect(s, lx, ty, 10.0, 0.85, fill=WHITE, line=color, line_w=Pt(2))
    add_rect(s, lx, ty, 1.8, 0.85, fill=color)
    add_text(s, level, lx+0.05, ty+0.15, 1.7, 0.55, size=15, bold=True,
             color=WHITE, align=PP_ALIGN.CENTER)
    add_text(s, desc,    lx+1.95, ty+0.05, 3.8, 0.4,  size=11, bold=True, color=DARK)
    add_text(s, "e.g.  " + example, lx+1.95, ty+0.48, 7.8, 0.32, size=10, color=GREY)
    if i < 3:
        add_text(s, arrow, lx+4.5, ty+0.9, 1.0, 0.3, size=18, bold=True,
                 color=GREY, align=PP_ALIGN.CENTER)

add_rect(s, 0.4, 6.4, 12.5, 0.65, fill=RGBColor(0xEF, 0xF6, 0xFF), line=BLUE, line_w=Pt(1))
add_text(s, "Example:  EM Tower  →  Document Management (Module)  →  Upload (Feature)  →  upload_document (Action)",
         0.6, 6.47, 12.1, 0.5, size=11, bold=True, color=BLUE)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 6 — ROLES & PERMISSIONS
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Roles & Permission Mapping", "Each role is tower-scoped and carries a list of allow/deny actions")

add_text(s, "A Role defines WHAT a user can do inside one tower.", 0.4, 1.35, 12.5, 0.4,
         size=13, color=DARK)

headers = ["Role", "Tower", "Status", "Sample Permissions (Allow)", "Deny"]
col_w   = [2.2, 1.1, 1.1, 6.5, 1.8]
lx_start = 0.4
ty = 1.9
add_rect(s, lx_start, ty, sum(col_w)+0.05, 0.42, fill=NAVY)
cx = lx_start
for h, w in zip(headers, col_w):
    add_text(s, h, cx+0.08, ty+0.06, w-0.1, 0.3, size=10, bold=True,
             color=WHITE)
    cx += w

rows = [
    ("EM Viewer",    "EM",   "published", "view_document, download_document",                       "—"),
    ("EM Uploader",  "EM",   "published", "view_document, upload_document, classify_document",       "delete_document"),
    ("EM Manager",   "EM",   "approved",  "view_document, upload, classify, delete, manage_users",   "—"),
    ("Construct Creator","Construct","published","view_journey, create_journey, edit_journey, view_project", "delete_journey"),
    ("Construct Engr","Construct","approved","view_project, create_project, view_experiment, run_experiment","—"),
    ("IH Analyst",   "IH",   "published", "view_reports, export_data, create_dashboard",             "delete_dashboard"),
]

status_colors = {"published": GREEN, "approved": BLUE, "review": AMBER, "draft": GREY}

for r, (role, tower, status, perms, deny) in enumerate(rows):
    ty_r = ty + 0.42 + r * 0.52
    bg = WHITE if r % 2 == 0 else LIGHT
    add_rect(s, lx_start, ty_r, sum(col_w)+0.05, 0.5, fill=bg)
    vals = [role, tower, status, perms, deny]
    cx = lx_start
    for v, w in zip(vals, col_w):
        col = status_colors.get(v, DARK) if v == status else (RED if v != "—" and v == deny else GREY if v == deny else DARK)
        add_text(s, v, cx+0.08, ty_r+0.1, w-0.1, 0.32, size=9.5, color=col)
        cx += w

add_text(s, "Status workflow: Draft → Review → Approved → Published   (only Published roles are active)",
         0.4, 7.1, 12.5, 0.3, size=10, color=GREY)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 7 — ACCESS GROUPS (MULTI-ROLE)
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Access Groups — Multi-Role Model", "Key change: one group now carries multiple roles (union semantics)")

# Left — old model
add_rect(s, 0.4, 1.4, 5.8, 5.5, fill=WHITE, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
add_rect(s, 0.4, 1.4, 5.8, 0.45, fill=RED)
add_text(s, "❌  v1 — Single Role per Group", 0.55, 1.43, 5.5, 0.38, size=12, bold=True, color=WHITE)

add_text(s, "EM Operations Group", 0.6, 2.0, 5.4, 0.4, size=13, bold=True, color=DARK)
add_rect(s, 0.6, 2.5, 5.4, 0.5, fill=LIGHT)
add_text(s, "Role:  EM Viewer", 0.75, 2.57, 5.1, 0.36, size=11, color=GREY)
add_text(s, "→ Permissions:  view_document, download", 0.75, 3.15, 5.1, 0.4, size=11, color=GREY)
add_text(s, "Problem: To give upload access,\nadmins had to create a SECOND group\nor put all permissions into one bloated role.",
         0.6, 3.7, 5.4, 1.1, size=11, color=RED)

# Right — new model
add_rect(s, 6.9, 1.4, 6.0, 5.5, fill=WHITE, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
add_rect(s, 6.9, 1.4, 6.0, 0.45, fill=GREEN)
add_text(s, "✅  v2 — Multiple Roles per Group", 7.05, 1.43, 5.7, 0.38, size=12, bold=True, color=WHITE)

add_text(s, "EM Operations Group", 7.1, 2.0, 5.6, 0.4, size=13, bold=True, color=DARK)
for j, (role, perms, color) in enumerate([
    ("EM Viewer",   "view, download",              BLUE),
    ("EM Uploader", "upload, classify",             CYAN),
    ("EM Manager",  "delete, manage_users",         GREEN),
]):
    ty_j = 2.5 + j * 0.9
    add_rect(s, 7.1, ty_j, 5.6, 0.75, fill=LIGHT)
    add_rect(s, 7.1, ty_j, 0.08, 0.75, fill=color)
    add_text(s, role,  7.25, ty_j+0.05, 3.0, 0.32, size=10, bold=True, color=DARK)
    add_text(s, perms, 7.25, ty_j+0.4,  4.3, 0.28, size=9.5, color=GREY)

add_text(s, "Union:  view, download, upload, classify, delete, manage_users",
         7.1, 5.25, 5.6, 0.45, size=10, bold=True, color=GREEN)
add_text(s, "Benefit: Fine-grained role composition\nwithout role explosion or duplication.",
         7.1, 5.85, 5.6, 0.7, size=11, color=DARK)

add_text(s, "▶  All roles in a group must belong to the same tower.",
         0.4, 7.1, 12.5, 0.3, size=10, color=AMBER)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 8 — USER ASSIGNMENT & AD GATE
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "User Assignment & AD Group Gate", "Users get access through group membership — gated by Keycloak AD groups")

# Flow diagram (boxes + arrows)
steps = [
    (0.5,  2.8, "Keycloak\nAD Group",    NAVY,  "User authenticates\nAD groups returned\nin JWT token"),
    (3.3,  2.8, "AD Gate\nCheck",        BLUE,  "Does user have\ntower's AD group?\nIf NO → no access"),
    (6.1,  2.8, "Group\nAssignment",     CYAN,  "Admin assigns user\nto Access Group(s)\nwithin the tower"),
    (8.9,  2.8, "Role\nResolution",      GREEN, "All roles from all\nassigned groups\nare collected"),
    (11.0, 2.8, "Effective\nPermission", AMBER, "Union of all\nallow actions\nacross all roles"),
]

for i, (lx, ty, label, color, note) in enumerate(steps):
    w = 2.0
    add_rect(s, lx, ty, w, 1.2, fill=color)
    add_text(s, label, lx+0.08, ty+0.18, w-0.16, 0.85,
             size=12, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_text(s, note, lx, ty+1.35, w+0.1, 0.9, size=9, color=GREY, align=PP_ALIGN.CENTER)
    if i < len(steps) - 1:
        ax = lx + w + 0.05
        add_text(s, "→", ax+0.05, ty+0.4, 0.5, 0.4, size=20, bold=True,
                 color=GREY, align=PP_ALIGN.CENTER)

# Example user row
add_rect(s, 0.4, 5.5, 12.5, 1.6, fill=WHITE, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
add_text(s, "Example: Sarah Chen", 0.6, 5.58, 4.0, 0.4, size=13, bold=True, color=DARK)
add_text(s, "AD Groups:   RAI-EM-Users  ·  RAI-Construct-Users  ·  RAI-MP-Users",
         0.6, 6.0, 7.0, 0.35, size=11, color=DARK)
add_text(s, "Group Assignments:   EM Viewers  ·  EM Ops Team  ·  Construct PO Team",
         0.6, 6.38, 9.0, 0.35, size=11, color=DARK)
add_text(s, "Marketplace group (if any) → blocked (no RAI-MP-Users AD group)",
         0.6, 6.75, 9.0, 0.3, size=10, color=RED)
add_text(s, "Effective:  EM permissions (union of Viewer + Ops) + Construct PO permissions",
         0.6, 7.08, 11.5, 0.3, size=10, bold=True, color=GREEN)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 9 — EFFECTIVE PERMISSION ALGORITHM
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Effective Permission Resolution", "Step-by-step algorithm (how the UI and API compute what a user can do)")

algo = [
    ("1", "Collect towers",       "Find all towers where the user has at least one group assignment",           BLUE),
    ("2", "AD gate check",        "For each tower: verify user has the tower's Keycloak AD group in their JWT", AMBER),
    ("3", "Collect group IDs",    "For each passing tower: collect all group IDs the user belongs to",          CYAN),
    ("4", "Collect role IDs",     "From each group: collect all role IDs (via group_roles join table)",         GREEN),
    ("5", "Union allow actions",  "For each role: collect all actions with effect = 'allow'  →  take the SET UNION", GREEN),
    ("6", "Apply role-level deny","A 'deny' within a role suppresses that action from THAT role only",         AMBER),
    ("7", "Result",               "The union of all allowed actions (minus same-role denies) = effective permissions", BLUE),
]

for i, (num, title, body, color) in enumerate(algo):
    ty_i = 1.45 + i * 0.75
    add_rect(s, 0.4, ty_i, 12.5, 0.68, fill=WHITE, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
    add_rect(s, 0.4, ty_i, 0.5, 0.68, fill=color)
    add_text(s, num, 0.42, ty_i+0.1, 0.46, 0.48,
             size=16, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_text(s, title, 1.05, ty_i+0.06, 3.0, 0.35, size=12, bold=True, color=DARK)
    add_text(s, body,  4.2,  ty_i+0.1, 8.5, 0.5, size=10.5, color=GREY)

add_text(s, "Key: A deny in Role A does NOT block an allow from Role B — union always wins across roles.",
         0.4, 6.85, 12.5, 0.35, size=11, bold=True, color=RED)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 10 — APPROVAL WORKFLOW
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Approval Workflow — 4-Stage Governance",
            "All RBAC changes (roles, groups, user assignments) require approval before going live")

stages = [
    ("Draft",     GREY,  "Admin creates or edits\na role / group / assignment.\nNot yet active."),
    ("Review",    AMBER, "Submitted for peer review.\nReviewer can approve\nor send back."),
    ("Approved",  BLUE,  "Approved by reviewer.\nAwaiting final\npublish action."),
    ("Published", GREEN, "Live and enforced.\nEffective permissions\nnow active for users."),
]

for i, (stage, color, note) in enumerate(stages):
    lx = 0.5 + i * 3.1
    add_rect(s, lx, 1.6, 2.8, 1.2, fill=color)
    add_text(s, stage, lx+0.1, 1.72, 2.6, 0.6,
             size=20, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_text(s, note, lx+0.1, 2.9, 2.8, 1.0, size=10, color=GREY, align=PP_ALIGN.CENTER)
    if i < 3:
        add_text(s, "→", lx+2.85, 1.95, 0.35, 0.5, size=22, bold=True,
                 color=GREY, align=PP_ALIGN.CENTER)

# Who can do what table
add_rect(s, 0.4, 4.2, 12.5, 0.42, fill=NAVY)
for j, h in enumerate(["Stage", "Who Acts", "What They Do", "Can Revert?"]):
    lx_h = 0.5 + j * 3.1
    add_text(s, h, lx_h, 4.24, 3.0, 0.34, size=10, bold=True, color=WHITE)

rows_wf = [
    ("Draft",     "Group Admin",   "Create / edit role, group, or assignment",    "Yes — delete draft"),
    ("Review",    "Peer Reviewer", "Inspect changes and approve or reject",        "Yes — send back to Draft"),
    ("Approved",  "Senior Admin",  "Final check then publish to production",       "Yes — revert to Review"),
    ("Published", "System",        "Permissions enforced in runtime engine",       "Yes — publish a new Draft"),
]
for r, row in enumerate(rows_wf):
    ty_r = 4.62 + r * 0.56
    bg = WHITE if r % 2 == 0 else LIGHT
    add_rect(s, 0.4, ty_r, 12.5, 0.54, fill=bg)
    for j, cell in enumerate(row):
        lx_c = 0.5 + j * 3.1
        color_c = [GREY, BLUE, DARK, AMBER][j]
        add_text(s, cell, lx_c, ty_r+0.1, 3.0, 0.35, size=10, color=color_c)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 11 — DATABASE SCHEMA
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Database Schema", "Key tables — PostgreSQL")

tables = [
    ("cp_towers",                BLUE,  "id, code, name, ad_group, status"),
    ("cp_tower_modules",         CYAN,  "id, tower_id, code, name"),
    ("cp_module_features",       CYAN,  "id, module_id, code, name"),
    ("cp_feature_actions",       CYAN,  "id, feature_id, code, name"),
    ("cp_roles",                 BLUE,  "id, tower_id, name, status, version"),
    ("cp_role_permissions",      GREEN, "role_id, action_id, effect (allow|deny)"),
    ("cp_access_groups",         AMBER, "id, tower_id, name, status  [NO role_id — removed in v2]"),
    ("cp_group_roles  ★ NEW",    RED,   "group_id, role_id  — join table replacing single role_id"),
    ("cp_user_group_assignments",GREEN, "user_id, group_id, assigned_at"),
    ("cp_workflow_items",        GREY,  "id, entity_type, entity_id, status, submitted_by"),
]

col_labels = ["Table", "Key Columns"]
add_rect(s, 0.4, 1.4, 12.5, 0.4, fill=NAVY)
add_text(s, "Table", 0.55, 1.44, 4.0, 0.3, size=10, bold=True, color=WHITE)
add_text(s, "Key Columns / Notes", 4.7, 1.44, 8.0, 0.3, size=10, bold=True, color=WHITE)

for r, (table, color, cols) in enumerate(tables):
    ty_r = 1.8 + r * 0.52
    bg = WHITE if r % 2 == 0 else LIGHT
    add_rect(s, 0.4, ty_r, 12.5, 0.5, fill=bg)
    add_rect(s, 0.4, ty_r, 0.08, 0.5, fill=color)
    add_text(s, table, 0.6, ty_r+0.1, 4.0, 0.32, size=10, bold=True, color=DARK)
    add_text(s, cols,  4.7, ty_r+0.1, 8.0, 0.32, size=9.5, color=GREY)

add_text(s, "★  cp_group_roles replaces the old role_id FK on cp_access_groups.  Migration: backfill join table then DROP COLUMN role_id.",
         0.4, 7.1, 12.5, 0.3, size=10, bold=True, color=RED)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 12 — ADMIN UI SCREENS
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, LIGHT)
header_band(s, "Admin UI — 7 Screens Built", "All screens are live inside Control Plane → Admin module")

screens = [
    ("1", "Tower Registry",       BLUE,  "View all towers, AD group mapping, active/inactive status"),
    ("2", "Feature Registry",     CYAN,  "Browse modules, features, and atomic actions per tower"),
    ("3", "Role Management",      GREEN, "Create/edit roles, view workflow status, permission preview"),
    ("4", "Permission Mapping",   AMBER, "Matrix view: role × action with allow/deny per module"),
    ("5", "Group Management",     BLUE,  "Create groups, assign multiple roles, see effective permissions"),
    ("6", "User Assignment",      CYAN,  "View users, AD groups, assigned groups, effective access"),
    ("7", "Approval Workflow",    GREEN, "Review queue, approve/reject/publish changes"),
]

for i, (num, title, color, desc) in enumerate(screens):
    row = i % 4
    col = i // 4
    lx = 0.4 + col * 6.45
    ty = 1.45 + row * 1.35
    add_rect(s, lx, ty, 6.1, 1.2, fill=WHITE, line=RGBColor(0xE2, 0xE8, 0xF0), line_w=Pt(1))
    add_rect(s, lx, ty, 0.55, 1.2, fill=color)
    add_text(s, num, lx+0.02, ty+0.3, 0.5, 0.55,
             size=18, bold=True, color=WHITE, align=PP_ALIGN.CENTER)
    add_text(s, title, lx+0.68, ty+0.1, 5.2, 0.45, size=13, bold=True, color=DARK)
    add_text(s, desc,  lx+0.68, ty+0.6, 5.2, 0.5,  size=10, color=GREY)

# ══════════════════════════════════════════════════════════════════════════════
# SLIDE 13 — SUMMARY / NEXT STEPS
# ══════════════════════════════════════════════════════════════════════════════
s = prs.slides.add_slide(BLANK)
slide_bg(s, NAVY)
add_rect(s, 0, 0, 0.1, 7.5, fill=BLUE)

add_text(s, "Summary & Next Steps", 0.5, 0.5, 12.0, 0.8,
         size=30, bold=True, color=WHITE)
add_rect(s, 0.5, 1.25, 11.8, 0.04, fill=BLUE)

done = [
    "✅  4-tower RBAC model with AD group gate",
    "✅  Tower → Module → Feature → Action permission hierarchy",
    "✅  Multi-role groups with union semantics (cp_group_roles join table)",
    "✅  4-stage approval workflow (Draft → Review → Approved → Published)",
    "✅  7 Admin UI screens built and wired to mock data",
    "✅  DB schema documented (Control-Plane-RBAC-Schema.md)",
]

next_steps = [
    "🔲  Connect Admin UI to real backend APIs",
    "🔲  Wire Keycloak JWT AD group claims to permission engine",
    "🔲  Implement runtime permission evaluation middleware (OPA or custom)",
    "🔲  Run db migration: backfill cp_group_roles, drop old role_id column",
    "🔲  UAT with business owners per tower",
]

add_text(s, "Completed", 0.5, 1.45, 6.0, 0.4, size=13, bold=True, color=GREEN)
for i, item in enumerate(done):
    add_text(s, item, 0.5, 1.9 + i * 0.72, 6.0, 0.6, size=11, color=WHITE)

add_text(s, "Next Steps", 7.0, 1.45, 5.8, 0.4, size=13, bold=True, color=AMBER)
for i, item in enumerate(next_steps):
    add_text(s, item, 7.0, 1.9 + i * 0.72, 5.8, 0.6, size=11, color=RGBColor(0xCB, 0xD5, 0xE1))

add_text(s, "RAI Platform  ·  Control Plane RBAC  ·  July 2026",
         0.5, 7.1, 12.0, 0.35, size=11, color=RGBColor(0x64, 0x74, 0x8B))

# ── Save ──────────────────────────────────────────────────────────────────────
OUT = "/Users/c.sinha/Documents/RAI/UI/docs/specs/Control-Plane-RBAC.pptx"
prs.save(OUT)
print(f"Saved: {OUT}")
