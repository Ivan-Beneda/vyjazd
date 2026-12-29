# Verification and packaging

## Checked build 1.2.0

Checked on 29 December 2026 on Windows x64. The starting revision for 1.1.0 was `5bd8b652a941539eff42d2b497278fed61ba5b59`. Microsoft Edge 159.0.4402.78, Node 24.22.3, npm 11.6.2, CPython 3.14.11, SQLite 3.50.4 and PyInstaller 6.22.3 ran against isolated, fictional data. The old planner at +60 already reported the 16-minute shortfall. Comparing 255 and 208 required a separate subtraction.

| Check | Result |
| --- | --- |
| Rules | All 36 Node tests passed, including five local D1 checks. All 10 Python tests passed. The two command implementations agreed on 9,266 commands across 32 manual and 32 planning traces, including 5,134 accepted and 4,132 refused |
| Search | Independent enumeration covered 1,280 small networks, 12,694 subset and strategy pairs, and 7,680 selected plans. The comparison test checked 6,400 A/B pairs at caps of 0, 8, 19, 41 and 98 minutes |
| Cap decisions | 2,038 warnings checked against the first winning plan for each integer minute. In 415 cases a higher cap alone never selected the job. In 143 cases the winning cap was higher than the minimum and in 103 the first win meant dropping a previously selected job. All 140 offered swaps agreed with fresh optimisation |
| Ties | 5,023 pairs had equal totals and matching starts in these cases. Another 184 pairs changed a trip involving a crew with unchanged driving minutes. The comparison examines actual legs and returns even when the crew total is equal |
| Real entry points | Separate manual and shift exercises passed against local D1, the Python launcher and the extracted Windows executable. The staged Worker was checked again with five D1 cases and both browser exercises using the files from `scripts/prepare.mjs` |
| Input and layout | Both languages at 40 planner widths from 320 to 1,920 px. Edge touch emulation, arrow keys, focus after a dialog, trial and restore, edited limits, interrupted response, stale revision, same-origin frame and temporary memory mode. No axe-core 4.14.1 violations reported for the tested states and configured rules |
| A4 and CSV | The six primary browser runs generated 47 A4 pages in total. The three planner runs each produced a five-page preview, a five-page confirmation and one comparison page per language. The six planner CSVs had 18 records of 29 fields each. Summed driving and material cents were 208 and 8,460 for B, 255 and 11,516 for A |
| Browser print command | In separate empty books per language, local Worker and extracted EXE produced the same page text across 22 pages each. Scenarios covered a pending cap, +60, trial, +75, +76, the confirmed comparison and the full four-visit issue. Only an instruction appeared with an unapplied cap |
| File compatibility | The 1.1.0 source exercised an example ledger and an own-book export, both at revision 7. A new copy of each opened under the extracted 1.2.0 EXE. Both snapshots were backed up, opened again from copies and compared field by field. The recorded jobs, movements, holds and journal survived. SQLite quick checks passed and `user_version` remained 1 |
| Windows ZIP | All 101 extracted files matched the inspected archive, including all 30 client files. Two new modules were added to the 1.1 layout. Product version 1.2.0. No user book is included |

The checked `Vyjazd-1.2.0-windows-x64.zip` is 11,256,838 bytes. SHA-256 is `2db78bb7a741f541f211b8d03284c378709ad9067d42282080105842c165749b`. The binary is unsigned. A rebuild may have a different hash. Compare a download with the checksum shipped for that specific build.

These checks opened the printed loopback address with `--no-browser --stdin-stop`. They did not exercise the default-browser association, an installed printer, an actual handset, a screen reader or any production Worker. The timing model concerns a fictional route network. The finite enumeration does not establish a performance guarantee for all possible books.

### Reproduce the decision

1. Use a fresh practice book, open Planner, select B and V–242. The original fleet has 179 minutes. At +60, A shows 255 and B shows 208. The +47 route difference and 16-minute shortfall remain visible together. In **Compare A and B**, follow V–245 and verify 12:00 versus 09:45.
2. Select V–242 again and **Try without V–244**. Compare the tied 230-minute plans and restore the selection. Enter 75 without applying it. Print preview should ask for confirmation of the cap. Press Escape and verify the applied value is 60. Apply 75 and check that one minute is missing while the difference stays 47.
3. Apply 76. Both proposals should show 255 minutes and four new visits. Confirm B once, then check the comparison at revision 0 → 1. Print the confirmation and the four crew sheets. The still-waiting job needs stock. Repeat with a fresh book in the second language.

## Historical build 1.1.0

Inspected on 28 December 2026 on Windows 11 x64. CPython 3.14.11, SQLite 3.50.4, Node 24.22.3, PyInstaller 6.22.3 and Microsoft Edge 159.0.4402.78. Synthetic books in fresh, isolated directories. The build started from `113205c8c2df4295917d19083e7d7650a924348e`. That identifier refers to the 1.0.0 baseline.

