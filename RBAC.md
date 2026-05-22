Here is the final behavior matrix based on the current implementation.

### 1) Sidebar (Projects list + context menu)

| Action | Owner | Editor | Member |
|---|---|---|---|
| Create New Chat | ✅ | ✅ | ✅ |
| Add to Favorites | ✅ | ✅ | ✅ |
| Rename project (sidebar menu) | ✅ | ✅ | ❌ |
| Archive project (sidebar menu) | ✅ | ❌ | ❌ |
| Restore archived project | ✅ | ❌ | ❌ |

---

### 2) Project Detail Page (header menu + edit mode)

| Action | Owner | Editor | Member |
|---|---|---|---|
| See 3-dots options menu | ✅ | ✅ | ❌ (hidden) |
| Enter Edit mode | ✅ | ✅ | ❌ |
| Archive from detail page | ✅ | ❌ | ❌ |
| Restore (when viewing archived project) | ✅ | ❌ | ❌ |

---

### 3) Project Cards page (Projects grid/cards)

| Action | Owner | Editor | Member |
|---|---|---|---|
| Open card / view details | ✅ | ✅ | ✅ |
| Edit option in card menu | ✅ | ✅ | ✅ |
| Archive option in card menu | ✅ | ❌ (disabled) | ❌ (disabled) |

Note:
- Card “Edit” is still visible for all roles, but Member cannot actually enter edit mode on Project Detail (menu hidden there).

---

### 4) Sessions (Project Detail → Chat Sessions tab)

| Behavior | Owner | Editor | Member |
|---|---|---|---|
| See chat sessions list | ✅ (currently filtered by ownership metadata if present) | ✅ (own sessions) | ✅ (own sessions) |
| Open visible session | ✅ | ✅ | ✅ |
| See non-openable sessions | ❌ (prevented) | ❌ | ❌ |

Important current state:
- To avoid broken opens, UI filters session list when ownership metadata is present.
- That means Owner may not see other users’ sessions in this tab when metadata is populated.

---

### 5) Team Members section (project edit/team management)

| Action | Owner | Editor | Member |
|---|---|---|---|
| View team members | ✅ | ✅ | ✅ |
| Add members | ✅ | ✅ | ❌ |
| Remove members | ✅ | ✅ | ❌ |
| Change other members’ role (Editor/Member) | ✅ | ✅ | ❌ |
| Change own role | ❌ | ❌ | ❌ |
| Change Owner row role | ❌ | ❌ | ❌ |

Specific editor rule now enforced:
- Editor can change others between Editor and Member.
- Editor cannot change their own role.

---

If you want, I can also give this as a compact “AC pass/fail” checklist format for sharing in UAT.

RBAC UAT Checklist (Owner / Editor / Member)

AC1. View project details  
- Owner: PASS  
- Editor: PASS  
- Member: PASS  

AC2. Edit project metadata (name/type/description/client/dates)  
- Owner: PASS  
- Editor: PASS  
- Member: PASS (blocked as expected)

AC3. Access to options menu on Project Detail (3-dots)  
- Owner: PASS (visible)  
- Editor: PASS (visible)  
- Member: PASS (hidden)

AC4. Archive project  
- Owner: PASS  
- Editor: PASS (blocked as expected)  
- Member: PASS (blocked as expected)

AC5. Restore archived project  
- Owner: PASS  
- Editor: PASS (blocked as expected)  
- Member: PASS (blocked as expected)

AC6. Sidebar project actions (Rename / Archive)  
- Owner: PASS (Rename + Archive allowed)  
- Editor: PASS (Rename allowed, Archive blocked)  
- Member: PASS (Rename blocked, Archive blocked)

AC7. Project cards (Archive action)  
- Owner: PASS  
- Editor: PASS (blocked as expected)  
- Member: PASS (blocked as expected)

AC8. Team member management: add/remove members  
- Owner: PASS  
- Editor: PASS  
- Member: PASS (blocked as expected)

AC9. Team member role updates (Editor/Member roles)  
- Owner: PASS (can change others)  
- Editor: PASS (can change others; cannot change self)  
- Member: PASS (blocked as expected)

AC10. Owner role immutability  
- Owner row role change: PASS (locked for all roles)

AC11. Backend role-change capability sync  
- Role change reflects RBAC capabilities correctly: PASS  
- Fix applied to deactivate stale assignments on role switch: PASS

AC12. Chat sessions in Project Detail  
- Broken non-openable session click experience removed: PASS  
- Current behavior: list is filtered to sessions that are openable (ownership metadata dependent): PASS (functional), confirm with product if Owner should see all sessions or only openable ones

If you want, I can convert this into a concise “Go/No-Go” release note block (2-3 lines) for Teams/Jira.