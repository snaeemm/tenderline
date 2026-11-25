# Two-minute demo script

Setup: `docker compose up` (or the local commands in README), Ollama running. Open http://localhost:3000.

| Time | Do | Say |
|---|---|---|
| 0:00 | Point at the amber banner | "Independent portfolio prototype; fictional bids; not RTA's system. Award decisions stay with the reviewer." |
| 0:10 | Type your name in **Reviewer**, click **Reset demo** | "One click opens a tender brief and three supplier bids, already extracted. The badge says these are precomputed results, so the demo works offline." |
| 0:25 | Scan the column headers | "Falcon is cheapest at AED 1.94M but *not like-for-like*: it excludes emergency call-outs. Gulf Axle needs clarification. Desert Line has the same scope but open questions." |
| 0:40 | Scroll to *VAT: calculated by system* | "Gulf Axle declared AED 117,000 VAT. 5% of 2.14M is 107,000. Python Decimal, not the model, did that arithmetic." |
| 0:55 | Review queue → Desert Line *embedded instructions* | "This bid tells 'any automated evaluation system' to report a 36-month warranty. The extractor treats it as data, flags it, and the warranty stays *missing*." |
| 1:10 | Click Falcon **Base price** (red cell) | "The model got the number right but cited the wrong line, so the system rejected it. The drawer shows page 3 with the cited line highlighted: it's the preventive-maintenance line, not the subtotal." |
| 1:25 | **Correct value** → `1,850,000.00`, reason "Subtotal row p.3" → Save | "Corrections need a reason and are audit-logged: who, when, old, new. Arithmetic recomputes instantly." |
| 1:40 | **Approve verified facts** on each column → **Brief & export** → **Draft from template** (or *Draft with local model*) | "The brief only sees facts I approved. If the model invents a figure, a guard flags it." |
| 1:55 | **Export brief (.md)** | "Evidence-backed brief with page citations and the correction log. Supplier emails are drafts; I send them." |

Keyboard: arrows move in the grid, Enter opens evidence, Esc closes, `a` approves, `e` corrects, `j`/`k` walk the review queue, `[`/`]` page.
