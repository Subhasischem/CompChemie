# Phase 2.1 — Mobile navigation and module discovery

## Verified findings
- Public membership navigation was hidden below 850px, removing links to sections.
- The workspace search indexed six cards; six additional study destinations were outside the directory.
- The Modules dialog omitted individual chemistry destinations and lacked explicit expanded/current state and same-page focus management.
- The public site redirects unauthenticated workspace visits to membership; existing authentication/authorization remains unchanged.

## Changes
- Retain public section navigation, minimum 44px guest and section targets, responsive guest actions, and a skip link.
- Consolidate twelve study destinations into one searchable directory. Search supports multiple terms, clear action, and a no-results status.
- Group seventeen navigation links, preserve the worksheet's own five controls, expose current location, restore focus on dialog close, and focus same-page targets.
- Retain existing brand and theme; update shared responsive styles and shell cache version to 2.1.0.
- Add isolated Chromium regression coverage at 320, 390, 768 and 1280 CSS pixels. Block external requests and mock authentication; capture synthetic screenshots at 390 and 1280. The browser workflow uses the audited pinned dependency setup from Phase 1.9.

## Release boundaries
This draft is based on main, independently of pending Phase 1 security PR #54. Reconcile overlapping browser workflow/cache changes before integrating. No production deployment, backend role or pricing changes. Browser tests are simulated viewport and mock-session checks, not physical-device, screen reader or authenticated production tests. Local browser executable was unavailable; GitHub Actions provides browser execution. Review screenshots and test a physical mobile device and assistive technology before release.
