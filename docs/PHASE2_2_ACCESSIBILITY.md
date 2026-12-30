# Phase 2.2 accessibility review

Independent draft from main; no production release. Based on WCAG 2.2 (https://www.w3.org/TR/WCAG22/), targeted criteria 1.3.1, 1.4.3, 1.4.11, 2.1.1, 2.4.3, 2.4.7, 4.1.2 and 4.1.3. Not a conformance certification.

Verified source findings:
- Shared yellow focus outline #e7b34e against white has 1.92:1 contrast; pale field borders #dce4ed against white 1.28:1. Dark field borders #344656 against #182532 1.60:1.
- All 118 periodic element buttons were in the sequential tab order. Element selection exposes atomic number and details, but no streamlined keyboard traversal.
- Range slider accessible labels included a changing displayed output. Chart canvases had a generic name; observations existed but no programmatically structured sampled values.
- Exam answer selection rebuilt the focus target and navigation rebuilt the palette. Current question was visually marked without aria-current; result and next question had no explicit focus destination.
- The image viewer had symbol-only zoom buttons and restored focus to the image instead of the button that opened it.

Remediation: theme-aware focus rings and field boundaries, forced-colors support, periodic atomic-number traversal (Left/Right/Home/End and Enter/Space), stable named sliders with unit-aware values, chart descriptions, expandable numeric tables for three plotted experiments, exam focus restoration and current step, named image viewer zoom controls and exact invoking-button focus restoration. Gas graph now begins at 1 L, matching the prior stated domain. Existing chemistry equations, access controls and scoring otherwise remain unchanged.

Tests: synthetic isolated Chromium with mocked sessions and two original synthetic question records; no real backend or student data. Verify keyboard focus, contrast thresholds in both themes, table values, exam scoring and viewer focus. Existing CI suites also run. Use the browser QA artifact to review the sample lab screenshot.

Remaining: actual screen-reader/mobile assistive technology, entire-site WCAG manual evaluation, language attribution, PDF accessibility, and publisher-image question transcription. Image zoom and alternative labels are not equivalent to accessible source text; do not claim image-only chemistry questions are screen-reader accessible. This branch is separate from PR #54 and #55; reconcile shared CSS/cache/workflow changes and run combined QA before release.
