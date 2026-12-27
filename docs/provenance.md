# Provenance register

Every file or test corpus derived from Microsoft Power Fx is recorded here.

**Pinned upstream commit:** `df4ceba5e08220db670c25afead342ce699c50b5` (2026-10-02)

No upstream code has been copied. Diagnostic message templates PFX2001–PFX2006 and PFX2024–PFX2028
reuse the English wording of upstream `src/strings/PowerFxResources.en-US.resx` (MIT, Copyright
Microsoft Corporation) so compile-error expectations match. PFX1014 and PFX2030 match pinned
reference diagnostics captured by the lexer-fidelity probes. The binder, evaluator and number
formatting are original,
informed by corpus behavior and `BaseRunner.cs`. The test-suite reader (`packages/test-suite/src/txt-format.ts`,
`profile.ts`, `runner.ts`) is an original implementation of the upstream `.txt` format and applicability
rules, informed by `TestRunner.cs` and `BaseRunner.cs`.

`docs/research/lexer-fidelity-probes/` contains pinned-reference hostless diagnostics for
Self/Parent token and identifier usage plus a compressed classification sweep of all BMP UTF-16
code units. The `identifier-char-probe` harness mode reflects the pinned `TexlLexer` start/part
methods; the observed category assignments depend on .NET 10.0.14 `CharUnicodeInfo`. The comparison
script records differences from the captured Node Unicode 15.1 property tables and verifies the
generated TypeScript range data against all reference code units. The generator and runtime
provenance are checked in alongside the table. The upstream source pin alone does not pin Unicode
data, so refreshing the table requires explicit review. No upstream code or test text is copied.

Authoring parameter names for `Round` and `IfError` in
`packages/core/src/functions/signature.ts` follow pinned `Texl/Builtins/Round.cs`,
`Texl/Builtins/IfError.cs`, and `src/strings/PowerFxResources.en-US.resx` (MIT,
Copyright Microsoft Corporation); the repeating structure follows `IfError.cs`.

`docs/research/scalar-text-probes/`, `packages/engine/test/fixtures/scalar-text-probe.*.tsv`, and
`docs/research/scalar-text-before-after.cases.tsv` contain reference probe or comparison data
generated from the pinned `Len.txt`, `Lower.txt`, and `Upper.txt` corpus and harness.
`docs/research/dropcolumns-probes/` and
`packages/engine/test/fixtures/dropcolumns-probe.*.tsv` contain reference-generated `DropColumns`
probes from the pinned PowerFxV1 implementation and expression corpus. No upstream implementation
code or test data is copied.
`packages/engine/test/fixtures/showcolumns-*.tsv` contains pre-implementation reference probes for
`ShowColumns`. The dedicated `showcolumns-probe` harness command records type-field order, direct
runtime field enumeration, serialized output, and diagnostics including warning severity.
`docs/research/renamecolumns-probes/` and `packages/engine/test/fixtures/renamecolumns-*.tsv`
contain pre-implementation probes for `RenameColumns`, including independently captured schema
order, runtime field enumeration, serialization, diagnostics, and the repeated-source runtime
exception deviation.
`docs/research/addcolumns-probes/` and `packages/engine/test/fixtures/addcolumns-*.tsv` contain
pre-implementation `AddColumns` probes, including original-row scope, aliases, outer-variable
shadowing, left-to-right additions, skipped Blank/Error rows, invalid dotted identifiers and
independently captured schema/runtime/serialization ordering.
`docs/research/table-selection-probes/` and
`packages/engine/test/fixtures/table-selection-{boundary,casts,probe,diagnostics,order}.*.tsv` contain
pre-implementation FirstN/Last/LastN probes. They separately capture formula results, diagnostics,
schema/runtime/serialized ordering, and direct unchecked Int32 casts with exact runtime metadata.
Overflow observations are runtime-dependent; the owner accepted explicit Float coercion, truncation,
Int32 saturation, then nonpositive counts to zero. This matches the measured .NET 10.0.14/macOS
Arm64 runtime, not every older runtime. No upstream implementation code is copied.
`docs/research/scalar-math-probes/` and `packages/engine/test/fixtures/scalar-math.*.tsv` contain
pre-implementation Abs/Int/Trunc probes generated on .NET 10.0.14/macOS Arm64. They record full scalar
signatures, explicit Float precision conversion, signed zero, Decimal extrema, Float scaling limits,
Blank/Error behavior and diagnostics. Trunc's pinned code explicitly clamps precision before casting;
it does not inherit table selection's unchecked overflow ambiguity. No upstream code is copied.
`packages/interpreter/src/functions/text-case-map.ts` is generated from installed .NET
`CultureInfo("en-US").TextInfo` behavior used by pinned `LibraryText.cs`; the harness verifies every
Unicode scalar before generation and when validating the committed snapshot. No upstream
implementation code or test data is copied. Exact commands, source paths, runtime provenance, and
the refresh caveat are recorded in `docs/research/scalar-text-probes/README.md`.

