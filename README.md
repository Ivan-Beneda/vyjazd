# Výjazd 1.2.0

Dispečing pre menšiu servisnú prevádzku. Čas posádky a rezervácia materiálu sa zapisujú spolu. Pracovný list sa uzavrie so skutočnou spotrebou. Rozhranie je dostupné v slovenčine aj angličtine.

[English guide](docs/OPERATIONS.md#english) · [Príručka](docs/OPERATIONS.md) · [Pravidlá výpočtu](docs/PLANNER.md) · [Návrh a zdroje](docs/DESIGN.md) · [Testovanie a zostavenie](docs/VERIFY.md)

**Koľko jazdy stojí jeden výjazd navyše?** Na cvičnej zmene sa posádky pôvodne presúvajú 179 minút vrátane návratov. Pri limite +60 minút má plán B priestor ešte na 31 minút jazdy. Zaradenie V–242 pri zachovaní troch navrhnutých zásahov potrebuje ďalších 47 minút. Na štvrtý výjazd treba preto **zvýšiť limit o 16 minút**.

![Výjazd 1.2. V pláne A s výmenou svietidla V–242 jazdia posádky 255 minút. To je o 47 minút viac ako v B.](docs/decision.webp)

## Naplánovať zmenu

Na prvej cvičnej zmene otvor **Plánovač** ešte pred ručným zaradením V–241. Vyber najviac šesť čakajúcich zásahov toho istého dňa. Výpočet zachová už dohodnuté termíny, preverí odbornosti, prestávky, návrat do dielní aj rezervácie skladu na ďalšie dni.

| Pri rovnakých piatich čakajúcich zásahoch | Skoré termíny A | Limit jazdy B pri +60 min |
| --- | ---: | ---: |
| Pridané zásahy | 4 | 3 |
| Jazda všetkých posádok | 255 min | 208 min |
| Z toho jazda navyše | 76 min | 29 min |
| Začiatok V–245 | 12:00 | 09:45 |
| Materiál nových termínov | 115,16 € | 84,60 € |

Na mape vyber **V–242**. Otvor **Rozdiely A a B**. Uvidíš zmenené odchody, časy práce a čo treba naložiť. Elektro potrebuje v A jeden LED modul a dva metre kábla navyše. V oboch plánoch sa vráti do dielní o 14:40.

Tlačidlom **Skúsiť bez V–244** môžeš zaradiť V–242 pri pôvodnom limite a nechať Lodenicu čakať. Oba návrhy vtedy vychádzajú na 230 minút. Zvoľ **Obnoviť pôvodný výber**. Pri B môžeš zvýšiť limit na 76 minút a pridať štvrtý zásah. Na opravu lavičky V–243 naďalej chýba latka. Skontroluj rozpis, otvor **Skontrolovať plán** a pozri si súpis materiálu. Až potvrdenie zapíše všetky termíny aj rezervácie v jednej revízii. V náhľade aj po potvrdení sú dostupné listy posádok na A4 a rozpis CSV.

## Ručné pridelenie

Pôvodný dispečing môžeš v čistej cvičnej knihe vyskúšať samostatne. Ak si už potvrdil celý plán aj s V–241, na tomto liste pokračuj odchodom posádky.

![Pôvodný dispečing 1.0 so zákazkou V–241 a trasou Vodárov.](docs/board.webp)

1. V Javorove je zaplavený podjazd. Na liste **V–241** otvor **Možnosti**. Vodári môžu odísť z Tržnice o 09:21 a na miesto prídu za deväť minút.
2. Vyber 09:30 a zaraď zásah do plánu. Potvrď odchod aj príchod. V ďalšom kroku zmeň štyri metre sacej hadice na tri.
3. Po uzavretí uvidíš v sklade 11 metrov. Dva sú viazané na iný výjazd a deväť zostáva voľných. Pracovný list má spotrebu 54,60 € vrátane filtračného koša.
4. V sklade otvor **Čo doplniť**. Jedna latka chýba na opravu lavičky a jedna do minimálnej zásoby.

Javorov, sieť ciest, posádky, ceny a časy sú vymyslené. Aplikácia neodosiela pokyny do terénu ani hlásenia mestu.

## Spustenie

**Windows x64.** Ak máš balík `Vyjazd-1.2.0-windows-x64.zip`, over kontrolný súčet, rozbaľ celý priečinok a spusti `Vyjazd.exe`. Balík nemá digitálny podpis. Pred aktualizáciou zálohuj obe knihy. Server beží len na tomto počítači. Ukončíš ho cez Ctrl+C v konzole. [Podrobné pokyny](START.txt)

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
- `web/comparison.mjs` porovná rozpisy, návraty a materiál. `web/briefing.mjs` pripraví spoločný prehľad pre obrazovku aj tlač.
- `web/optimizer.mjs` počíta oba návrhy. Zápis kontrolujú `web/dispatch.mjs` a v miestnej verzii `engine.py`.
- `scripts/prepare.mjs` pripraví klienta a moduly z `integration/` pre existujúce D1. Schéma sa oproti verzii 1.0 nemení.
- `tests/` obsahuje kontrolu plánovania, databázy, prehliadača a zhody oboch implementácií.

Na návrhu, implementácii, skúškach aj dokumentácii sa podieľal Codex. [Pôvod grafiky a licencie](docs/DESIGN.md#credits-and-licences)
