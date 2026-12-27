# Current milestone: Round-family overload classification

Owner-approved from baseline `f527712a437c61e34ce94635745bafc254e88314` after PR #31 merged.
Implementation is complete on `round-overload-classification`; draft PR #32 is open. The exact function set is
`Round`, `RoundDown`, and `RoundUp`; pinned reference probes for both numeric profiles were
committed before implementation in `7b883d2`, `5446f9d`, `06ca4ed`, and `d171085`. See the probe evidence in
[`round-overload-probes.md`](../research/round-overload-probes.md) and the before/after report in
[`round-overload-before-after.md`](../research/round-overload-before-after.md).

Valid one-column table overloads must remain explicitly unsupported at evaluation while preserving
the reference static result type. Invalid arity and argument/table schemas must retain upstream
diagnostics. Scalar evaluation remains unchanged; no table evaluator or other math function is
authorized. `Sum()` validation and interpolation parsing remain separate, unapproved work.

The nested diagnostic recovery review finding is addressed: invalid Round-family table calls retain
their recovered scalar type inside `If`, matching all three pinned diagnostics without an extra
`If` diagnostic; a real outer result mismatch remains. Strict diagnostics include severity, spans,
messages, order, and absence of extras. Local required checks and both-profile per-case baseline
comparisons pass. Verify CI on PR #32's exact final head, then stop for separate independent review.
Do not merge or start another milestone.
