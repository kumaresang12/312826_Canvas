# Welcome to the Canvas Module of ReInvention.AI Platform

ReInvention.AI Canvas is an enterprise-grade hybrid authoring workspace delivered as:
•	A web application for broad enterprise usability
•	A VSCode-fork desktop client for advanced authoring, performance, developer-centric workflows, and local caching
•	A Canvas backend implementing BFF + core services to centralize policy enforcement, tenancy, residency, audit, collaboration, exports, and LLM-safe actions
Canvas is a standalone product: it can be sold and supported independently, and optionally composes into the broader ReInvention.AI platform via integration packs (Hub runs, Tools artifact viewing, Marketplace assets).

## Repository Overview
This repository is structured to ensure seamless navigation and quick access to relevant production code. It is maintained with a focus on clarity, organization, and adherence to best practices.

### Key Features:
- **Source Code Only**: This repository is dedicated to source code. Please refrain from committing any artifacts.
- **Branching Strategy**: We follow a structured branching model with the following branches ([DevOps principles](https://acn-reinvention-ai.atlassian.net/wiki/spaces/RIAI/pages/51183640/DevOps+principles)):
  - `dev`: For ongoing development.
  - `release`: For preparing production-ready releases.
  - `main`: The stable branch for production.
  - Additional version-related branches may be introduced post-General Availability (GA).
- **Code Ownership**: The `CODEOWNERS` file defines the responsible individuals or teams for maintaining the repository and ensuring compliance with established rules.
- **Dynamic Application Scans**: Bruno collections are maintained in a dedicated folder to support dynamic application scanning needs.

## Development Guidelines
- Always adhere to the [DevOps principles of the ReInvention.AI platform](DevOps principles - Reinvention_AI - Confluence).
- Ensure that the repository remains clean and organized for efficient collaboration.
- Utilize templates and actions from the following resources:
  - [Architecture Blueprints](https://github.com/Accenture-NEU/312826_architecture_blueprints)
  - [CI/CD Actions](https://github.com/Accenture-NEU/312826_ci-cd)

## Continuous Integration (CI) Pipeline
As a contributor, you are responsible for the CI pipeline. Ensure that all changes are matching the guidelines in each static branch. Inform the `neu.riai.devops` team about any newly added artifacts that require deployment pipelines into environments.

---

Thank you for contributing to the Canvas Module! Together, we can build innovative solutions that drive the future of technology.