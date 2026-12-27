# Current milestone: Round-family overload classification

Owner-approved from baseline `f527712a437c61e34ce94635745bafc254e88314` after PR #31 merged.
Implementation is underway on `round-overload-classification`. The exact function set is
`Round`, `RoundDown`, and `RoundUp`; pinned reference probes for both numeric profiles were
committed before implementation in `7b883d2`, `5446f9d`, `06ca4ed`, and `d171085`. See the probe evidence in
[`round-overload-probes.md`](../research/round-overload-probes.md) and the before/after report in
[`round-overload-before-after.md`](../research/round-overload-before-after.md).

Valid one-column table overloads must remain explicitly unsupported at evaluation while preserving
the reference static result type. Invalid arity and argument/table schemas must retain upstream
diagnostics. Scalar evaluation remains unchanged; no table evaluator or other math function is
authorized. `Sum()` validation and interpolation parsing remain separate, unapproved work.

Run all required checks and both-profile per-case baseline comparisons, refresh this status with the
draft PR and final-head CI result, then stop for separate independent review. Do not merge or start
another milestone.
