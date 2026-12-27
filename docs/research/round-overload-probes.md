# Round-family overload classification probes

These reference probes cover exactly `Round`, `RoundDown`, and `RoundUp`. They were generated
before implementation with the reference harness at the Power Fx revision pinned in
`docs/provenance.md` (`df4ceba5e08220db670c25afead342ce699c50b5`), using the harness's
PowerFxV1/en-US configuration in both float and decimal profiles.

The inputs and raw reference outputs are in
`packages/engine/test/fixtures/round-overload-inputs.txt` and
`round-overload-probe.{float,decimal}.tsv`. Regenerate with:

```sh
dotnet run --project tools/reference-harness -- probe float packages/engine/test/fixtures/round-overload-inputs.txt
dotnet run --project tools/reference-harness -- probe decimal packages/engine/test/fixtures/round-overload-inputs.txt
```

Nested diagnostic recovery is recorded separately in
`round-overload-nested-inputs.txt` and
`round-overload-nested-diagnostics.{float,decimal}.tsv`. Regenerate with:

```sh
dotnet build tools/reference-harness -p:EnableSourceControlManagerQueries=false
dotnet run --no-build --project tools/reference-harness -p:EnableSourceControlManagerQueries=false -- diagnostic-probe float packages/engine/test/fixtures/round-overload-nested-inputs.txt > packages/engine/test/fixtures/round-overload-nested-diagnostics.float.tsv
dotnet run --no-build --project tools/reference-harness -p:EnableSourceControlManagerQueries=false -- diagnostic-probe decimal packages/engine/test/fixtures/round-overload-nested-inputs.txt > packages/engine/test/fixtures/round-overload-nested-diagnostics.decimal.tsv
```

The diagnostic probe records upstream severity, zero-based half-open spans, and complete messages.
Nested invalid `Round`, `RoundDown`, and `RoundUp` table calls keep their three call/argument
diagnostics inside `If` without an extra `If` diagnostic. Their recovered scalar result type lets
`If` compare the invalid call against its other result; when that result is a valid table overload,
the reference still reports the enclosing result-type mismatch. Valid table/table `If` counterparts
remain well-typed upstream and unsupported locally at evaluation.

Pinned source evidence is in `Round.cs` (scalar and table registrations, each requiring two
arguments), `MathFunction.cs` (`MathTwoArgTableFunction.CheckTypes`), and `TexlFunction.cs`
(`TryGetSingleColumn` and `CheckColumnTypeCore`). The table validator requires exactly one column
and checks that its type can coerce to the numeric target. With `nativeDecimalArgs: 1`, the result
numeric type is based on the first argument (or its table column); the second argument is checked
as Number. The default one-column result name is `Value`.

The probes demonstrate:

- Valid scalar calls retain scalar evaluation, including scalar Blank preprocessing and runtime
  Error values.
- Valid table overloads accept one-column Number, Text, and Boolean tables, a scalar/table or
  table/table argument pair, and produce a `Table{Value:Number}` or `Table{Value:Decimal}` type.
- Explicit `Float` and `Decimal` inputs confirm that the result type follows the first scalar/table
  operand in both profiles.
- Blank-only, zero-column, multi-column, and record-valued tables are invalid. Records in scalar
  positions are invalid; a table combined with a bad scalar reports both argument errors.
- The audit formula `Round([1.2], {a:1})` is an invalid call, not a valid-but-unsupported overload.
- Compile-time Error-typed operands and unresolved names remain diagnostic failures, including
  when paired with otherwise valid tables. Nested and mixed-error formulas preserve diagnostics.

This evidence does not authorize table evaluation. The TypeScript engine should retain valid table
overloads as explicitly unsupported, while returning their reference-compatible static result type.
No other math function, host/date function, or table evaluator is included in this probe scope.
