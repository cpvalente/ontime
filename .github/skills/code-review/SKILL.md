---
name: code-review
description: Review Ontime changes for concrete correctness, architecture, testing, routing, security, and maintenance issues. For GitHub Copilot review.
---

# Review Ontime changes

Find real defects, not style or speculation. Approve when nothing important is left.

Read the diff, the PR description, the tests and the code around them. [AGENTS.md](../../../AGENTS.md) has the conventions and lists the guides: load only the ones the change touches, and check them before you cite a convention.

Report only what the diff causes or makes worse. For each finding give the lines, what goes wrong and when, and the smallest fix. Put the most serious first:

- **P0:** data loss, a vulnerability or a broken app.
- **P1:** a likely failure, or a regression in a supported deployment.
- **P2:** a real edge case, a missing test for a business rule, or a maintenance risk.
- **P3:** a small local improvement.
