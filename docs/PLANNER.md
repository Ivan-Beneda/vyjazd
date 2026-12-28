# Shift planner

Výjazd 1.1.0 · 28 December 2026 · [Slovenský postup](OPERATIONS.md#plánovač-zmeny) · [English walkthrough](OPERATIONS.md#plan-several-visits)

**Can Electrical take one more job without moving a promise?** Select V–242 on the unedited practice shift. The extra driving cap changes what the dispatcher can promise. Increasing the cap cannot supply the bench slat missing for V–243.

| Practice shift on 11 June | A · Early starts | B · Cap +60 min | B · Cap +76 min |
| --- | ---: | ---: | ---: |
| Urgent / standard / routine placed | 1 / 3 / 0 | 1 / 2 / 0 | 1 / 3 / 0 |
| V–241 · Waterworks | 09:30 | 09:30 | 09:30 |
| V–242 · Electrical | 10:00 | waiting | 10:00 |
| V–244 · Park team | 11:00 | 11:00 | 11:00 |
| V–245 · Electrical | 12:00 | 09:45 | 12:00 |
| Wait for new starts, summed | 240 min | 75 min | 240 min |
| Extra driving across crews | 76 min | 29 min | 76 min |
| Driving including the initial 179 minutes | 255 min | 208 min | 255 min |
| New materials | €115.16 | €84.60 | €115.16 |

The two plans at the default cap serve different sets of jobs. A smaller sum of waits across three visits says nothing about total response across four. V–245 is directly comparable. It starts 135 minutes earlier in B because Electrical can go straight to Union St. The combined route with V–242 needs 76 additional minutes across the crews. That is 16 minutes above a cap of 60. The planner can also show a trade with V–244. The operator chooses what to include and confirms the result.

## Model and boundaries

- One civil day, 06:00–19:00, one depot, at most six **selected waiting jobs**. The first six default to priority, window close, window open and job number order. The operator can change that selection. Other dates and unselected jobs stay untouched. Each confirmed group becomes fixed for the next run. Splitting a large queue into groups can produce different results depending on group order.
- Every existing appointment keeps its crew and start. A new job cannot precede the end of a completed, travelling or active visit on its crew. This is a rule about recorded work. There is no live clock cutoff, location feed, traffic prediction or actual service-time measurement.
- Starts use a 15-minute grid. The **whole** 15–240 minutes of service must fit the customer's time window and duty hours. A crew must have the required skill and be on duty. Neither work nor an uninterrupted journey may cross its configured 30-minute break. Waiting between visits is allowed. A crew must reach the depot before or at shift end.
- The configured two-way roads have fixed positive minute weights. Dijkstra supplies minimum travel times. The coordinates position the drawing only. Changing a future appointment can change its adjacent drives. The map shows a route estimate, including the return. There is no pickup trip, vehicle-load constraint or travel charge.
- Available stock equals physical ledger quantities less existing holds on **all** dates. A proposal tests all new holds together. The minimum stock threshold informs restocking. It is not a hard floor for booking. Materials are valued in integer euro cents for newly placed work only. Actual deductions happen at completion, when the operator confirms the quantities used.

## Comparing the proposals

Each strategy first maximises the number of urgent jobs, then standard jobs, then routine jobs. An additional urgent job ranks ahead of any number of lower priorities. No artificial monetary penalties mix travel and response.

| For identical priority counts | A · Early starts | B · Drive cap |
| --- | --- | --- |
| Feasibility | All common rules | Common rules plus fleet-wide extra driving ≤ cap |
| First objective | Sum of urgent waits | Extra driving |
| Next | Sum of all new waits | Sum of urgent waits |
| Last | Extra driving | Sum of all new waits |

Wait is the proposed start minus the opening minute. Extra driving is the change in total route minutes relative to the original schedule, including return travel. The initial B limit is 60. A value of zero permits visits that add no driving. A binding cap can leave an urgent job waiting. Exact ties favour the lower ordered sequence of job number, start and crew number, with jobs sorted by number.

## How the search works

The search in `web/optimizer.mjs` is exact within those boundaries. It uses no remote solver.

1. Enumerate at most 64 candidate subsets. Precompute full material requirements, priority counts and material costs. Discard stock-infeasible sets. Each added job can only increase demand.
2. Within each crew, advance through its existing appointments in order. In each gap, consider every remaining eligible visit and the option to proceed to the next fixed appointment or depot. A route label stores the subset, fixed-appointment position, current site, ready minute, driving, waits and assignments.
3. For any chosen order, take each new visit at its earliest feasible quarter. A drive that would cross the break can depart after it. A service interval hitting the break moves to the break's end. Earlier arrival can reproduce a later continuation by waiting, with identical drive time and no greater delay. The displayed itinerary later chooses a feasible late departure for each appointment.
4. Discard a route prefix only when another with the same subset, fixed position and site finishes no later and already wins or ties the strategy's ordered score. Timing failure on a direct leg to the next booking does not preclude inserting another stop. The new stop can split a long drive around a break.
5. For each crew and subset, retain the best complete route including return. Combine disjoint subsets across crews and recheck joint stock. Driving is additive after subtracting each changed crew's original route once. For B, the minimum-drive representative for a given subset also decides whether that subset fits the cap. A cap edit can therefore reuse the same search results.
6. Reconstruct the selected full routes with the itinerary checker. For a missed job, distinguish missing stock, shared holds, absent skill, trained crews off duty, infeasible times, the combined cap and priority trade-offs. A failed trial shown for a crew illustrates one conflict. Other quarters may fail for other reasons. Any displayed replacement is one example.

The search grows quickly with selection size. The limit of six bounds the interactive operation. Independent small-case enumeration and the break counterexample are in `tests/oracle.test.mjs` and `tests/shift.test.mjs`. See the [verification record](VERIFY.md). The tests do not establish latency guarantees for a full local book.

## One review, one revision

The draft stays in browser memory. Only the reviewed assignments are submitted. The existing command envelope carries the expected revision. The shift command also identifies the preview book, base revision, day, strategy, cap, exact job/crew/start triples and expected totals for cost, wait and extra driving. It accepts one to six distinct waiting jobs.

The [Worker and temporary-mode validator](../web/dispatch.mjs) and the [local Python validator](../engine.py) reconstruct the assignments, stock, changed routes, timing, cost and cap before writing. They validate feasibility and totals. They do not prove which alternatives the browser ranked first. The server never silently substitutes another schedule. A stale revision must be reviewed again.

- **Windows.** The [SQLite writer](../database.py) takes an immediate transaction before loading the revision. Every changed job and one journal entry are written and read back as one transaction. An exception rolls back all changes. This follows the documented [transaction](https://www.sqlite.org/lang_transaction.html) and [isolation](https://www.sqlite.org/isolation.html) model.
- **Worker sample.** The [D1 adapter](../integration/lib/labs/vyjazd/endpoint.mjs) uses the existing workspace row and conditional insert or update. The affected row count determines success. See the [bound statement API](https://developers.cloudflare.com/d1/worker-api/prepared-statements/) and [result metadata](https://developers.cloudflare.com/d1/worker-api/return-object/). A disconnected response can still mean the write succeeded. Reload and inspect the journal first.
- **Static sample.** The same rules validate a new in-memory snapshot. Reloading discards this session. A failed online write cannot downgrade that session to a separate offline copy.

No additional tables or migrations are involved. The existing journal stores the group detail. A printed comparison includes the preview or confirmed state, revision, crew routes and pick lists. The matching CSV uses one row per route leg including returns, followed by waiting jobs. Sum column 22 for total driving and column 28 for new materials in cents. To reproduce the planner's wait, include only new visits in column 27. Stored orders from before the plan also have window times. See [export behaviour](DESIGN.md#export-and-display).

## Research and interface choices

Reviewed 28 December 2026. These are design references. No map data, code, customer data or optimisation service is imported from them.

- The [DIMACS time-window problem](https://dimacs.rutgers.edu/programs/challenge/vrp/vrptw/) and [OR-Tools routing example](https://developers.google.com/optimization/routing/vrptw) distinguish travel, service, waiting and the depot. Výjazd deliberately requires the full service interval inside a window. An allowed start at closing time in a start-only model would fail here.
- [Optional visits in OR-Tools](https://developers.google.com/optimization/routing/penalties) and the [ShipmentModel reference](https://developers.google.com/maps/documentation/route-optimization/reference/rest/v1/ShipmentModel) helped separate a missed visit, vehicle availability and a break. This program prioritises counts and exposes individual reasons for missed visits.
- Microsoft's [ordered optimisation goals](https://learn.microsoft.com/en-us/dynamics365/field-service/rso-optimization-goal) and [booking locks](https://learn.microsoft.com/en-us/dynamics365/field-service/booking-lock-options) informed the visible split between constraints, preserved commitments and competing objectives. The [interactive scheduling preview](https://learn.microsoft.com/en-us/dynamics365/field-service/soa-interactive-optimizations) and [schedule board](https://learn.microsoft.com/en-us/dynamics365/common-scheduler/schedule-board-filtering) informed the sequence of selection, route inspection, comparison and a separate confirmation. The interactive feature is documented by its publisher as a preview.
- The W3C [radio group pattern](https://www.w3.org/WAI/ARIA/apg/patterns/radio/), [status message guidance](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), [colour guidance](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) and [table tutorial](https://www.w3.org/WAI/tutorials/tables/) informed native controls, textual status, route line styles, visible letters, column headings and the phone agenda. All visits are accessible without selecting a map marker.
- The original Dispatch interface, figures, licence notices and AI assistance are documented in [Design notes](DESIGN.md#credits-and-licences).
