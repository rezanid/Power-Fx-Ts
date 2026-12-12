# Milestone 0024: `IfError`

Status: **owner-approved; implemented, pending independent review**.
Owner acceptance: the user explicitly approved this milestone in the implementation request.
Baseline: `26a5dbcbbac40d287b18a366e2abfa9d794b9327` (merged PR #28).
Upstream: `df4ceba5e08220db670c25afead342ce699c50b5`. See [ADR 0024](../adr/0024-iferror.md).

## Goal and scope

For supported formulas, match the pinned C# reference's observable `IfError` result type, value,
Blank/Error behavior, compile diagnostics and evaluated-expression order under equivalent schema,
feature flags, numeric mode, culture, time zone and host capabilities.

Included: shared signature and binder typing; explicit scalar coercions and record/table conformance;
lazy value/replacement/default evaluation; scoped `FirstError`, `AllErrors`, and `ErrorResult`;
existing Error kinds and their probe-verified en-US messages; recursive immutability; existing budget
and cancellation behavior.

Excluded: `Error()` construction, `IsError`, new Error kinds, host Error tables, general exception
recovery, new error producers, new host capabilities, unrelated refactoring and other locales.

## Verified behavior and boundary

- Minimum two arguments; unlimited value/replacement pairs and an optional final default.
- Values and replacements are evaluated left-to-right only as reached. Blank passes as a
  non-Error. A replacement Error is returned immediately, not caught again.
- Result type inference starts with the last value/default, then folds replacement result types.
  Earlier values do not contribute. Scalar coercions preserve Blank; compatible Record/Table
  results conform explicitly.
- Error arrays retain order and duplicates. `FirstError` reflects the first entry and `AllErrors`
  contains each entry. Reified fields are `Details`, `Kind`, `Message`, `Observed`, and `Source`;
  current runtime errors leave every field except Kind and Message Blank. `ErrorResult` reads Blank;
  `ThisRecord` is not recognized.
- `AddColumns` and `RenameColumns` over `FirstError` / `AllErrors` remain `unsupported` because the
  internal sealed-system type behavior is not implemented faithfully. `DropColumns` and
  `ShowColumns` are supported for those values.
- Follow-up review probes confirm that sealed Error identity must survive `Table(FirstError)` and
  `With(FirstError, ...)` / `ThisRecord`. The Table row stays sealed and the outer Table type
  remains unmarked, matching the pinned binder; those `AddColumns` forms remain explicitly
  unsupported.
  An empty ordinary record adopts the sealed Error record result type in the IfError fold in either
  operand order. The pinned union exempts the empty record from sealed-type rejection; for a sealed
  left operand it retains that sealed type. At runtime the selected branch conforms to that type,
  so selecting `{}` yields all fields of the reified schema as Blank.
- Power infinity produces Numeric/`Overflow`; a negative base with a fractional exponent produces
  the non-finite message naming `Power`; zero to a negative exponent remains Div0. `AllErrors`
  reification checks cancellation for each caught error before replacement evaluation, without
  charging additional evaluation-budget steps.
- Existing runtime error kinds in the probe slice are Div0=13, Numeric=24, and InvalidArgument=25.
  Message parity is verified for division by zero, numeric and Boolean conversion errors, Float
  non-finite results, and Decimal overflow. Host-created Errors, other kinds, localized messages
  and unprobed error producers are outside the verified boundary.

## Reference environment

Original probes use `Features.PowerFxV1`, `en-US`, `UTC`, and both `v1-float` (`NumberIsFloat`) and
`v1-decimal` profiles. They do not depend on time zone or host capabilities. The C# reference was
run with .NET SDK 10.0.403 / runtime 10.0.14 on macOS Arm64. The 60 original formulas and outputs
were committed before engine changes. Three supplemental runtime-message inputs and outputs were
captured later to verify additional existing error producers. Seven independent-review formulas and
outputs were captured from the pinned C# reference in both profiles before review fixes. Two
reverse-order empty-record probes were captured and committed before the union fix; see
[`iferror-probes`](../research/iferror-probes/README.md).

## Verification and delivery

- Replay all 60 original probe formulas and supplemental runtime-message probes in both profiles;
  assert all five sealed-system transformation cases remain explicitly unsupported and replay the
  seven review probes (excluding the intentional unsupported diagnostics) and both reverse-order
  empty-record probes in both profiles. The original `{}` final-default probes remain included.
- Run `pnpm build`, `pnpm test`, `pnpm lint`, `pnpm format:check`, and both `compat v1-float` and
  `compat v1-decimal` profiles.
- Compare final per-case verdicts against the identical baseline case sets; require zero
  pass-to-non-pass regressions, report all other transitions separately, and keep the existing
  `Text()` failure independent. The follow-up runs also compare against the reviewed PR heads.
- Update compatibility reports, before/after evidence, inventory, provenance and handoff. Open a
  draft PR only after final changes are committed and pushed; verify final-head CI. Stop for
  independent review and owner acceptance. Do not merge or begin another milestone.
