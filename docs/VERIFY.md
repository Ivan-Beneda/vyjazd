# Verification and packaging

## Checked build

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

Install the Node development dependencies with `npm ci --ignore-scripts`. Install Microsoft Edge for the browser checks. Set `PYTHON` if Python is not available as `python`. Each command that writes evidence expects a **new output directory**. The tests keep their sample books and print files there.

```sh
python -B -I tests/local.py ../checks/local
npm test
node tests/agree.mjs ../checks/agreement 12
node tests/browser.cjs ../checks/worker worker
node tests/browser.cjs ../checks/source desktop
```

To preview against a private, in-memory D1 binding on loopback use `node tests/worker-fixture.cjs`. Open the printed address. The process uses the actual route, migration and frontend. This is a local check, separate from a deployed Cloudflare database.

## Windows packaging

Use a complete Windows x64 CPython 3.14.11 installation with the documentation and licences, plus PyInstaller 6.22.3. The inspected environment had pyinstaller-hooks-contrib 2026.11. Build in an isolated Python environment. The main program itself needs no pip dependencies.

```powershell
python -B -I scripts/package.py ..\checks\windows
Get-FileHash -Algorithm SHA256 ..\checks\windows\Vyjazd-1.0.0-windows-x64.zip
Expand-Archive -LiteralPath ..\checks\windows\Vyjazd-1.0.0-windows-x64.zip -DestinationPath ..\checks\extracted
node tests/browser.cjs ..\checks\packaged desktop ..\checks\extracted\Vyjazd\Vyjazd.exe
```

The builder reruns local integration tests, verifies embedded application assets and notices, checks for common profile paths, checks the executable architecture and verifies each ZIP member against its source. The build directory also contains intermediate files and separate test databases. Distribute only the verified archive and matching checksum. The icon in `scripts/Vyjazd.ico` derives from `web/mark.svg`. To regenerate it into a new path run `node scripts/icon.cjs ../checks/mark.ico`.

## Portfolio adapter

```sh
node scripts/prepare.mjs ../checks/portfolio-pieces
```

The staging script verifies all copied bytes and generates four paths for review in a host with a Workers-compatible route environment and an existing D1 binding named `DB`.

| Destination | Purpose |
| --- | --- |
| `public/play/vyjazd/` | Static client. Serve `index.html` as the directory entry and `.mjs` as JavaScript |
| `app/api/vyjazd/route.ts` | GET metadata and POST command handler |
| `lib/labs/vyjazd/` | Server-side command rules, matching catalog and D1 adapter |
| `drizzle/0005_vyjazd.sql` | Isolated table and expiry index |

Review the migration and binding in the intended environment before applying it. The script does not change an existing site or database. Keep both rule copies in sync by re-staging after command changes.

Use `/play/vyjazd/?lang=sk` or `/play/vyjazd/?lang=en`. A same-origin embedding parent can consume `{kind:"lab-height",value}` messages after checking origin, frame source and numeric bounds. The desktop page refuses framing. Verify the hosted MIME types, CSP, D1 binding and actual embedding independently. No production deployment is implied by these local tests.
