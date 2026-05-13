# Business Semantics

Generated at: 2026-05-13T09:03:05.991Z

- **System Purpose:** A collaborative content and workflow management platform that enables users to create, organize, and manage canvas-based projects with node-level editing, while providing role-based access control, audit tracking, and content moderation capabilities.

## Business Capabilities By Domain

### Item 1

- **Domain:** Analytics & Administration

#### Capabilities

- Review operational reports
- View analytics dashboard

### Item 2

- **Domain:** Content Management

#### Capabilities

- Add to cart
- Ask question
- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tasks
- Browse team members
- Browse templates
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Delete canva
- Delete connection
- Delete node
- Delete template
- Download files
- Manage bookings
- Manage media library
- Publish blog post
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update read
- Update rename
- Update task
- Update unread
- Upload files
- View agent details
- View archived details
- View audit event details
- View blog post details
- View calendar
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View order history
- View product details
- View question details
- View summary details
- View visualization details
- Write answer

### Item 3

- **Domain:** Content Organization

#### Capabilities

- Browse tags
- Browse topics
- Filter by tags
- Search content

### Item 4

- **Domain:** Governance & Administration

#### Capabilities

- Approve content
- Assign roles and permissions
- Create and assign tasks
- Manage teams or groups
- Manage users
- Reject flagged items
- Review moderation queue
- Track workflow status
- View task board

### Item 5

- **Domain:** Notifications & Preferences

#### Capabilities

- Mark notifications as read
- Real-time messaging
- Send message
- Update notification preferences
- View conversations
- View notifications

### Item 6

- **Domain:** User & Access

#### Capabilities

- Log in
- Manage sessions
- Register account
- Reset password

## Business Capabilities

- Add to cart
- Approve content
- Ask question
- Assign roles and permissions
- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Delete canva
- Delete connection
- Delete node
- Delete template
- Download files
- Filter by tags
- Log in
- Manage bookings
- Manage media library
- Manage sessions
- Manage teams or groups
- Manage users
- Mark notifications as read
- Publish blog post
- Real-time messaging
- Register account
- Reject flagged items
- Reset password
- Review moderation queue
- Review operational reports
- Search content
- Send message
- Track workflow status
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update notification preferences
- Update read
- Update rename
- Update task
- Update unread
- Upload files
- View agent details
- View analytics dashboard
- View archived details
- View audit event details
- View blog post details
- View calendar
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View conversations
- View draft details
- View event details
- View history details
- View notifications
- View order history
- View product details
- View question details
- View summary details
- View task board
- View visualization details
- Write answer

## Process Candidates

- Answer discovery and contribution
- Authentication
- Content authoring and publishing
- Content categorization and browsing
- Content creation and discovery
- Content discovery and exploration
- Content governance and approval
- Content lifecycle management
- Content publication workflow
- Moderation review and resolution
- Notification read status management
- Notification review
- Operational analytics and reporting
- Password recovery
- Question and answer discovery
- Search and discovery
- User administration
- User onboarding

## Actor Mapping

### Item 1

- **Actor:** Guest user

#### Capabilities

- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Filter by tags
- Log in
- Register account
- Reset password
- Search content
- View agent details
- View archived details
- View audit event details
- View blog post details
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View product details
- View question details
- View summary details
- View visualization details

- **Confidence:** high

#### Evidence

- code signal: web/src/pages/authlogoutpage.tsx
- runtime flow: detail view flow user navigates to resource detail page
- runtime flow: login flow user submits login form
- runtime flow: moderation / review flow moderator reviews or actions a report or content item
- runtime flow: search flow user types query and triggers search

### Item 2

- **Actor:** Authenticated user

#### Capabilities

- Ask question
- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Delete canva
- Delete connection
- Delete node
- Delete template
- Filter by tags
- Mark notifications as read
- Publish blog post
- Search content
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update notification preferences
- Update read
- Update rename
- Update task
- Update unread
- Upload files
- View notifications
- View task board
- Write answer

- **Confidence:** high

#### Evidence

- code signal: web/src/types/notifications.ts
- code signal: web/src/utils/deletionworkflow.ts
- code signal: web/tests/stores/usetabcontentstore.test.ts
- runtime flow: login flow user submits login form
- runtime flow: notifications flow component loads or user marks notification as read

### Item 3

- **Actor:** Moderator

#### Capabilities

- Approve content
- Reject flagged items
- Review moderation queue

- **Confidence:** high

#### Evidence

- code signal: web/src/pages/earlypreview.constants.ts
- code signal: web/src/pages/earlypreviewpage.tsx
- code signal: web/src/stores/supportvideopreviewstore.ts
- runtime flow: moderation / review flow moderator reviews or actions a report or content item