`docs/research/scalar-rounding-probes/` and `packages/engine/test/fixtures/scalar-rounding.*.tsv`
contain pre-implementation Round/RoundDown/RoundUp probes from pinned Core `Texl/Builtins/Round.cs`,
`MathFunction.cs`, interpreter `Functions/Library.cs` and `LibraryMath.cs`, and corpus `Round.txt`,
`RoundDown.txt`, `RoundUp.txt`, `DecimalMathFuncs*.txt`. They were generated on .NET 10.0.14/macOS
Arm64 and record Decimal intermediate rounding/underflow and overflow, Float epsilon/scaling order,
signed zero, precision clamping/coercion, diagnostics and paired RoundDown/Trunc observations.
No upstream implementation code or test data is copied.
`docs/research/iferror-probes/` contains 60 original pre-implementation formulas and outputs from
the pinned `IfError` binder/interpreter and `IfError.txt` / `IfError_V1Compat.txt` behavior. The
float and decimal captures use `PowerFxV1`, en-US, UTC, and .NET 10.0.14/macOS arm64; they record
return types, values, diagnostics, evaluation behavior, error-scope fields and the sealed-record
boundary. Three additional message probes and outputs were captured during implementation to
verify Boolean conversion, implicit numeric conversion and Decimal rounding overflow. No upstream
implementation code or test cases are copied.
`docs/research/iferror-before-after.cases.tsv` is a generated comparison of this project's verdicts
on the pinned corpus before and after the IfError implementation; it contains no upstream test text.
`docs/research/iferror-probes/iferror-review-inputs.txt` and
`iferror-review-v1-{float,decimal}.tsv` record independent-review probes captured from the pinned
reference before the corresponding implementation fixes.
`iferror-reverse-union-inputs.txt` and `iferror-reverse-union-v1-{float,decimal}.tsv` record the
two reverse-order empty-record IfError probes captured from the pinned reference before the fix.

