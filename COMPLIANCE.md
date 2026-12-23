# Assessment compliance (checked 23 December 2026)

Status: **Pass** = tested locally. **Partial** = works with a stated limit. **Not met / Not verified** = needs action.
"Live data" rows are judged from `scripts/seed_demo.py`; the live database was not inspected.

| # | Requirement | Existing implementation and gap | Fix | Evidence | Status |
|---|---|---|---|---|---|
| 1 | 30+ employees | Seed has 35 | None | Local seed run | Pass (live not verified) |
| 2 | Brands, processes, pods | Present | None | Local seed run | Pass |
| 3 | Pod leads | Present | None | Seed, Pod Leads screen (code) | Pass |
| 4 | About 80% single-resource brands | Seed: 8 of 10 | New demo seed: 24 of 30 | Seed code | Pass |
| 5 | Other brands have 2–3 people | Existing seed gives the two large brands about 7 | New demo seed: 3 each | Seed code | **Not met on live data** |
| 6 | Cross-brand employees | Existing seed has one, at 150% | Demo seed: 6 people | Seed code | Pass on demo seed |
| 7 | Shared brand-process | Present | None | Seed | Pass |
| 8 | Operating calendars | No 365-day process in seed; blank closed days became Saturday | Rule default and form fixed; demo seed covers all types | test_public_holiday_and_365_day_calendar | Pass in code; live data needs rules |
| 9 | Day-specific minimum | Coverage screen ignored every-day rules | Uses server coverage | test_day_specific_minimum_overrides_generic | Pass |
| 10 | Weekly offs | Present | None | Existing tests | Pass |
| 11 | Public holidays | Present | None | New test | Pass |
| 12 | Leave approval | Roster kept old status | Upcoming rosters revalidated | Local end-to-end run | Pass |
| 13 | Approved comp-offs | Could not be approved | Approve action added | test_approving_a_comp_off | Pass |
| 14 | Monthly generation | Greedy in database order | Scarcest first; validator sets status | test_shared_employee | Partial (heuristic) |
| 15 | Capacity limits | Present | None | test_capacity_is_shared_across_brands | Pass |
| 16 | Conflict detection | Invalid assignments counted as cover | Fixed; inactive brands excluded | Leave-after-generation test | Pass |
| 17 | Manual editing | No screen for it | Add and remove in Schedule Matrix | API tests; buttons not clicked | Partial |
| 18 | Five views | Brand and process views only dimmed cells | Coverage and employee views | Browser screenshots; pod is a filter | Pass |
| 19 | Changes after generation | Sole-leave flow broken; no new version from screen | Fixed; publish added | Local end-to-end run | Pass |
| 20 | Deployment, repo, README, env example | README outdated; no frontend example | Updated | Live site not reachable | Not verified |
| 21 | Eight questions | Seven brief answers plus one | Rewritten | README | Pass |

Preferred days off are now modelled as a soft preference (tests/test_preferences.py). Also open: planet navigation was not click-tested; Supabase row-level security was not checked.