| Check | Result |
| --- | --- |
| Python local integration | 10 passed. A forced error after writing the third of four new visits left every row and the revision unchanged. In a separate race one of four shift writers succeeded |
| Node | 28 tests passed including five D1 cases on local workerd. First-write and update races each produced a single successful group. A changed revision rejected an old preview |
| Independent planner comparison | 1,280 seeded 3–6 job problems. All 12,694 feasible subset and strategy scores matched. All 7,680 selected plans matched, including priority counts and tie breaks |
| Python / JavaScript state agreement | 32 manual traces and 32 shift traces. All 9,266 canonical state checks matched, including 5,134 accepted commands and 4,132 refusals |
| Browser | Manual and planner flows in both languages passed against local D1, source Python and the executable extracted from the ZIP. Exercises included drag, keyboard, stale previews, broken responses, a second group and manual completion |
| Layout | 40 planner widths per language from 320 to 1,920 px. Edge touch emulation, narrow agenda, keyboard, modal return focus, same-origin frame resize, in-memory sample and automated axe-core checks passed on inspected states |
| Print and CSV | 41 A4 pages checked across the six browser runs. Each planner run produced a Slovak five-page preview and English five-page confirmation. Six CSV exports each had 18 records and 29 columns. Totals were 208 min / 8,460 cents for B and 255 min / 11,516 cents for A |
| Compatibility | Both synthetic books backed up with 1.0 opened in fresh 1.1 directories with matching state. The sample went from revision 2 to 3 with four new assignments. Own desk went from 5 to 6 with two. Source backups were retained. Six integrity and foreign-key checks passed with the original layout and `user_version = 1` |
| Portfolio pieces | All 32 staged files matched their sources. The staged API ran in a local Worker using the original schema. The embedded planner confirmed four jobs per language, one revision per exercise, and resized between 320 and 1,920 px |
| Delivery | 99 extracted files matched the inspected package. Product version 1.1.0. The archive and extracted launch were checked separately from source execution |

`tests/oracle.test.mjs` enumerates every skip, eligible crew and quarter-hour start for a small synthetic network. It obtains shortest times independently with Floyd–Warshall and tries integer-minute departures for each leg. It compares all feasible job subsets before applying each of five caps and the uncapped policy. These fixtures exercise different service windows, skills, holidays, work already under way, breaks, common stock and competing holds on another day. A separate regression covers a visit that makes an otherwise impossible uninterrupted journey feasible by splitting the drive around a break.

The inspected `Vyjazd-1.1.0-windows-x64.zip` is 11,246,423 bytes. Its SHA-256 is `d6d5c6781c3b19956bdfd7773f8ad59820dbbbc303f2497e72f2cc5b312507be`. The executable is unsigned. Use the checksum from the same release. The tests opened the actual loopback URL printed with `--no-browser --stdin-stop`. Automatic default-browser launch, physical handsets, screen readers, printers and a live hosting environment were outside these checks. Compatibility was exercised from 1.0 backups into 1.1 only.

## Historical build 1.0.0

Inspected on 27 December 2026 with Windows 11 x64, CPython 3.14.11, SQLite 3.50.4, Node 24.22.3 and Microsoft Edge 159.0.4402.78. Synthetic data only.

| Check | Result |
| --- | --- |
| Python local integration | 8 passed, including concurrent startup, six competing writers, rollback, backup integrity, input boundaries and waiting-order corrections |
| Node planning, stock and reports | 13 passed |
| D1 adapter on local workerd | 4 passed, including startup without writes, a concurrent insert, stale revisions and expired-slot reuse |
| Independent implementation comparison | 12 sequences of 230 requests. 1,511 accepted and 1,249 rejected. Canonical full-state digests matched after all 2,760 attempts |
| Browser | Worker-backed sample and the extracted Windows application passed their respective scenarios |
| A4 documents | Roster, completed order, crew pick list and an English local order each produced one page in the tested scenarios |
| Accessibility | Keyboard exercises and automated axe-core checks passed on the inspected states. Mobile touch was emulated in Edge. No screen-reader certification or physical handset test |
| Delivery | 96 extracted files matched the inspected build. The executable was launched from that extraction and exercised against an empty isolated data folder |

The browser checks cover both rejected and accepted drops, keyboard dispatch, modified consumption, an overdraw attempt, delivery, a duplicate material row, a day off, a deferred order, CSV, PDF, language switching, an interrupted request and a stale writer. The Worker test also checks touch, 320–1,600 pixel widths, an embedded same-origin frame and a disconnected static demo. The desktop path exercises a new custom road network, a 23-minute two-leg route, independent books, text escaping and a downloadable SQLite snapshot. The launcher used `--no-browser --stdin-stop` and Edge opened the URL printed by the real process. Automatic opening through the user’s default browser was not exercised.

