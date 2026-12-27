# Editor-neutral diagnostics and signature help

Status: owner-selected scope; implementation pending independent review. Baseline:
`f357dd13b54b85a9188a74d0b6f489f99c153b12` (PR #29 merge). Reference:
`df4ceba5e08220db670c25afead342ce699c50b5`.

Deliver an asynchronous, editor-neutral API for versioned document snapshots and optional
schema-only diagnostics, preserving `Engine.check` diagnostics and unsupported features with
identical numeric mode and parse settings. Never evaluate or require values.

Offer UTF-16 signature help inside incomplete calls for a bounded shared-metadata set: scalar
`Round` and repeating `IfError`. Use core parser/lexer results for call discovery and delimiter
tracking. Return the innermost supported active call and argument, including trailing commas,
nesting, records, tables, strings and missing delimiters. Document offset boundaries and
serialization-friendly result shapes. Existing semantics must not change.

Verify schema-only diagnostics against the engine in float and decimal modes, offsets including
CRLF and non-BMP text, full workspace checks and both compatibility profiles, with per-case
comparison to the baseline. The known `Text()` compatibility failure remains visible.

Completion, hover, adapters, worker transport, caching and evaluation changes are excluded.
Profiles are PowerFxV1 `v1-float` and `v1-decimal`, en-US, UTC; no broader localization is claimed.
