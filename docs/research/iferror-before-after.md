# `IfError` compatibility evidence

Reference: Microsoft Power Fx `df4ceba5e08220db670c25afead342ce699c50b5`, `Features.PowerFxV1`,
en-US, UTC. Baseline: `26a5dbcbbac40d287b18a366e2abfa9d794b9327` (merged PR #28). Baseline per-case
TSVs were captured before implementation and retained in the session evidence directory; final
reports are `packages/test-suite/reports/v1-{float,decimal}.engine.md`.

PR #28 is confirmed merged. Its `build` check succeeded and main CI for the merge SHA succeeded in
[run 43715281804](https://github.com/rezanid/Power-Fx-Ts/actions/runs/43715281804). This is merge/CI
evidence only; it does not infer review approval.

## Profile totals

| Profile      | Baseline pass / fail / skip / unsupported | Final pass / fail / skip / unsupported | Pass-to-non-pass |
| ------------ | ----------------------------------------- | -------------------------------------- | ---------------: |
| `v1-float`   | 2869 / 1 / 46 / 12043                     | 2950 / 1 / 46 / 11962                  |                0 |
| `v1-decimal` | 3468 / 1 / 56 / 12648                     | 3563 / 1 / 56 / 12553                  |                0 |

Both reports have 22,047 corpus rows, with 7,088 float and 5,874 decimal rows not applicable to
their profile. The per-case comparisons use identical applicable case sets: 14,959 float and
16,173 decimal cases.

## Per-case transitions

There are 81 float and 95 decimal `unsupported` → `pass` transitions, with no pass-to-non-pass or
other verdict transitions. The 61 changes per profile in `IfError.txt` and `IfError_V1Compat.txt`
are the direct corpus gains. Other transitions occur in `Coalesce.txt`, `Error.txt`, `ErrorKinds.txt`,
`LazyEvaluation_ShortCircuit.txt`, `SQLCompiler.txt`, and `VoidToError_V1Compat.txt`; decimal also
has changes in `DecimalNonMathFuncs.txt`, `DecimalNonMathFuncs_DVDecimal.txt`, and
`DecimalOverflow.txt`. The complete changed-case list is
[`iferror-before-after.cases.tsv`](iferror-before-after.cases.tsv).

The existing failure `Text_ExcelCompat_PowerFxV1Compat.txt:13` remains `fail` in both profiles and
is unrelated to this milestone. The three sealed-system `AddColumns`/`RenameColumns` reference
cases remain explicitly `unsupported` rather than being counted as passes; their exact boundary is
documented in [ADR 0024](../adr/0024-iferror.md).

## Reference replay

The 60 original pre-implementation C# probes and three supplemental runtime-message probes replay
in both profiles. The three sealed-system transformation cases are asserted as unsupported; all
other reference rows match static type, result and diagnostics. See
[`iferror-probes`](iferror-probes/README.md) and
[`packages/engine/test/iferror.test.ts`](../../packages/engine/test/iferror.test.ts).