### Item 4

- **Actor:** Admin

#### Capabilities

- Approve content
- Assign roles and permissions
- Manage teams or groups
- Manage users
- Reject flagged items
- Review moderation queue
- Review operational reports
- View analytics dashboard

- **Confidence:** high

#### Evidence

- code signal: web/postcss.config.js
- code signal: web/tailwind.config.js
- code signal: web/vite.config.ts
- code signal: web/vitest.config.ts

### Item 5

- **Actor:** Customer

#### Capabilities

- Browse agent selection policies
- Browse alls
- Browse answers
- Browse archiveds
- Browse assets
- Browse assignees
- Browse blog posts
- Browse clients
- Browse contents
- Browse contexts
- Browse dbs
- Browse events
- Browse favorites
- Browse filters
- Browse get marketplace agents
- Browse get tools lists
- Browse ih models
- Browse industries
- Browse keycloak users
- Browse models
- Browse notifications
- Browse presigned urls
- Browse products
- Browse questions
- Browse readys
- Browse requests
- Browse roles
- Browse tags
- Browse tasks
- Browse team members
- Browse templates
- Browse topics
- Browse trees
- Browse types
- Browse unread counts
- Browse v1s
- Checkout and pay
- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- View agent details
- View archived details
- View audit event details
- View blog post details
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View product details
- View question details
- View summary details
- View visualization details

- **Confidence:** low

#### Evidence

- code signal: customer/buyer role found in codebase

### Item 6

- **Actor:** Support Agent

#### Capabilities

- Create and assign tasks
- Create canva
- Create chat
- Create connection
- Create context
- Create create
- Create custom
- Create draft
- Create favorite
- Create generate ppt
- Create invoke
- Create mark all read
- Create node
- Create notification
- Create or edit blog post
- Create request
- Create restore
- Create save
- Create schedule or appointment
- Create stream
- Create task
- Create upload
- Create v1
- Update canva
- Update context
- Update draft
- Update edit
- Update node
- Update notification preferences
- Update read
- Update rename
- Update task
- Update unread
- View agent details
- View archived details
- View audit event details
- View blog post details
- View canva details
- View canvas?page=${page}&page size=${pageSize} details
- View context details
- View draft details
- View event details
- View history details
- View product details
- View question details
- View summary details
- View visualization details

- **Confidence:** low

#### Evidence

- code signal: support/helpdesk role found in codebase

### Item 7

- **Actor:** Manager

#### Capabilities

- Approve content
- Assign roles and permissions
- Browse assignees
- Create and assign tasks
- Manage bookings
- Manage media library
- Manage sessions
- Manage teams or groups
- Manage users
- View analytics dashboard

- **Confidence:** low

#### Evidence

- code signal: manager/supervisor role found in codebase

## Business Rule Interpretations

- Certain routes appear restricted to authenticated users.
- Content entities follow explicit multi-state authoring and publication lifecycle.
- Content likely follows draft-to-published lifecycle states.
- Content moderation follows clear pending-to-resolved decision workflows.
- Flagged or reported items likely move through pending-to-resolved review states.
- Moderation and administration operations appear role-protected.
- Notifications support read/unread state tracking and user preference management.
- Notifications track read/unread state with optional lifecycle.
- Primary domain entities appear to follow explicit multi-state lifecycle transitions.
- Session state distinguishes authenticated and unauthenticated user access.
- Users likely can edit or modify their own contributions.
- Users likely control personal settings and preferences within authenticated areas.

## Missing Or Weak Areas

### Item 1

- **Issue:** 7 flow(s) use inferred entry mapping (not directly route-confirmed).

- **Why It Matters:** Business capabilities tied to those flows may describe the right intent but wrong page context.

#### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Suggested Next Refinement:** Inspect route configuration and verify route-to-page mappings for those flows.

### Item 2

- **Issue:** 7 flow(s) have partial service-method evidence.

- **Why It Matters:** Capabilities for those flows are inferred from naming and flow intent, not full method-level confirmation.

#### Affected Flows

- Login flow
- Notifications flow
- Search flow
- Detail View flow
- Moderation / Review flow
- List / Feed flow

- **Suggested Next Refinement:** Inspect page component submit handlers and service methods to confirm business action boundaries.

### Item 3

- **Issue:** 92 capability(ies) inferred with medium confidence from naming and structure evidence.

- **Why It Matters:** Product-level interpretation may be directionally correct but not fully explicit in source behavior.

#### Affected Flows

- Reset password
- Browse answers
- Write answer
- Publish blog post

