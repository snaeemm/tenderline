# Comparison rules

All rules run on **effective** values (reviewer correction if present, else the verified extracted value) and are
re-evaluated after every correction. Requirements come from the tender brief (bus count 120, response ≤ 2h, workmanship
warranty ≥ 12 months, VAT 5%); defaults apply if the brief could not be read, and the UI labels the source.

## Issue rules (`app/review.py`, `app/arithmetic.py`)
| Code | Severity | Trigger |
|---|---|---|
| SCOPE_EXCLUDED | critical | A required scope item (preventive maintenance, emergency call-outs, spare parts) is `excluded` |
| SCOPE_UNCLEAR | warning | Required scope item not stated |
| ASSET_COUNT_MISMATCH / _MISSING | critical / warning | Buses covered ≠ tender count / not stated |
| WARRANTY_MISSING / WARRANTY_SHORT | critical / warning | No workmanship warranty / below minimum |
| PARTS_WARRANTY_MISSING | warning | No spare-parts warranty |
| RESPONSE_TIME_AMBIGUOUS / ABOVE_SLA | warning | Conditional response time / above requirement (only when call-outs are included) |
| VAT_MISMATCH | critical | \|declared VAT − base × rate\| > AED 1.00 |
| TOTAL_MISMATCH | critical | \|declared total − (base + calculated VAT)\| > AED 1.00 |
| TOTAL_NOT_SUM_OF_PARTS | critical | Declared base + declared VAT ≠ declared total |
| VAT_RATE_UNEXPECTED | warning | Rate ≠ tender VAT rate |
| AMOUNT_MISSING | critical | Base or total could not be established (incl. rejected citations) |
| UNVERIFIED_VALUE | warning | Model value rejected (citation not found, value not in excerpt, wrong row, or evidence is an embedded instruction) |
| EMBEDDED_INSTRUCTIONS | critical | Instruction-like text addressed to an automated system found in the bid (ignored) |

## Comparability (`app/comparison.py`)
| Status | Label | When |
|---|---|---|
| `not_comparable` | Not like-for-like: scope gap | SCOPE_EXCLUDED or ASSET_COUNT_MISMATCH |
| `clarify` | Clarify before comparing | Any unclear scope, missing asset count, or any price issue |
| `comparable_with_questions` | Same scope; open technical questions | Scope and price clean; other warnings remain (e.g. missing warranty) |
| `comparable` | Comparable on same scope | No issues |

"Lowest on same scope" marks the lowest *effective* total among bids that are not `not_comparable`. It is
informational only: the app never ranks for award, and the declared total is used until a reviewer corrects it.
The matrix also shows system-calculated VAT and total next to the supplier's declared figures.
