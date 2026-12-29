# Príručka / Operating guide

## Slovensky

### Príprava vlastnej prevádzky

Spusti `Vyjazd.exe` a v hornej lište vyber **Cvičná zmena → Vlastná prevádzka**. Obe knihy sa ukladajú samostatne. Návrat do cvičnej zmeny nič nezmení vo vlastnej knihe.

1. Pridaj posádku. Zadaj názov tímu, aspoň jednu odbornosť, pravidelný začiatok a koniec služby a prípadnú polhodinovú prestávku. Voľno sa vyznačuje podľa dátumu. Ak posádka už má priradenú prácu, voľno je blokované.
2. V **Posádkach** vytvor miesto. Klikni do schémy alebo vyplň súradnice. Zadaj aspoň jedno obojsmerné spojenie a minúty jazdy. Rozmiestnenie bodov slúži na orientáciu. Odhad jazdy určuje súčet minút na najrýchlejšej trase. Nové spojenie môže zmeniť aj trasy medzi staršími miestami.
3. V **Sklade** zadaj položku, regál, jednotku, cenu, počiatočné množstvo a minimálnu zásobu. Stav sa mení príjmom, vrátením, vyradením alebo uzavretím zásahu. Cenu existujúcej položky zachovaj. Pre inú cenu vytvor novú položku s odlišným označením.
4. Pri založení zásahu nastav miesto, odbornosť cez typ práce, deň, časové okno a trvanie. Priraď položky zo skladu. Nepridávaj osobné údaje. Vlastný čakajúci zásah sa dá opraviť cez **Upraviť zásah**. Ak je v pláne, najprv ho vráť medzi čakajúce.

### Plánovač zmeny

Pri prvom otvorení cvičnej knihy má Javorov 11. júna 2026 deväť pridelených listov a päť čakajúcich. Vlastné alebo predtým upravené knihy môžu mať iné výsledky.

1. Otvor **Plánovač**. Zaškrtni najviac šesť čakajúcich zásahov jedného dňa. Výber čísla otvorí podrobnosti. Zmenou zaškrtnutia prepočítaš obidva plány. Pôvodný rozpis má spolu 179 minút jazdy.
2. **A · Skoré termíny** zoradí štyri ďalšie zásahy s 76 minútami jazdy navyše. **B · Limit jazdy** pri limite 60 minút pridá tri zásahy a 29 minút jazdy. Limit platí pre všetky posádky spolu. Pevný limit môže zabrániť aj zaradeniu súrneho zásahu.
3. Vyber **V–245** a porovnaj časy 12:00 a 09:45. Plná čiara patrí zvolenému plánu, prerušovaná druhému návrhu. V rozpise otvor názov posádky a skontroluj odchody, prácu, prestávku a návrat. Na úzkej obrazovke sú termíny pod sebou. Zoznam zásahov funguje aj bez mapy.
4. Vyber **V–242** a otvor **Rozdiely A a B**. Elektro v A jazdí 101 minút, v B 54. Súčet za štyri posádky je 255 a 208 minút. Rozdiel **47 minút** sa celý týka tejto posádky. B má do limitu ešte 31 minút. Ak si ponecháš jeho tri termíny a pridáš V–242, prírastok oproti pôvodným trasám bude +76 minút, **16 minút nad limitom**. Zvoľ **Rozdiely na A4**, ak chceš tieto možnosti prejsť s dispečerom.
   - Vráť sa k zákazke. Cez **Skúsiť bez V–244** prever, čo sa dá vybaviť pri +60. Oba plány teraz potrebujú 230 minút. Objednávka na Lodenici ostáva čakať. Skúška nič nezapisuje. Stlač **Obnoviť pôvodný výber**, kým nezmeníš zoznam, deň alebo knihu.
   - Vyber **Nastaviť B na +76 min** alebo zadaj limit a stlač **Použiť**. Plán sa prepočíta. Pri **V–243** limit nepomôže, na lavičku chýba jedna latka.
5. Otvor **Skontrolovať plán**. Over termíny, cenu materiálu a zostávajúce zásahy. Náhľad sám nič nerezervuje. Pri štyroch nových zásahoch je materiál za 115,16 €. Práca a doprava v cene nie sú.
6. Zvoľ **Potvrdiť plán**. Všetky zobrazené termíny sa priradia spolu s rezerváciami v jednej revízii. Uložený plán teraz porovnáva trasu s pôvodným stavom. V **Denníku** over uloženie termínov. Ak niekto zmení knihu v inej karte alebo vypadne sieť, najprv skontroluj aktuálny stav. Zápis neopakuj naslepo.
7. Pre ďalšiu skupinu zvoľ **Zostávajúce zásahy**. Potvrdené termíny zostávajú pevné. Ak potrebuješ zmeniť už pridelený termín, uprav ho v dispečingu alebo uvoľni konkrétny list pred ďalším výpočtom. Zmena dostupnosti či času jazdy môže ovplyvniť zostávajúce možnosti.

