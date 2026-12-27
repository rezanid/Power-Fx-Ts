# Round-family table-overload classification: before/after

Baseline: `f527712a437c61e34ce94635745bafc254e88314` (PR #31 merge). Upstream:
`df4ceba5e08220db670c25afead342ce699c50b5`; PowerFxV1, en-US, UTC.

The implementation scope is exactly `Round`, `RoundDown`, and `RoundUp`. Before the change, the
binder marked any call with a Table argument unsupported before validating its arguments. The
candidate checks scalar coercibility and one-column numeric table schemas first, then keeps valid
table overload evaluation unsupported and returns the pinned `Table{Value:...}` static type.
Scalar calls and all other functions are unchanged.

Both profiles replay 93 pre-implementation/reference-backed expressions from
[`round-overload-probes.md`](round-overload-probes.md). These include the audit case
`Round([1.2], {a:1})`, valid table counterparts, wrong scalar and table types, Blank/Error operands,
and nested/mixed errors. The audit case now reports the upstream invalid-function-arguments,
Table, and Record diagnostics; valid table overloads remain unsupported at evaluation with their
reference return type.

| Profile      | Applicable cases | Baseline pass / fail / skip / unsupported | Candidate pass / fail / skip / unsupported | Verdict transitions |
| ------------ | ---------------: | ----------------------------------------- | ------------------------------------------ | ------------------- |
| `v1-float`   |           14,959 | 2,950 / 1 / 46 / 11,962                   | 2,950 / 1 / 46 / 11,962                    | 0                   |
| `v1-decimal` |           16,173 | 3,563 / 1 / 56 / 12,553                   | 3,563 / 1 / 56 / 12,553                    | 0                   |

Per-case TSVs were compared against the exact merged baseline, with identical case sets and zero
pass-to-non-pass regressions in both profiles. The exact audit formula is not part of the standard
compatibility corpus, so its corrective classification is evidenced by the dedicated probes rather
than a corpus verdict transition. The existing failure at
`Text_ExcelCompat_PowerFxV1Compat.txt:13` is unchanged.

Verification on the candidate: `pnpm build`, `pnpm test` (2,766 tests), `pnpm lint`,
`pnpm format:check`, and both compatibility profiles passed with the unchanged known failure.
All 93 reference rows regenerate exactly in both profiles. Reference commands and source rules are
recorded in [`round-overload-probes.md`](round-overload-probes.md).