The checked archive is `Vyjazd-1.0.0-windows-x64.zip`, 11,218,622 bytes. SHA-256 for this particular build is `059aefa4d73f320b5387fc3cfefa036f38fae96b4fa249f869340627ba3e1bce`. The binary is unsigned. Rebuilds can differ due to timestamps and tooling. Verify a downloaded release with its matching checksum.

## Repeat the checks

Use an isolated checkout with Node 22.16 or later. Install the Node development dependencies with `npm ci --ignore-scripts`. On Windows the SQLite path can be too long for Miniflare in deeply nested workspaces. In that case point `VYJAZD_D1_ROOT` at a short, writable, local folder reserved for tests. The fixture creates a fresh child per Worker. Keep all fixture files out of the source tree. Install Microsoft Edge for the browser checks. Set `PYTHON` if Python is not available as `python`. Each command that writes evidence expects a **new output directory**. The tests keep their sample books and print files there.

```sh
python -B -I tests/local.py ../checks/local
npm test
node tests/agree.mjs ../checks/agreement 32
node tests/browser.cjs ../checks/worker worker
node tests/browser.cjs ../checks/planner-worker worker --shift
node tests/browser.cjs ../checks/source desktop
node tests/browser.cjs ../checks/planner-source desktop --shift
```

For a backup check, start the previous release in a separate directory with fictional orders. Export each book through its selector and record its current revision, journal, jobs and balances. Follow the [restore instructions](OPERATIONS.md#recovery) on fresh copies with the new executable. Check the same values before adding a group. Export again and check each duplicate with SQLite `PRAGMA integrity_check`, `PRAGMA foreign_key_check` and `PRAGMA user_version`. Keep the older originals separate.

To preview against a fresh local D1 binding on loopback use `node tests/worker-fixture.cjs`. Open the printed address. The process uses the actual route, migration and frontend. This is a local check, separate from a deployed Cloudflare database.

## Windows packaging

Use a complete Windows x64 CPython 3.14.11 installation with the documentation and licences, plus PyInstaller 6.22.3. The inspected environment had pyinstaller-hooks-contrib 2026.11. Build in an isolated Python environment. The main program itself needs no pip dependencies.

```powershell
python -B -I scripts/package.py ..\checks\windows
Get-FileHash -Algorithm SHA256 ..\checks\windows\Vyjazd-1.2.0-windows-x64.zip
Expand-Archive -LiteralPath ..\checks\windows\Vyjazd-1.2.0-windows-x64.zip -DestinationPath ..\checks\extracted
node tests/browser.cjs ..\checks\packaged desktop ..\checks\extracted\Vyjazd\Vyjazd.exe
node tests/browser.cjs ..\checks\planner-packaged desktop ..\checks\extracted\Vyjazd\Vyjazd.exe --shift
```

The builder reruns local integration tests, verifies embedded application assets and notices, checks for common profile paths, checks the executable architecture and verifies each ZIP member against its source. The build directory also contains intermediate files and separate test databases. Distribute only the verified archive and matching checksum. The icon in `scripts/Vyjazd.ico` derives from `web/mark.svg`. To regenerate it into a new path run `node scripts/icon.cjs ../checks/mark.ico`.

## Portfolio adapter

```sh
node scripts/prepare.mjs ../checks/portfolio-pieces
```

The staging script verifies all 34 copied files in three destinations for a host with a Workers-compatible route environment and an existing D1 binding named `DB`.

| Destination | Purpose |
| --- | --- |
| `public/play/vyjazd/` | Static client. Serve `index.html` as the directory entry and `.mjs` as JavaScript |
| `app/api/vyjazd/route.ts` | GET metadata and POST command handler |
| `lib/labs/vyjazd/` | Server-side command rules, matching catalog and D1 adapter |

The 1.0 schema in `integration/drizzle/0005_vyjazd.sql` remains in the source tree for the isolated fixture. It is unchanged and excluded from staging. No migration is part of this upgrade. The script does not change an existing site or database. Keep both rule copies in sync by re-staging after command changes. When upgrading from 1.1 the D1 logic, route and command contract stay the same.

For a separate staging check, set `VYJAZD_STAGE` to the absolute path of the new directory created by `scripts/prepare.mjs`. Only point it at trusted, local test output. The fixture then bundles the staged route and its relative imports directly, serves the staged client and still uses a fresh test database. Run these commands in a dedicated PowerShell process after staging.

```powershell
$env:VYJAZD_STAGE = (Resolve-Path -LiteralPath ..\checks\portfolio-pieces).Path
node --test tests/d1.cjs
node tests/browser.cjs ..\checks\stage-dispatch worker
node tests/browser.cjs ..\checks\stage-shift worker --shift
```

Use `/play/vyjazd/?lang=sk` or `/play/vyjazd/?lang=en` for Dispatch. Append `&view=shift` to open the planner directly. A same-origin embedding parent can consume `{kind:"lab-height",value}` messages after checking origin, frame source and numeric bounds. The desktop page refuses framing. Verify the hosted MIME types, CSP, D1 binding and actual embedding independently. No production deployment is implied by these local tests.
