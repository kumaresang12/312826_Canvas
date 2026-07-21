# Template Listing API Contract for UI Integration

## Purpose
This document defines the integration contract for the template listing API:
- Endpoint: /v1/journeys/template
- Consumer: Prompt Library UI
- Goal: Ensure UI request params and backend filtering behavior are aligned

## API Calls from Web
The UI should call the endpoint with the following query patterns.

1. All view
- Request: /v1/journeys/template?page=1&page_size=50
- Meaning: No template_type filter

2. Journey + Template Library
- Request: /v1/journeys/template?page=1&page_size=50&template_type=journey

3. Journey + My Templates
- Request: /v1/journeys/template?page=1&page_size=50&template_type=journey&my_templates=true

4. Prompt
- Request: /v1/journeys/template?page=1&page_size=50&template_type=prompt

## DB Visibility Metrics (Observed Pattern)
Data in journey_template typically follows this pattern:

- journey templates:
  - visibility: public or private
  - status: published or pending_approval (and workflow-driven states)

- prompt templates:
  - visibility: mostly private
  - status: often null

Summary shape:
- template_type + visibility + status
- journey + public/private + published/pending_approval
- prompt + private + null

## API Integration Contract
The backend response scope should follow these rules.

1. Journey + Template Library
- Input: template_type=journey
- Output scope:
  - template_type=journey
  - visibility=public
  - status=published

2. Journey + My Templates
- Input: template_type=journey&my_templates=true
- Output scope:
  - template_type=journey
  - creator_id=requester (created_by me)
  - no visibility/status restriction

3. Prompt
- Input: template_type=prompt
- Output scope:
  - template_type=prompt
  - no public/published gating
  - if my_templates=true, restrict to creator_id=requester

4. All (No filters)
- Input: no template_type param
- Output scope (union):
  - all prompt templates
  - journey templates where visibility=public
  - journey templates where visibility=private and creator_id=requester

## Backend Logic Flow
Filtering should be applied in this order:

1. Base filter
- is_archived=false

2. Branch by template_type
- template_type=journey: apply Journey rules
- template_type=prompt: apply Prompt rules
- template_type omitted: apply All union rules

3. Branch by my_templates
- my_templates=true: creator-based scope
- my_templates=false: template-library scope

4. Apply optional filters if provided
- role
- industry
- buyer persona group and level filters
- description search

## Notes for UI Developers
- Do not send template_type=all. Use no template_type param for All view.
- Prompt data may be private/null-status by design; backend logic handles visibility semantics.
- Pagination must always send page and page_size.

## Example Mapping (Quick Reference)
- All -> No filters
- Journey + Template Library -> template_type=journey
- Journey + My Templates -> template_type=journey&my_templates=true
- Prompt -> template_type=prompt

Expected scopes:
- Journey + Template Library -> template_type=journey, visibility=public, status=published
- Journey + My Templates -> template_type=journey, created_by=me
- Prompt -> template_type=prompt
- All -> prompt + (journey public) + (journey private created_by=me)
