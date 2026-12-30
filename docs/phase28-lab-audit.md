# Phase 2.8 — Virtual laboratory
Verified main ab8926953f05 source: six existing experiments, no equilibrium or organic-mechanism experiment. Ideal gas plot started at zero while clipping volume to 1 L. First-order kinetics only. Titration was strong monoprotic acid only; slider maximum did not cover every possible equivalence point. Cell diagram showed anode/cathode even for equal potentials. Molecular geometry lacked domain/lone-pair/polarity explanations and NH3 coordinates did not exactly match the representative angle. Charts had no data table; lab page claimed no account required despite membership gate.

## Changes and assumptions
- Shared deterministic model library; ideal gas plot starts at 1 L and selected-point marker; zero-, first-, second-order kinetics with correct rate-constant units and depletion guard.
- Strong and illustrative weak monoprotic acid titration with water equilibrium at 25 °C; weak acid charge balance solved numerically. Slider domain covers equivalence; samples include equivalence and half-equivalence. Ideal additive volumes, no activity corrections.
- Metal-ion concentration cells with Nernst correction at 25 °C using rounded existing standard potentials; same-potential cells have no anode/cathode direction. No real current or reaction-rate model.
- Molecular explorer: representative VSEPR angles, domains, central lone-pair count, polarity and introductory hybridisation notation; SF6 does not require d-orbital hybridisation. Schematic 3D projection, not measured structures, molecular orbitals or bond lengths.
- 118-element table retained; qualitative periodic-trend notes with exceptions and accessible selection state. Not a measured periodic-property dataset.
- New ideal fixed-volume A ⇌ B equilibrium experiment with conservation and Q/K direction, and conceptual SN1/SN2 staged pathways; no real experimental procedure or quantitative reaction simulation.
- Explicit range labels/value text, chart data tables, visible current point, reset, mobile sizing and keyboard focus. No new network calls, dependencies or student data collection. Existing membership gate retained.

## Verification/release
Numerical unit tests cover model references, limiting cases and conservation; synthetic mobile Chromium covers all eight experiments. Not an empirical laboratory validation, complete accessibility conformance certification, or a real lab safety protocol. Review with a chemistry teacher before release. Reconcile cache changes and UI with earlier standalone drafts; no merge, production deployment or database migration.