| Our path                                                                                           | Upstream path                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Upstream commit                            | Reuse kind (algorithm / test / data) | Notes                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/research/powerfx-function-registry.tsv`                                                      | `src/libraries/Microsoft.PowerFx.Core/Texl/BuiltinFunctionsCore.cs`; `src/libraries/Microsoft.PowerFx.Core/Functions/TexlFunctionSet.cs`; `src/libraries/Microsoft.PowerFx.Core/Functions/TexlFunction.cs`                                                                                                                                                                                                                                                                                   | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Generated from the pinned assembly by the reference harness `registry` command; records function names, registry fields, implementation types and `OtherKnownFunctions`. No upstream code copied. |
| `docs/research/isempty-probes/`, `packages/engine/test/fixtures/isempty-probe.*.tsv`               | `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/IsEmpty.txt`; reference harness `probe`                                                                                                                                                                                                                                                                                                                                                                                   | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Reference-produced IsEmpty behavior probes and corpus cases; all-Blank table literal rows are excluded from required-pass fixtures                                                                |
| `docs/research/isblankorerror-probes/`, `packages/engine/test/fixtures/isblankorerror-probe.*.tsv` | `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/IsBlankOrError.txt`; reference harness `probe`                                                                                                                                                                                                                                                                                                                                                                            | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Reference-produced probes and corpus behavior; no upstream implementation code or test data copied                                                                                                |
| `docs/research/dropcolumns-probes/`, `packages/engine/test/fixtures/dropcolumns-probe.*.tsv`       | `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/ShowDropColumnsBase.cs`; `src/libraries/Microsoft.PowerFx.Interpreter/Functions/LibraryTable.cs`; `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/DropColumns_SupportColumnNamesAsIdentifiers.txt`                                                                                                                                                                                                                    | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Probes generated before implementation with the pinned reference harness; no upstream implementation code or test data copied                                                                     |
| `docs/research/showcolumns-probes/`, `packages/engine/test/fixtures/showcolumns-*.tsv`             | `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/ShowColumns.cs`; `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/ShowDropColumnsBase.cs`; `src/libraries/Microsoft.PowerFx.Core/Public/Values/RecordValue.cs`; `src/libraries/Microsoft.PowerFx.Interpreter/Functions/LibraryTable.cs`; `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/ShowColumns.txt`                                                                                                          | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Pre-implementation probes separately record schema order, runtime field enumeration, serialized output, and warning/error diagnostics                                                             |
| `docs/research/renamecolumns-probes/`, `packages/engine/test/fixtures/renamecolumns-*.tsv`         | `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/RenameColumns.cs`; `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/ShowDropColumnsBase.cs`; `src/libraries/Microsoft.PowerFx.Core/Public/Values/RecordValue.cs`; `src/libraries/Microsoft.PowerFx.Interpreter/Functions/LibraryTable.cs`; `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/RenameColumns_SupportColumnNamesAsIdentifiers.txt`                                                                      | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Pre-implementation probes record type/runtime/serialized ordering independently; repeat-no-op reference check success and interpreter exception are documented separately                         |
| `docs/research/addcolumns-probes/`, `packages/engine/test/fixtures/addcolumns-*.tsv`               | `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/AddColumns.cs`; `src/libraries/Microsoft.PowerFx.Core/Functions/FunctionScopeInfo.cs`; `src/libraries/Microsoft.PowerFx.Core/Functions/TexlFunction.cs`; `src/libraries/Microsoft.PowerFx.Interpreter/Functions/LibraryTable.cs`; `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/AddColumns.txt`; `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/AddColumns_SupportColumnNamesAsIdentifiers.txt` | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Pre-implementation probes capture row scope, evaluation, diagnostics and schema/runtime/serialization ordering separately                                                                         |
| `docs/research/table-selection-probes/`, `packages/engine/test/fixtures/table-selection-*.tsv`     | `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/FirstLast.cs`; `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/FirstLastN.cs`; `src/libraries/Microsoft.PowerFx.Interpreter/Functions/LibraryTable.cs`; `src/libraries/Microsoft.PowerFx.Interpreter/Functions/Library.cs`; `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/FirstLast*.txt`                                                                                                                       | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Pre-implementation probes record casts with runtime metadata, semantic/diagnostic results and ordering separately; deterministic overflow portability rule explicitly approved                    |
| `docs/research/scalar-math-probes/`, `packages/engine/test/fixtures/scalar-math.*.tsv`             | `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/Abs.cs`; `Int.cs`; `Trunc.cs`; `MathFunction.cs`; `src/libraries/Microsoft.PowerFx.Core/Functions/TexlFunction.cs`; `src/libraries/Microsoft.PowerFx.Interpreter/Functions/Library.cs`; `LibraryMath.cs`; `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/Abs.txt`; `Int.txt`; `Trunc.txt`; `DecimalMathFuncs*.txt`                                                                                                   | `df4ceba5e08220db670c25afead342ce699c50b5` | data                                 | Pre-implementation scalar probes cover precision conversion, Float scaling, exact Decimal boundaries, signed zero, Blank/Error behavior and diagnostics                                           |
