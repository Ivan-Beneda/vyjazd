# Design notes

Research and implementation review dated 27 December 2026. The references informed workflow choices. They supplied no map tiles, city records, photos, code, client names or service calls.

## A dispatcher’s questions

**Who can reach this site in time?** The [Microsoft work order guide](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-work-order) and [Salesforce scheduling policies](https://trailhead.salesforce.com/content/learn/modules/field-service-lightning-scheduling-basics/explore-scheduling) describe matching people to work and distinguishing hard rules from preferences. Here, skills, duty hours, absence, breaks, stock, overlap, travel and return to the depot are hard rules. Start time and extra driving rank the feasible options. Dispatch keeps the request, its location, its work window and the entire crew schedule visible together. The queue opens on the urgent task.

**What exactly failed?** Local public examples include [fault reports in Bratislava](https://bratislava.sk/mesto-bratislava/technicke-siete-bratislava/podnety) and the [lighting fault guide in Trnava](https://www.trnava.sk/zivotne-situacie/584/porucha-osvetlenia). A site and an asset code are different facts. A lamp, water meter or railing can be identified without a resident’s contact details. All example sites belong to fictional Javorov. These cities are independent of this project.

**Can the next crew actually take the material?** [Microsoft’s inventory overview](https://learn.microsoft.com/dynamics365/field-service/inventory-purchasing-returns-overview) separates quantities in storage, allocated stock and consumption. Výjazd postpones stock deduction until completion. A crew sheet groups pending picks by storage bin. Stock movements use whole physical units. Unit costs use integer euro cents and exclude labour, taxes and supplier ordering.

**Can it be operated without dragging?** The [W3C guidance on dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [pointer target sizes](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [modal focus](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) led to native selectors, ordinary action buttons and modal sheets with return focus. A hatched interval is travel or a break. A dashed orange outline is a tentative assignment. A committed booking has a solid block. Status and priority have visible words. The map is supplementary. The same jobs are available from the table and queue.

### What changes when the extra job fits?

The comparison was reviewed on 29 December 2026 against the sample in release 1.1.0. Its side note correctly priced the missing capacity for V–242 at 16 minutes. The operator still had to subtract the routes to discover that one proposal needed 47 minutes more driving.

- [Oracle Field Service on comparing routing runs](https://docs.oracle.com/en/cloud/saas/field-service/farcu/t-comparing-two-routing-runs.html) informed the common selection and day for A and B. A trial visibly changes that selection, and a single action restores it. The comparison retains its original revision after booking.
- [Microsoft Field Service on travel and booking time](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-with-travel-time) informed the separate departure, travel interval and work interval. Showing the previous site explains why a fixed job can acquire a new approach.
- The [route metrics reference](https://developers.google.com/maps/documentation/route-optimization/reference/rest/v1/AggregatedMetrics) distinguishes travel, service, waits and breaks. The strip deliberately compares driving including depot returns. It shows the original total, both proposals and the signed difference. A separate note explains any extra capacity needed under B.
- W3C guidance on [status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), [two-header tables](https://www.w3.org/WAI/tutorials/tables/two-headers/) and [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) informed the status region, keyed row and column headings and narrow-screen layout. The differences are available without interpreting colour or the route map. Automated checks and keyboard exercises cover selected states.

The example, calculations, graphics and code are local to the project. These references describe the underlying workflow. No external routing or optimisation service is contacted.

## Manual scheduling model

The day runs from 06:00 to 19:00. Start times snap to quarters of an hour. Work takes 15–240 minutes. A crew can have one 30-minute break and starts and ends at the depot. A visit must fit wholly within the requested work window. Fixed-duration shifts do not cross midnight. Display times are civil minutes without automatic traffic or clock-change adjustments.

1. Insert the candidate into the crew’s ordered visits for that day. Verify the work type, duty, absence and time window. A visit already under way or complete is fixed.
2. Compute travel with Dijkstra’s algorithm on the bidirectional graph. Edge cost is configured minutes, independent of coordinates. Plan each leg as late as possible before work starts. A drive that would cross the break must finish before it. Wait until after a break when the return drive would cross it.
3. Reject an overlap, a missing journey interval, a return beyond shift end or insufficient free stock. Verify the crew’s previous route when changing crews.
4. Sort feasible choices by start, then added driving relative to the same route without this visit, then crew number. The options sheet shows the earliest choice per crew and fills remaining space up to twelve choices. Manual selectors can try other quarters.
5. On dispatch check the first outstanding visit and whether that crew is already in the field. Booking, release, departure, arrival, deferral and completion append journal entries. This manual operation inserts one job into a fixed order. Version 1.1 adds a separate [multi-job planner](PLANNER.md), reviewed on 28 December 2026. Both use estimates from the same road network. Actual arrival times are outside the model.

The public sample has 15 sites, 27 road links, four crews, twelve work types and fourteen initial orders. Day one has five waiting orders. For the underpass, Waterworks leaves Market at 09:21. The nine-minute drive increases the crew’s total route by only two minutes because it also changes the following leg.

For each item, free stock is the sum of ledger movements less all booked, travelling and active holds. Editing an order excludes its own hold from the check. Items awaiting assignment do not yet hold stock. The restock list uses `max(0, pending + minimum − free)`. Negative adjustments are limited to free units. The final issue uses the confirmed quantity. The stock card and journal then refer to the same revision.

## Storage and boundaries

### Local

The Python command engine validates requests separately from the browser preview. The [SQLite transaction model](https://www.sqlite.org/lang_transaction.html) supports a write lock before reading the expected revision. The application opens `BEGIN IMMEDIATE`, loads a consistent snapshot, validates a command, writes the affected records, appends the journal and re-reads the result. A mismatch or exception rolls back the transaction. An outdated revision returns HTTP 409 with the current state.

The app has two fixed local book types. The practice book permits at most 140 edits and 38 total jobs. An additional training run can use a new data directory. Own desk starts with a depot and accepts 36 crews, 96 sites including the depot, 320 material codes and 6,000 jobs. A new site needs one to four links. Every work order accepts at most twelve material codes, each with a quantity of 1–999. Orders use one of the twelve work types. An operator can add records and correct waiting work. There is no bulk import, account administration, record erasure interface or multi-user reconciliation server.

Each read and mutation reconstructs the current snapshot including history. These caps are validation boundaries. No sustained load or capacity benchmark was performed at those sizes. Backup is a revision-checked SQLite snapshot. The books, exports and archives are readable without a password. They must be protected by the workstation.

The [standard library HTTP server](https://docs.python.org/3/library/http.server.html) binds only to 127.0.0.1. Host and origin must match the selected loopback port. State changes require a JSON request and a custom header. Requests are bounded, application request logging is disabled, and only the web assets are served. Another program running locally is inside this trust boundary. Do not expose the port through a proxy or a tunnel.

### Public sample

The frontend and D1 route share `web/dispatch.mjs` and `web/catalog.json`. The adapter takes enumerated commands with fixed field lists. It rejects custom labels, arbitrary notes, backup requests and local book names. A workspace is 16 random bytes represented as hex in session storage. Only its SHA-256 digest is used as the storage key. The workspace is a temporary namespace for fictional data, not an account. Tabs created from an opener can inherit an initial session-storage copy. Do not rely on it for confidential data.

The first accepted edit creates a row. A [bound D1 statement](https://developers.cloudflare.com/d1/worker-api/prepared-statements/) checks the expected revision for later writes. The update requires a matching revision and an unexpired row. Access expires six hours after the last edit. Expiry makes a row reusable. It does not schedule physical deletion. Storage is limited to 768 rows and 131,072 bytes of JSON per row. The edit and order limits match the local practice book. A full table can refuse new starts until a slot expires. Hosting administrators should plan request limits and monitoring separately. Authentication and public-rate enforcement are outside this example.

If metadata cannot be loaded on static hosting, the prominently marked temporary mode runs the same sample rules in memory. Refreshing discards those in-memory edits. Once connected, a failed write reports an error. It never silently switches to the temporary copy. Desktop launch requires the local API.

## Export and display

The [MDN print guide](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_media_queries/Printing) informed separate A4 styles and a print-only document tree. The browser controls the PDF destination and any extra headers. The original Dispatch printouts show confirmed assignments even when a manual change is in preview. The Planner sheets show the selected scenario and explicitly label its status, date, revision and comparison. Use **Confirm plan** before issuing a crew sheet for a proposed visit.

CSV uses UTF-8 with a byte order mark, CRLF line endings and doubled inner quotes. English uses comma separation following [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180). Slovak uses a semicolon for local spreadsheet imports. The writer strips control characters from text and prefixes leading formula operators with an apostrophe in quoted strings. Actual negative numeric quantities remain numbers. See [OWASP on CSV formula injection](https://owasp.org/www-community/attacks/CSV_Injection). Spreadsheet import and re-saving rules vary, so import untrusted columns explicitly as text.

## Credits and licences

- The implementation, test scenarios, visual system, SVG road plan, symbols, launcher mark, sample records and copy were developed with OpenAI Codex assistance. The checked screenshot in `docs/board.webp` is an actual Edge render of the local Worker fixture. It contains only fictional records. It is not evidence of municipal adoption.
- Codex assisted with the 1.1 planner, comparison view, local and Worker validation, independent test cases, operating guide, build and capture scripts. `docs/shift.webp` comes from a real Edge session running the staged client and local Worker against the original D1 schema. It shows a synthetic exercise. The [planning references](PLANNER.md#research-and-interface-choices) informed design decisions. There is no dependency on their optimisation services.
- Codex assisted with the 1.2 field comparison, capacity checks, reversible trials, print styles, tests, documentation and capture process. `docs/decision.webp` and `docs/compare-en.webp` show the SK and EN client in Microsoft Edge, using fictional Javorov data on a local Worker with a fresh test database. The 1.1 image remains available in `docs/shift.webp`.
- [IBM Plex Sans](https://fontsource.org/fonts/ibm-plex-sans) and [IBM Plex Mono](https://fontsource.org/fonts/ibm-plex-mono) are self-hosted IBM font subsets from the existing public portfolio assets. Their SIL Open Font License texts are under `web/fonts/`.
- The Windows folder carries the installed [CPython licence and credits](https://docs.python.org/3.14/license.html), including Microsoft Distributable Code notices, and the [PyInstaller licence and bootloader exception](https://pyinstaller.org/en/stable/license.html). The source of [SQLite](https://sqlite.org/copyright.html) is in the public domain.
- Version-matched licence files for [OpenSSL 3.5.10](https://github.com/openssl/openssl/blob/openssl-3.5.10/LICENSE.txt), [zlib-ng 2.2.5](https://github.com/zlib-ng/zlib-ng/blob/2.2.5/LICENSE.md) and [expat 2.11.0](https://github.com/libexpat/libexpat/blob/R_2_11_0/expat/COPYING) are in `docs/notices/`. Packaging verifies their hashes. Recheck notices if changing the Windows interpreter.
- Playwright, axe-core, esbuild, Sharp and [Miniflare](https://developers.cloudflare.com/workers/testing/miniflare/storage/d1/) are development tools. They are absent from the shipped runtime.
