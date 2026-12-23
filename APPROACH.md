# Approach

ORBITAL treats rostering as a constraint problem over **brand-processes**: each open day needs a minimum number of eligible people whose daily allocation does not exceed 100%.

## Decisions and trade-offs
- **Deterministic greedy scheduler, scarcest process first.** Easy to explain and repeatable. It is not guaranteed optimal; a solver would be the next step.
- **Validator after generation.** It also checks manual edits and later data changes. It shares the basic calendar and availability functions with the scheduler, so both read rules the same way.
- **Gaps are reported, not hidden.** Nothing lowers staffing or overrides leave. Publishing is blocked while any conflict is open.
- **Backups need approval.** A suggestion is temporary and never changes permanent allocations.
- **Versioned rosters.** Regeneration keeps history.
- **Role checks on the server.** The interface is not trusted.

## Scheduling insight
A person who is the only resource for a brand can only cover it if their weekly off falls on a day the brand is closed. If a brand is open seven days, it needs at least two people with different offs. Data that breaks this produces gaps no algorithm can remove.
