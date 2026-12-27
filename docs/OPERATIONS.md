# Príručka / Operating guide

## Slovensky

### Príprava vlastnej prevádzky

Spusti `Vyjazd.exe` a v hornej lište vyber **Cvičná zmena → Vlastná prevádzka**. Obe knihy sa ukladajú samostatne. Návrat do cvičnej zmeny nič nezmení vo vlastnej knihe.

1. Pridaj posádku. Zadaj názov tímu, aspoň jednu odbornosť, pravidelný začiatok a koniec služby a prípadnú polhodinovú prestávku. Voľno sa vyznačuje podľa dátumu. Ak posádka už má priradenú prácu, voľno je blokované.
2. V **Posádkach** vytvor miesto. Klikni do schémy alebo vyplň súradnice. Zadaj aspoň jedno obojsmerné spojenie a minúty jazdy. Rozmiestnenie bodov slúži na orientáciu. Odhad jazdy určuje súčet minút na najrýchlejšej trase. Nové spojenie môže zmeniť aj trasy medzi staršími miestami.
3. V **Sklade** zadaj položku, regál, jednotku, cenu, počiatočné množstvo a minimálnu zásobu. Stav sa mení príjmom, vrátením, vyradením alebo uzavretím zásahu. Cenu existujúcej položky zachovaj. Pre inú cenu vytvor novú položku s odlišným označením.
4. Pri založení zásahu nastav miesto, odbornosť cez typ práce, deň, časové okno a trvanie. Priraď položky zo skladu. Nepridávaj osobné údaje. Vlastný čakajúci zásah sa dá opraviť cez **Upraviť zásah**. Ak je v pláne, najprv ho vráť medzi čakajúce.

### Zmena v teréne

- Otvor zásah na mape, v rade alebo podľa čísla v zozname. Pri viacerých zásahoch v rovnakom mieste opakovaný výber značky prepne na ďalší.
- Pri čakajúcom zásahu pozri návrh. V časti **Možnosti** porovnaj odchody a prírastok času jazdy. Výber je náhľad, potvrď ho tlačidlom **Zaradiť do plánu**.
- Na počítači môžeš zásah potiahnuť na riadok posádky. Platné pustenie priamo zapíše termín. Klepnutie na prázdnu časť časovej osi iba pripraví návrh. Na dotykovej obrazovke môžeš vždy použiť výber posádky a času.
- Vyslanie posádky je možné až po predchádzajúcom zásahu. **Odložiť zásah** vráti rozbehnutý list medzi čakajúce, uvoľní posádku aj rezerváciu a zaznamená dôvod. Nepoužívaj odklad, ak už treba odpísať materiál. Skutočnú spotrebu zaúčtuješ pri dokončení.
- Over skutočnú spotrebu a výsledok. Riadok nepoužitého materiálu vynechaj. Po uzavretí sa list uzamkne. Položky, ktoré sa skutočne vrátili na sklad, eviduj samostatným pohybom.

### Sklad, výstupy a riešenie chýb

- **Fyzicky** je súčet všetkých pohybov. **Viazané** patrí k zásahom v pláne, na ceste alebo na mieste. **Voľné** je rozdiel. Vyradením nesmieš minúť rezerváciu na inú prácu.
- **Čo doplniť** počíta dopyt čakajúcich zásahov cez všetky dni a minimum skladu. Výsledok môžeš uložiť ako CSV. Príjem zapisuj až po dodaní. Jeden pohyb má najviac 999 jednotiek.
- Tlačiareň pri zásahu otvorí pracovný list. Tlačiareň pri pláne otvorí denný rozpis. V **Posádkach → Trasa** vytlačíš cestu aj vychystávací zoznam pre zásahy čakajúce na vyslanie. Na uloženie PDF vyber v tlačovom dialógu A4, orientáciu na výšku a vypni hlavičky prehliadača.
- **Export CSV** vyberie všetky stránky podľa aktívnych filtrov. Slovenská verzia používa bodkočiarku, anglická čiarku. Cena v súbore je v centoch. Importuj identifikátory a poznámky ako text.
- Ak kolega zmení knihu v inom okne, starší úkon sa odmietne. Skontroluj nový stav a podľa potreby ho zadaj znova. Po strate spojenia najprv obnov údaje a over posledný zápis v denníku. Načítaj stav pred ďalším pokusom, aby si nezopakoval už uložený pohyb.
- Čas zápisu v **Denníku** pochádza zo zariadenia alebo servera a zobrazuje sa v lokálnom pásme. Plán používa zadaný prevádzkový deň. Cvičná zmena sa začína 11. júna 2026.

