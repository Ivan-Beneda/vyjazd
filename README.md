# Výjazd

Dispečing pre menšiu servisnú prevádzku. Čas posádky a rezervácia materiálu sa zapisujú spolu. Pracovný list sa uzavrie so skutočnou spotrebou. Rozhranie je dostupné v slovenčine aj angličtine.

[English guide](docs/OPERATIONS.md#english) · [Príručka](docs/OPERATIONS.md) · [Návrh a zdroje](docs/DESIGN.md) · [Testovanie a zostavenie](docs/VERIFY.md)

![Rozpis posádok, trasa Vodárov a pracovný list V–241 v cvičnej zmene.](docs/board.webp)

## Prvá zmena

1. V Javorove je zaplavený podjazd. Na liste **V–241** otvor **Možnosti**. Vodári môžu odísť z Tržnice o 09:21 a na miesto prídu za deväť minút.
2. Vyber 09:30 a zaraď zásah do plánu. Potvrď odchod aj príchod. V ďalšom kroku zmeň štyri metre sacej hadice na tri.
3. Po uzavretí uvidíš v sklade 11 metrov. Dva sú viazané na iný výjazd a deväť zostáva voľných. Pracovný list má spotrebu 54,60 € vrátane filtračného koša.
4. V sklade otvor **Čo doplniť**. Jedna latka chýba na opravu lavičky a jedna do minimálnej zásoby.

Javorov, sieť ciest, posádky, ceny a časy sú vymyslené. Aplikácia neodosiela pokyny do terénu ani hlásenia mestu.

## Spustenie

**Windows x64.** Ak máš balík `Vyjazd-1.0.0-windows-x64.zip`, over kontrolný súčet, rozbaľ celý priečinok a spusti `Vyjazd.exe`. Balík nemá digitálny podpis. Server beží len na tomto počítači. Ukončíš ho cez Ctrl+C v konzole. [Podrobné pokyny](START.txt)

**Zo zdrojového kódu.** Treba CPython so SQLite a podporou `Connection.serialize`. Overená verzia je 3.14.11. Na spustenie miestnej aplikácie netreba inštalovať balíky cez pip ani npm.

```sh
python -B server.py
python -B server.py --lang en --book own --data-dir ../vyjazd-private
```

Vyber jeden príkaz. Prvý otvorí cvičnú zmenu. Druhý používa samostatný priečinok a prázdnu knihu v angličtine. Pre citlivé súbory používaj chránený priečinok mimo zdrojového kódu.

## Dve prostredia

| | Miestna aplikácia | Verejná ukážka |
| --- | --- | --- |
| Údaje | Dve knihy SQLite v počítači | Vymyslené údaje Javorova |
| Vlastné miesta, posádky, materiál | Áno, vo vlastnej prevádzke | Pevný číselník |
| Uloženie | Trvalé súbory a ručná záloha | Dočasná relácia D1 alebo označený režim v pamäti |
| Výstupy | Tlač na A4, PDF cez prehliadač, CSV, SQLite | Tlač na A4, PDF cez prehliadač, CSV |
| Sieť | Iba lokálny server | Statická stránka a rovnaký pôvod pre API |

Miestna verzia je určená pre dôveryhodné pracovisko. Nemá používateľské účty, šifrovanie databázy ani živú polohu. Časy jázd sú odhady v zadanej sieti. Prístup do knihy si chráň na úrovni počítača. Eviduj technické údaje bez mien a kontaktov.

## Kód

- `web/` obsahuje rozhranie, pôvodnú mapu v SVG, kontrolu plánu, vzorové dáta a tlačové zostavy.
- `server.py`, `engine.py`, `database.py` a `schema.sql` tvoria miestnu aplikáciu.
- `integration/` a `scripts/prepare.mjs` pripravia súbory pre web a samostatnú migráciu D1.
- `tests/` obsahuje kontrolu plánovania, databázy, prehliadača a zhody oboch implementácií.

Na návrhu, implementácii, skúškach aj dokumentácii sa podieľal Codex. [Pôvod grafiky a licencie](docs/DESIGN.md#credits-and-licences)
