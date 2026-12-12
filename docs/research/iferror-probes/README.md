# IfError reference probes

The inputs and both outputs were captured from the pinned Microsoft Power Fx commit
`df4ceba5e08220db670c25afead342ce699c50b5`, before changing the TypeScript engine. The probes use
`Features.PowerFxV1`, `en-US`, and `UTC` (`TZ=UTC`); no probe depends on time-zone behavior. The
reference harness selects `NumberIsFloat` for `float` and disables it for `decimal`.

On .NET SDK 10.0.403 / runtime 10.0.14, macOS 27.2 arm64:

```sh
TZ=UTC dotnet run --no-build --project tools/reference-harness -- probe float \
  docs/research/iferror-probes/iferror-inputs.txt \
  > docs/research/iferror-probes/reference-v1-float.tsv
TZ=UTC dotnet run --no-build --project tools/reference-harness -- probe decimal \
  docs/research/iferror-probes/iferror-inputs.txt \
  > docs/research/iferror-probes/reference-v1-decimal.tsv
```

The 60 formulas probe arity, multiple value/replacement pairs and an optional default, lazy
evaluation, Blank and Error results, scalar coercion, record/table result unions, diagnostics,
outer `With` scope, `FirstError`/`AllErrors`, and the sealed system-record boundary.

## Confirmed semantics

- There are at least two arguments and no fixed maximum. Arguments are value/replacement pairs,
  optionally followed by a final value. A replacement is evaluated only if its preceding value is
  Error; a successful value skips its replacement and subsequent pairs. If all values are
  non-Error, the optional final value is evaluated. A replacement that evaluates to Error is
  returned immediately; it is not caught again by later pairs.
- Blank is not Error and passes through unchanged. The static result type is inferred only from
  possible results: the last value (or final default) is considered first, followed by replacement
  results. Scalar results are coerced to that left-biased type; compatible record/table results are
  conformed. Empty text coerced as a result becomes Blank. Value expressions before the final
  value are not return-type candidates.
- `FirstError` and `AllErrors` are in scope only inside replacement expressions (argument indexes
  1, 3, ...). The final default is not in this scope. `FirstError.Kind` is the numeric Power Fx
  `ErrorKind`, `FirstError.Message` is localized, and `AllErrors` preserves every Error in order.
  `ErrorResult` is declared in the scope type but evaluates as Blank in the pinned interpreter;
  `ThisRecord` is not a recognized alias in this scope.
- The pinned `ReifiedError` record has `Details`, `Kind`, `Message`, `Observed`, and `Source`.
  `Details` has `HttpResponse: Text` and `HttpStatusCode: Number`; the tested interpreter-produced
  errors populate Kind and Message and leave Details, Observed and Source Blank. For the existing
  TypeScript Error kinds, upstream Kind values are Div0=13, Numeric=24, and InvalidArgument=25.
  Under en-US, the probes record the messages for these three kinds, including operator-specific
  Float failures, exact Decimal overflow, and an invalid numeric Text conversion.
- `FirstError` and rows in `AllErrors` are sealed system records. The reference rejects
  `AddColumns` and `RenameColumns` on them, even though direct field access, `First`, `CountRows`,
  `DropColumns`, and `ShowColumns` work. Ordinary TypeScript Record/Table values do not encode this
  sealing property; those transformations therefore remain explicitly unsupported rather than
  being treated as equivalent. Error kinds not present in the existing TypeScript Error model,
  host-created error tables, and non-en-US localization are outside this probe profile.

## Upstream sources

- Binder/type inference: `src/libraries/Microsoft.PowerFx.Core/Texl/Builtins/IfError.cs`,
  including `CheckTypesLatest`; `Texl/Builtins/If.cs`, method
  `TryDetermineReturnTypePowerFxV1CompatRules`.
- Interpreter and error scope materialization:
  `src/libraries/Microsoft.PowerFx.Interpreter/Functions/Library.cs`, method `IfError`.
- Error record schema and numeric kind values:
  `src/libraries/Microsoft.PowerFx.Core/Types/ErrorType.cs` and
  `src/libraries/Microsoft.PowerFx.Core/Public/ErrorKind.cs`.
- Corpus cases:
  `src/tests/Microsoft.PowerFx.Core.Tests.Shared/ExpressionTestCases/IfError.txt` and
  `IfError_V1Compat.txt`.

These are original probe formulas and reference outputs; no upstream implementation or corpus
content is copied.

Three supplemental runtime-message probes were captured after implementation work began, to check
additional existing error producers identified during verification. Inputs and both profile outputs
are in `iferror-runtime-message-inputs.txt` and `iferror-runtime-message-v1-{float,decimal}.tsv`.
They verify invalid Boolean coercion, implicit invalid numeric coercion and Decimal Round overflow.

## Independent-review probes

The seven review formulas in `iferror-review-inputs.txt` and their float/decimal outputs were captured
from the pinned C# harness before changing the implementation for review feedback. Both sealed
`AddColumns` cases produce the upstream system-record diagnostics. Float power overflow yields
`Numeric` with message `Overflow`; a negative base with a fractional exponent yields the distinct
non-finite `Power` message, and zero to a negative exponent remains `Div0`. The empty-record branch
unions to the sealed Error record schema: selecting the error branch returns `FirstError`, while
selecting the empty-record default returns that schema with all fields Blank.

## Reverse-order empty-record union probes

The two formulas in `iferror-reverse-union-inputs.txt` and the paired profile outputs were captured
from the pinned C# harness before the reverse-order fix. Both compile to the sealed Error record
type. When `{}` is selected, all five Error-record fields read Blank; when the sealed `e` branch is
selected, Kind is 13 and Message is `Invalid operation: division by zero.`.

The type-fold order explains the asymmetry. `IfError` starts with its final possible result `e`,
then unions the fallback `{}`. `DType.TryUnionWithCoerce` lets an empty record through the sealed
type guard; `DType.UnionCore` retains the sealed left type because the right empty record is
unsealed. At evaluation, `Library.IfError` applies the inferred compile-time record type to the
selected branch via `MaybeAdjustToCompileTimeType` / `CompileTimeTypeWrapperRecordValue.AdjustType`.