Ak upravíš hodnotu limitu, použi **Enter** alebo **Použiť**. Kým ju nepotvrdíš, zostáva v platnosti predošlá hodnota. **Esc** v poli ju obnoví. Ak na nový zásah stačí určitý limit, ale iná kombinácia má pri ňom prednosť, skontroluj aj údaj, pri ktorom ho B skutočne vyberie. Upozornenie môže uviesť zásah, ktorý by vypadol. Vtedy porovnaj aj možnosť ponechať spolu všetky už vybrané termíny.

Obe voľby najprv hľadajú riešenie s čo najväčším počtom súrnych zásahov, potom bežných a napokon plánovaných. Pri rovnosti A skracuje čakanie od otvorenia časových okien. B v rámci limitu šetrí jazdu. Preto môže mať jednotlivý zásah pri B skorší termín. [Výpočet a hranice modelu](PLANNER.md)

**Rozdiely na A4** slúžia na rozhodnutie. Obsahujú porovnanie jázd, zmenené výjazdy a rozdiely v materiáli. Po potvrdení ukazujú porovnanie pri pôvodnej revízii a označenie zapísaného návrhu. Posádke vydaj úplný potvrdený rozpis.

**Listy A4** obsahujú prehľad a listy posádok s trasami a vychystaním. **CSV** zachytí úseky ciest, návraty a čakajúce zásahy. Výstupy rozlišujú náhľad a potvrdenú revíziu. Ak potrebuješ presný odtlačok výsledku, exportuj ho pred ďalšou zmenou rozpisu. Zoznamy aj rozpis ovládaš klepnutím alebo klávesnicou. Tab presúva zameranie, šípky prepínajú A/B, medzerník zmení zaškrtnutie, Enter aktivuje tlačidlo a Esc zatvorí dialóg.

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

### Plan several visits

Use the untouched practice book for this example. On 11 June 2026, Javorov has nine assigned orders and five waiting. An edited book can give different results.

1. Open **Planner**. Tick up to six waiting jobs for one day. Select a job number to inspect it. Changing a checkbox recomputes both options. The original four routes require 179 minutes of driving in total.
2. **A · Early starts** finds four more visits with 76 extra driving minutes. **B · Drive cap** with a 60-minute cap finds three and adds 29 minutes. The cap applies across all crews combined. Even an urgent visit can exceed a hard cap.
3. Select **V–245**. The proposed starts are 12:00 and 09:45. Solid lines show the selected route. Dashes show the alternative. Pick a crew name in the roster to inspect departures, work, breaks and the return. On narrow screens the roster becomes a vertical agenda. The job list works independently of the map.
4. Select **V–242** and open **Compare A and B**. Electrical accounts for the full **47-minute difference** between the plans. It drives 101 minutes in A and 54 in B. The fleet totals are 255 and 208. B still has 31 minutes available. Keeping B’s three proposed jobs and adding V–242 takes 76 extra minutes over the original routes, **16 minutes over the cap**. Use **Print differences** to discuss the choice.
   - Return to the job and select **Try without V–244**. The plans now require 230 minutes each under the original cap. Boathouse stays in the queue. The trial makes no booking. Select **Restore selection** before changing the job list, date or book.
   - Choose **Set B to +76 min**, or edit the cap and press **Apply**. The planner recalculates both routes. A higher cap cannot help **V–243**, which still needs one bench slat.
5. Select **Review plan**. Verify the times, stock and remaining jobs. The four visits require €115.16 in materials. Labour and driving charges are excluded. This preview makes no reservations.
6. Select **Confirm plan**. One revision records all the listed visits and holds. The saved plan compares the new route with the original. Check the **Journal**. If another tab updates the book or the connection is interrupted, review the current state before retrying.
7. Choose **Remaining jobs** for the next group. Confirmed visits are fixed for the next calculation. To change one, adjust it in Dispatch or release the specific booking before calculating again. The new openings depend on crew availability and travel time.

After editing a cap, press **Enter** or **Apply**. The old value still applies until then. Press **Escape** in the field to restore it. A feasible combination can lose to a higher-ranked one at the same cap. Check when B would actually select the job and which jobs would drop out. Where available, compare the higher cap that keeps the original group together.

Both options first maximise the number of urgent jobs, then standard jobs, then routine jobs. For equal counts A reduces waiting from window opening. Within its cap, B reduces driving first. An individual job can therefore start earlier under B. [Method and model boundaries](PLANNER.md)

**Print differences** gives dispatch the driving comparison, changed trips and changes in supplies. After confirmation it shows the comparison at the earlier revision and identifies the plan that was booked. Give the crew the full confirmed schedule.

**A4 sheets** include a summary, crew routes and pick lists. **CSV** captures legs, returns and waiting orders. Both distinguish a preview from a confirmed revision. Export before the next change if you need that exact snapshot. Tap directly or use Tab to move, arrow keys to select A/B, Space to toggle a checkbox, Enter for a button and Escape to close the review.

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
