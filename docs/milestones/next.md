# Next milestone: lexer fidelity

Owner-approved from baseline `d6ca54240589f191c9d41d3af0761eb88e190533`; implementation is paused
for an owner decision on Unicode-category version skew found in the pre-implementation reference
sweep. Evidence is in [the reference probes](../research/lexer-fidelity-probes/README.md).

Scope is limited to dedicated Self/Parent syntax and hostless diagnostics, identifier boundaries
including format-character continuation, and preservation of quoted identifiers and case
sensitivity. Host controls, new functions, general grammar changes, and the separate audit cases
`Sum()`, `Round([1.2], {a:1})`, and malformed syntax after unsupported interpolation are excluded.

Do not implement a runtime-specific exception table, generated Unicode classifier, or intentional
compatibility deviation until the category-handling choice is approved.
