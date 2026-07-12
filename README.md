# GoRules Business Rules Application

This repository contains a simple business-rules application built with GoRules tooling.

## What is GoRules?

GoRules is an open-source Business Rules Management System (BRMS) designed to manage complex business decisions efficiently through a graph-and-node-based approach. It features a user-friendly interface and seamless integration capabilities, enabling both business analysts and developers to create, modify, and implement business logic quickly without deep-diving into the source code.

## Overview

The project is split into two independent modules:

- `frontend-editor`: visual decision modeling interface.
- `back-end`: rule execution service using Zen Engine.

This separation keeps rule authoring and rule execution decoupled.

## Repository Structure

```text
goRules/
  frontend-editor/
  back-end/
  README.md
```

## Documentation

For implementation details, setup steps, and development workflows, use the module-level documentation:

- Front-end docs: `goRules/frontend-editor/README.md`
- Back-end docs: `goRules/back-end/README.md`

## Typical Workflow

1. Create or update decision logic in the front-end editor.
2. Save/export decision files (`.json`).
3. Execute those rules from the back-end with input data.

## Notes

- Module-specific details are maintained in each module README to avoid duplicated documentation.
## Docker
- To launch the app with docker:
1. `docker compose build`
2. `docker compose up`
