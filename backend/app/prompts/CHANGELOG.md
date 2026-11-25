# Prompt changelog

| Version | Change | Reason |
|---|---|---|
| extraction/v1 | Initial extraction prompt | - |
| extraction/v2 | Explicit "found" status rule; bid_reference = supplier's own number; `status` has no schema default | qwen2.5:7b echoed the schema default `status: "missing"` for every field and returned the tender ref as bid ref |
| extraction/v3 | Split into technical + commercial tasks run in parallel; base price = subtotal row; single-line excerpts | 7B model took a line item as base price, missed the VAT rate and stitched headings into excerpts |
| extraction/v4 | Commercial task spells out that the VAT row holds both rate and amount; explicit total row | Model filled only one of rate/amount from the shared VAT row |
