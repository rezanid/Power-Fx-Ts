# ADR 0026: Lexer fidelity for identifiers and control tokens

Status: owner-approved; review follow-up fix pushed; CI and independent review are tracked on PR #31.
Baseline: `d6ca54240589f191c9d41d3af0761eb88e190533` (PR #30 merge).
Upstream: `df4ceba5e08220db670c25afead342ce699c50b5`.

## Decision

The lexer recognizes exact-case `Self` and `Parent` as dedicated tokens. The parser preserves them as
dedicated syntax nodes; they never resolve as ordinary variables or `With` fields. In a hostless
formula, standalone tokens produce the pinned `ErrInvalidIdentifier` message. Complete dotted
access rooted at either token is explicitly unsupported because it requires host-control
resolution, which this engine does not provide. Missing or invalid member names and unquoted
Self/Parent record-field names remain syntax errors, not unsupported constructs. Quoted identifiers
remain ordinary identifiers, including quoted names equal to `Self` or `Parent`; identifier lookup
remains exact-case.

Control-root detection unwraps transparent grouping and follows chained dotted access, so grouped
forms retain the same host-dependent unsupported classification. Parser recovery for rejected
Self/Parent field/member names does not synthesize an expression chain unless a balanced,
top-level semicolon follows; this preserves genuine chaining while malformed fields or members
alone remain invalid.

Bare identifiers use pinned-reference ranges over UTF-16 code units for start and continuation.
The ranges include upstream format-character continuation and reject surrogate code units, so a
supplementary letter is not accepted as a bare identifier. Quoted identifiers continue to preserve
their full UTF-16 contents. The compact range table is generated from the captured .NET 10.0.14
reference sweep and checked exhaustively against all 65,536 BMP code units. Lone surrogates and the
U+10400 surrogate pair are tested separately.

## Runtime provenance and refresh policy

The upstream source commit does not pin the Unicode database used by `CharUnicodeInfo`. The
captured classifiers came from .NET 10.0.14 on macOS 27.2.1, Arm64; .NET does not expose the exact
Unicode database version. The generated table avoids runtime-dependent JavaScript property escapes.
Refreshing it requires an explicitly reviewed reference sweep and table diff; changing the runtime
or table is not an automatic consequence of updating the upstream source pin.

Native JavaScript Unicode 15.1 properties differed at eight BMP start values and nine continuation
values after format characters were included. The captured table reproduces the reference exactly;
the measured runtime and the differences are recorded in
[`lexer-fidelity-probes`](../research/lexer-fidelity-probes/README.md).

## Verification

`pnpm build`, `pnpm test` (2,578 tests), `pnpm lint`, and `pnpm format:check` pass. The float and
decimal compatibility reports were compared with the `d6ca542` baseline per-case verdicts: 14,959
and 16,173 applicable cases respectively, with zero changed verdicts and zero pass-to-non-pass
regressions. The existing failure at `Text_ExcelCompat_PowerFxV1Compat.txt:13` remains unchanged
in both profiles. Grouped-access, malformed-recovery, and semicolon-follow-up probes are recorded
in [`inputs.txt`](../research/lexer-fidelity-probes/inputs.txt) and the float/decimal reference
outputs.

Controls, host context, general grammar changes, and the separate classification probes
`Sum()`, `Round([1.2], {a:1})`, and malformed syntax after unsupported interpolation remain out of
scope.