- **Suggested Next Refinement:** Review domain service method names and route labels for explicit business vocabulary.

## Confidence Notes

- 119 business capabilities identified across 6 domains.
- 26 capabilities are strongly supported by runtime flow or route evidence.
- 92 capabilities are medium-confidence inferences from static structure and naming.
- 13 specific business domain(s) detected in repository structure.
- 7 runtime flow(s) were translated into process-level semantics.

## Llm Refined Capabilities

- Create and manage canvas projects
- Organize content through node-based structures
- Duplicate and version canvas designs
- Manage user roles and permissions
- Track audit events and system changes
- Authenticate users via Keycloak integration
- Moderate and review content
- Browse and search assets and contexts
- Manage attachments and metadata
- Handle batch operations on canvas items

- **Primary Domain:** Content Management & Collaboration Platform

## Llm Actor Mapping

### Item 1

- **Actor:** Guest User

- **Intent:** Explore platform capabilities and content without commitment or authentication

#### Capabilities

- Browse and search assets and contexts
- Browse agent selection policies

### Item 2

- **Actor:** Authenticated User

- **Intent:** Create, organize, and manage personal canvas projects with full editing capabilities

#### Capabilities

- Create and manage canvas projects
- Organize content through node-based structures
- Duplicate and version canvas designs
- Manage attachments and metadata
- Browse and search assets and contexts
- Handle batch operations on canvas items

### Item 3

- **Actor:** Collaborator

- **Intent:** Contribute to shared canvas projects and access content based on assigned permissions

#### Capabilities

- Organize content through node-based structures
- Manage attachments and metadata
- Browse and search assets and contexts
- Handle batch operations on canvas items

### Item 4

- **Actor:** Content Moderator

- **Intent:** Review, approve, and enforce content quality standards across the platform

#### Capabilities

- Moderate and review content
- Approve content
- Reject flagged items
- Track audit events and system changes
- Browse and search assets and contexts

### Item 5

- **Actor:** Administrator

- **Intent:** Manage platform users, roles, permissions, and maintain system integrity

#### Capabilities

- Manage user roles and permissions
- Assign roles and permissions
- Manage teams or groups
- Manage users
- Track audit events and system changes
- Authenticate users via Keycloak integration

### Item 6

- **Actor:** Project Owner

- **Intent:** Create, control, and oversee canvas projects with full governance and sharing capabilities

#### Capabilities

- Create and manage canvas projects
- Organize content through node-based structures
- Duplicate and version canvas designs
- Manage user roles and permissions
- Manage attachments and metadata
- Browse and search assets and contexts
- Handle batch operations on canvas items

## Llm Business Rule Interpretations

### Item 1

- **Rule:** Authentication Required for Route Access

- **Interpretation:** Only users who have logged in and verified their identity can access the platform's features and content. Anonymous or unauthenticated visitors cannot view, create, or interact with any projects or data.

- **Impact:** Without this rule, the platform would be completely open to the public. Sensitive project data, user information, and collaborative work would be exposed to anyone with internet access. The platform would lose all ability to track who did what, making accountability impossible and creating serious security and privacy violations.

### Item 2

- **Rule:** Multi-State Content Lifecycle (Draft to Published)

- **Interpretation:** Content moves through defined stages: creators start with draft versions, make edits, and then formally publish content when ready. Published content is treated as official and stable, while drafts remain works-in-progress.

- **Impact:** Without this rule, every change would immediately be visible to all users, creating confusion about which version is current. Users couldn't safely experiment or prepare content before sharing. There would be no distinction between incomplete work and finished deliverables, making collaboration chaotic and reducing content quality.

### Item 3

- **Rule:** Content Moderation Workflow (Pending to Resolved)

- **Interpretation:** When content is flagged or reported as problematic, it enters a review queue in 'pending' status. Moderators examine it and make a decision (approve, reject, or request changes), moving it to 'resolved' status with a documented outcome.

- **Impact:** Without this rule, reported content would have no formal review process. Inappropriate, harmful, or policy-violating content could remain on the platform indefinitely. The platform would have no way to respond to user complaints or maintain community standards, leading to a degraded user experience and potential legal liability.

### Item 4

- **Rule:** Role-Based Access Control for Moderation and Administration

- **Interpretation:** Only users assigned specific roles (such as moderator or administrator) can perform sensitive operations like reviewing flagged content, managing user permissions, or enforcing policies. Regular users cannot access these functions regardless of their other permissions.

- **Impact:** Without this rule, any user could delete content, ban other users, or change platform settings. This would enable malicious users to sabotage the platform, delete others' work, or grant themselves unauthorized access. The platform would lose all governance and become unusable.
