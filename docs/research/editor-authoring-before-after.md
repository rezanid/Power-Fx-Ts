# Editor authoring: compatibility comparison

Baseline `f357dd13b54b85a9188a74d0b6f489f99c153b12`, candidate editor-authoring changes,
upstream `df4ceba5e08220db670c25afead342ce699c50b5`; PowerFxV1, en-US, UTC.
Both profile verdict files were generated from the baseline in this worktree before editing, then
regenerated after implementation. Every row is byte-identical: 14,959 float cases and 16,173
decimal cases. There are zero fixes, zero regressions, and zero other verdict changes.

| Profile    | Pass | Fail | Skip | Unsupported |
| ---------- | ---: | ---: | ---: | ----------: |
| v1-float   | 2950 |    1 |   46 |       11962 |
| v1-decimal | 3563 |    1 |   56 |       12553 |

The known `Text_ExcelCompat_PowerFxV1Compat.txt:13` failure remains unchanged in both profiles.
These results check existing evaluation compatibility; they do not establish completeness of the
new editor API or claim upstream signature-help parity beyond the documented bounded metadata.

## Review fixes

The delimiter-recovery and wide-call fixes were compared against both the merged baseline and
reviewed head `2442e79f33ba77b2e42481043da6dd0c95750d5d`. In each profile all per-case
verdict rows are byte-identical to both references: zero fixes, regressions or other transitions.
The `Text_ExcelCompat_PowerFxV1Compat.txt:13` failure remains unchanged in both profiles.
Local build, 2,568 tests, lint and formatting passed after the fixes.