### Záloha

Pod názvom knihy otvor **Zálohovať aktuálnu knihu**. Vznikne čitateľná databáza SQLite. Pred aktualizáciou zálohuj obe knihy zvlášť. Predvolený priečinok je `%LOCALAPPDATA%\Vyjazd`, mimo Windows pri chýbajúcej premennej `~/.local/share/Vyjazd`.

Na overenie vlastnej zálohy vytvor nový prázdny priečinok. Ulož doň kópiu zálohy vlastnej prevádzky pod názvom `vyjazd-own.sqlite3` alebo kópiu cvičnej knihy ako `vyjazd-sample.sqlite3`. Používaj iba vlastné dôveryhodné zálohy. Program spusti s parametrom `--data-dir` a cestou k novému priečinku. Skontroluj revíziu a posledné zápisy. Pôvodný priečinok zostane zachovaný. Knihy sa nezlučujú.

## English

### First use

Run `Vyjazd.exe` and select **EN**. Open **Practice shift → Own desk**. Both books persist in separate SQLite files. Add a crew with skills and duty hours, place sites on the sketch, then enter stock with unit prices and a minimum quantity. Coordinates only affect the diagram. Travel uses the fastest combination of the configured two-way links. New shortcuts can change route estimates.

Try the practice shift first. Book V–241 at 09:30 with Waterworks. Dispatch, confirm arrival and complete it with three metres of hose and one filter basket. The order costs €54.60. Eleven metres remain on hand, two are reserved and nine are available. **Stock → Restock list** shows one bench slat missing for an order and another needed to restore minimum stock.

### Shift operations

- A job starts in the waiting queue. **Options** lists qualified openings, departure times and the incremental driving time. Choose one and confirm **Book job**. Dragging a job to a valid lane commits immediately. Clicking an empty lane only previews the start time.
- For keyboard use, move with Tab and Shift+Tab. Use arrow keys in the crew and time selectors, then Enter on the booking button. Escape closes a sheet or the queue search. Touch users have the same selectors. Scroll inside the schedule and wide tables.
- A crew must complete or reschedule the earlier visit before departure. Use **Defer job** to return an interrupted visit to the queue and free its holds. If material has already been consumed, record actual usage on completion. Omit unused lines. A completed order is locked.
- To correct a local waiting job, choose **Edit job**. Release a booking first if needed. Review duration and materials after changing the work type. Crew hours repeat daily. Mark days off before booking that crew.
- In **Stock**, only free quantities may be written off. Receipts and returns increase physical stock. The restock worksheet combines all waiting orders with stock minima. A receipt records an actual delivery. The app does not contact suppliers.
- Print the day roster, individual work order or crew route and pick list. Use the browser’s PDF destination with A4 portrait and browser headers and footers disabled. CSV includes all pages matching the active filters. English uses commas, Slovak uses semicolons. Prices are integer cents. Import identifiers and notes as text.

### Recovery

A stale request is refused and the current book is shown. Recheck the journal before repeating any operation, especially after an interrupted connection. Journal timestamps use the viewing device’s time zone. Shift times refer to the selected civil day.

Back up the two books separately in the book selector. These files are readable SQLite databases. Keep them private. To check a trusted backup, put a copy in a new empty directory as `vyjazd-own.sqlite3` or `vyjazd-sample.sqlite3`. Launch `Vyjazd.exe --data-dir <new-folder> --book own --lang en` for the personal book. For the sample use `--book sample`. Verify the revision and latest entries. This leaves the original directory intact.

The Windows server listens on a loopback port until stopped with Ctrl+C. There is no LAN access, account system, live GPS or outbound dispatch channel. Use a trusted single workstation. The temporary public sample accepts only fictional records and has no access to the local books.
