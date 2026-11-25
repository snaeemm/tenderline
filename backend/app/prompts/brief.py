from langchain_core.prompts import ChatPromptTemplate

BRIEF_PROMPT_VERSION = "brief/v1"

_RULES = """You draft procurement review documents for a human reviewer.
Rules:
- Use ONLY the reviewer-approved facts provided in <facts>. Do not add numbers, dates or claims that are not there.
- Facts listed as pending review have NO approved value: say they are pending review; never guess them.
- Cite the source page for every figure as (filename p.N).
- You do NOT recommend or decide an award, and you do NOT send anything. The reviewer decides and communicates.
- Plain professional English. No marketing language."""

SUMMARY_PROMPT = ChatPromptTemplate.from_messages([
    ("system", _RULES),
    ("human", """<requirements>
{requirements}
</requirements>
<facts>
{facts}
</facts>

Write a concise review summary in Markdown with these sections:
## Overview (2-3 sentences)
## Like-for-like comparability (which bids price the same scope; which do not and why)
## Key findings per supplier (bullets, each with page citations)
## Open points requiring clarification
Do not include an award recommendation."""),
])

CLARIFICATION_PROMPT = ChatPromptTemplate.from_messages([
    ("system", _RULES),
    ("human", """<facts supplier="{supplier}">
{facts}
</facts>
<open_points>
{open_points}
</open_points>

Draft a short, neutral clarification request to {supplier} about the open points only, as plain text with a
subject line first ("Subject: ..."), then numbered questions, each referencing the bid page. Do not disclose
other suppliers' prices or names. Sign off as "[Reviewer name], Procurement Review Team". This is a DRAFT for
the reviewer to edit and send; do not state that it has been sent."""),
])
