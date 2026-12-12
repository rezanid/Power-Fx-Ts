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
cases from the original probes remain explicitly `unsupported` rather than being counted as passes;
the two review cases for `Table(FirstError)` and `With(FirstError, ...)` are unsupported as well.
The exact boundary is documented in [ADR 0024](../adr/0024-iferror.md).

## Reference replay

The 60 original pre-implementation C# probes, three supplemental runtime-message probes, and seven
independent-review C# probes are covered in both profiles. The five non-sealed review rows replay
against C# static type and value; the two sealed `AddColumns` cases preserve the milestone's
explicitly unsupported outcome, with their upstream diagnostics retained in the reference TSVs.
All five sealed-system transformation cases are asserted as unsupported; all other reference rows
match static type, result and diagnostics.
The review fixes preserve Error identity through `Table` and `With`, match Power overflow/NaN/
divide-by-zero messages and empty-record unions, and check cancellation per reified error. Final
compatibility verdicts have no transitions against reviewed head
`e6479e50545148c01b88770689e836488580b4a5` (14,959 float and 16,173 decimal cases); baseline-to-final
transitions remain unchanged at 81 and 95 `unsupported` → `pass`, with zero pass-to-non-pass
regressions. See
[`iferror-probes`](iferror-probes/README.md) and
[`packages/engine/test/iferror.test.ts`](../../packages/engine/test/iferror.test.ts).

The two reverse-order empty-record probes were captured from the pinned C# reference before the
fix and replayed in both profiles. The sealed Error type is the static result in both cases; selecting
`{}` yields all five fields Blank, while selecting `e` yields Kind 13 and
`Invalid operation: division by zero.`.
