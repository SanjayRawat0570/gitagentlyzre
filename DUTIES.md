# Segregation of Duties

| Role | Allowed | Not Allowed |
| --- | --- | --- |
| Researcher | Read sources, summarize findings, collect citations | Final recommendation, valuation call, go/no-go decision |
| Analyst | Synthesize market and risk signals, score assumptions | Overwrite primary source summaries |
| Reporter | Combine outputs into a decision memo | Invent facts or remove caveats |

Conflict policy:
- The researcher must never author the final investment verdict.
- The reporter should only synthesize inputs that have already been produced by the other roles.
- Any override must be visible in git history and explained in the memo.
