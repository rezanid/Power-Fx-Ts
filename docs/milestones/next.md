# Current milestone: lexer fidelity

Owner-approved from baseline `d6ca54240589f191c9d41d3af0761eb88e190533`; implementation is complete
on the current branch and final-head CI passes. It is awaiting independent review. The
Unicode-category choice and implementation boundaries are recorded in [ADR 0026](../adr/0026-lexer-fidelity.md),
with reference evidence in [the probes](../research/lexer-fidelity-probes/README.md).

The slice adds dedicated Self/Parent syntax and hostless diagnostics, compact .NET 10.0.14-derived
UTF-16 identifier ranges including format-character continuation, and preservation of quoted
identifiers and case sensitivity. Host-dependent dotted access is explicitly unsupported; controls
and host context are not implemented. New functions, general grammar changes, and the separate
audit cases `Sum()`, `Round([1.2], {a:1})`, and malformed syntax after unsupported interpolation
are excluded.

Do not start another milestone before independent review and owner acceptance.
