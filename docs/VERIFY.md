# Verification and packaging

## Checked build 1.1.0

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

Use an isolated checkout with Node 22.16 or later. Install the Node development dependencies with `npm ci --ignore-scripts`. On Windows use a short local temporary path for Miniflare when the checkout is deeply nested. Install Microsoft Edge for the browser checks. Set `PYTHON` if Python is not available as `python`. Each command that writes evidence expects a **new output directory**. The tests keep their sample books and print files there.

```sh
python -B -I tests/local.py ../checks/local
npm test
node tests/agree.mjs ../checks/agreement 32
node tests/browser.cjs ../checks/worker worker
node tests/browser.cjs ../checks/planner-worker worker --shift
node tests/browser.cjs ../checks/source desktop
node tests/browser.cjs ../checks/planner-source desktop --shift
```

For a backup check, start 1.0 in a separate directory with fictional orders. Export each book through its selector and record its current revision, journal, jobs and balances. Follow the [restore instructions](OPERATIONS.md#recovery) on fresh copies with the new executable. Check the same values before adding a group. Export again and check each duplicate with SQLite `PRAGMA integrity_check`, `PRAGMA foreign_key_check` and `PRAGMA user_version`. Keep the older originals separate.

To preview against a private, in-memory D1 binding on loopback use `node tests/worker-fixture.cjs`. Open the printed address. The process uses the actual route, migration and frontend. This is a local check, separate from a deployed Cloudflare database.

## Windows packaging

Use a complete Windows x64 CPython 3.14.11 installation with the documentation and licences, plus PyInstaller 6.22.3. The inspected environment had pyinstaller-hooks-contrib 2026.11. Build in an isolated Python environment. The main program itself needs no pip dependencies.

```powershell
python -B -I scripts/package.py ..\checks\windows
Get-FileHash -Algorithm SHA256 ..\checks\windows\Vyjazd-1.1.0-windows-x64.zip
Expand-Archive -LiteralPath ..\checks\windows\Vyjazd-1.1.0-windows-x64.zip -DestinationPath ..\checks\extracted
node tests/browser.cjs ..\checks\packaged desktop ..\checks\extracted\Vyjazd\Vyjazd.exe
node tests/browser.cjs ..\checks\planner-packaged desktop ..\checks\extracted\Vyjazd\Vyjazd.exe --shift
```

The builder reruns local integration tests, verifies embedded application assets and notices, checks for common profile paths, checks the executable architecture and verifies each ZIP member against its source. The build directory also contains intermediate files and separate test databases. Distribute only the verified archive and matching checksum. The icon in `scripts/Vyjazd.ico` derives from `web/mark.svg`. To regenerate it into a new path run `node scripts/icon.cjs ../checks/mark.ico`.

## Portfolio adapter

```sh
node scripts/prepare.mjs ../checks/portfolio-pieces
```

The staging script verifies all 32 copied files in three destinations for a host with a Workers-compatible route environment and an existing D1 binding named `DB`.

| Destination | Purpose |
| --- | --- |
| `public/play/vyjazd/` | Static client. Serve `index.html` as the directory entry and `.mjs` as JavaScript |
| `app/api/vyjazd/route.ts` | GET metadata and POST command handler |
| `lib/labs/vyjazd/` | Server-side command rules, matching catalog and D1 adapter |

The 1.0 schema in `integration/drizzle/0005_vyjazd.sql` remains in the source tree for the isolated fixture. It is unchanged and excluded from staging. No migration is part of this upgrade. The script does not change an existing site or database. Keep both rule copies in sync by re-staging after command changes. Update the client and route together so the Worker recognises the new shift command.

Use `/play/vyjazd/?lang=sk` or `/play/vyjazd/?lang=en` for Dispatch. Append `&view=shift` to open the planner directly. A same-origin embedding parent can consume `{kind:"lab-height",value}` messages after checking origin, frame source and numeric bounds. The desktop page refuses framing. Verify the hosted MIME types, CSP, D1 binding and actual embedding independently. No production deployment is implied by these local tests.
