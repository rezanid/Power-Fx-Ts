# ADR 0025: Editor-neutral diagnostics and signature help

Status: implemented and merged in PR #30 at `d6ca54240589f191c9d41d3af0761eb88e190533`.
Baseline: `f357dd13b54b85a9188a74d0b6f489f99c153b12`.
Upstream: `df4ceba5e08220db670c25afead342ce699c50b5`.

## Decision

`PowerFxLanguageService` is constructed with the same options as `Engine`. Its asynchronous
diagnostics operation delegates to `Engine.check`, returning the document identity and version,
diagnostics and unsupported constructs separately. It consumes only schema and source.

Signature help parses the snapshot with the same numeric and parse settings. It uses syntax call
nodes and recovery spans for discovery, and the parser's lexer tokens to track nested delimiters
and top-level commas, including incomplete calls. Parser node spans and closure flags determine
when a recovered construct ends, including missing inner delimiters; lexer-only recovery remains
available for tokens the parser could not interpret. It returns the innermost active call for which
authoring metadata exists. Only `Round` and `IfError` have that metadata in this slice. Unknown or
other known calls do not hide an enclosing supported call. Calls remain active immediately after
the opening parenthesis and until immediately after their closing parenthesis. Offsets are integer
UTF-16 positions in `[0, text.length]`; ranges are half-open. `callSpan` covers the call name
through the cursor, not the complete call. A fixed-arity excess argument has no active parameter.
Unbounded maximum arity is represented by `null`, not Infinity, for serialization.

The registry used by binding owns the names and arities; optional authoring parameter metadata
is attached to the same signatures. Pinned upstream `Texl/Builtins/Round.cs` and `IfError.cs`
define the two parameter lists and the latter's two-argument repetition. English parameter names
come from `src/strings/PowerFxResources.en-US.resx`; no descriptions or implementation code are
copied. `IfError` parameter labels repeat even where the final argument is a default expression.

The API is editor-neutral and asynchronous, accepts an optional structural cancellation signal
and checks it at the synchronous operation boundaries. It does not claim mid-parse cancellation,
worker transport, localized labels, incremental parsing, overload selection or every builtin.
The scope and verification requirements are in
[the milestone spec](../milestones/0025-editor-authoring-milestone-spec.md).
