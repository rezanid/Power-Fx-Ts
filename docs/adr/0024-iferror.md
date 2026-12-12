# ADR 0024: `IfError` fallback semantics

Status: **accepted by the owner; implemented, pending independent review**.
Baseline: `26a5dbcbbac40d287b18a366e2abfa9d794b9327` (merged PR #28).
Upstream: `df4ceba5e08220db670c25afead342ce699c50b5`.
Scope: [`docs/milestones/0024-iferror-milestone-spec.md`](../milestones/0024-iferror-milestone-spec.md).

The approved baseline is the PR #28 merge. GitHub reports PR #28 merged and the `build` check
succeeded; main CI run
[43715281804](https://github.com/rezanid/Power-Fx-Ts/actions/runs/43715281804) also succeeded for
the merge SHA. This records merge and CI only; it does not infer review approval.

## Decision

Implement `IfError` over the existing Error value model, shared function signatures, binder and
explicit coercion nodes. It is lazy and accepts value/replacement pairs with an optional final
default. Each value is evaluated in order; a non-Error returns immediately when it has no paired
replacement, an Error evaluates only its paired replacement, and an optional default runs only
after all preceding values are non-Error. Blank is not Error. A replacement's Error is returned,
not caught by later pairs.

The static result type folds the last value (or default) first, then replacement results in
argument order. Earlier value expressions are not possible results. Supported scalar results use
shared coercions with Blank preservation; compatible record/table results use explicit `Conform`
nodes. These paths preserve existing per-node budget and cancellation checks.

Replacement expressions bind `FirstError`, `AllErrors`, and `ErrorResult` in a dedicated local
scope. `FirstError` and each ordered `AllErrors` row reify the existing Error entries with the
pinned `ReifiedError` schema (`Details`, `Kind`, `Message`, `Observed`, `Source`); interpreter-made
errors populate Kind and Message and leave other fields Blank. Kind numbers are the upstream
PowerFx values (Div0=13, Numeric=24, InvalidArgument=25), represented as Float Number in both
profiles. `ErrorResult` reads as Blank in the pinned interpreter. `ThisRecord` is not recognized in
this scope.

Match the pinned en-US messages for the existing runtime error producers exercised by the probes:
division by zero, numeric text conversion, invalid Boolean conversion, Float non-finite operator or
function results, and Decimal overflow. Power infinity is an Overflow error; Power NaN retains the
non-finite message with the function name `Power`, while zero to a negative exponent remains
divide-by-zero. Error messages are localized by upstream; this decision does not claim other locales.
Other existing Error kinds, custom/host-created Error values and unprobed host runtime behavior
remain unsupported.

## Sealed error schema boundary

Represent `FirstError` and `AllErrors` with an internal sealed-system type marker so type unions
cannot erase their identity. Direct field access, `First`, `CountRows`, `DropColumns`, and
`ShowColumns` remain supported. Preserve the marker through `Table(FirstError)` and
`With(FirstError, ...)`/`ThisRecord`; the table row remains sealed while the outer `Table` type
remains unmarked, as in the pinned binder. `AddColumns` on either sealed source and `RenameColumns` on
sealed values remain explicitly unsupported instead of being treated as equivalent. The reference
emits specific compile diagnostics. In IfError result unions, an empty ordinary record adopts the
sealed Error record type regardless of operand order. This matches the pinned DType union: an empty
record is exempted from the sealed-type rejection, and unioning it on the right retains the sealed
left record. At runtime IfError applies its inferred record type to the selected branch, so selecting
the empty record yields the reified Error schema with Blank fields. No general sealed-system type
framework is introduced.

The interpreter checks cancellation before reifying each entry in `AllErrors`. These checks do not
consume evaluation-budget steps: the documented budget remains one step per evaluated node and
visited table row.

## Profile and host assumptions

Reference probes use `Features.PowerFxV1`, `en-US`, `UTC`, and the repository's `v1-float` and
`v1-decimal` modes. The reference harness ran on .NET 10.0.14 / SDK 10.0.403, macOS Arm64. The
probes need no host capabilities, external values, network access, or time-zone behavior. Host
input validation and Decimal representation are unchanged.

## Evidence

The 60 original pre-implementation formulas and both reference outputs are in
[`iferror-probes`](../research/iferror-probes/README.md); supplemental error-message probes and the
seven independent-review probes are identified separately there. The review probes were captured
from the pinned C# harness in both profiles before implementation changes. Both profile fixtures
cover arity, lazy evaluation, scalar and aggregate result typing/coercion, Blank/Error, ordered
errors, scopes, fields, diagnostics and the sealed-system boundary. Two reverse-order empty-record
probes were captured and committed before the symmetric union fix; their C# type/value outputs are
recorded alongside the formulas. The milestone spec records compatibility comparisons, checks and
known limitations.
