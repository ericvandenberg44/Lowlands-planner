# Lowlands Planner – Eric & Guusje

Gedeelde festivalplanner voor Eric en Guusje. Installeerbaar op iPhone en Android (PWA), met twee eigen accounts in dezelfde omgeving. Iedereen beoordeelt zelf, ziet elkaars keuzes en plant samen de dag.

## Twee edities: oefenen op 2026, plannen voor 2027

De app opent standaard in **Lowlands 2026** en is dan gevuld met de volledige programmering van 21–23 augustus 2026: 159 acts over de podia van dat jaar, met dag, podium en aanvangstijd. Zo kunnen jullie beoordelen, het blokkenschema en de clashes al oefenen voordat er één naam voor 2027 bekend is. Beoordelingen, notities en keuzes hangen aan de act, dus wat je in 2026 doet blijft staan.

In **Instellingen → Editie** wissel je tussen 2026 en 2027. De 2027-stand begint met de vier gerucht-kandidaten uit het weekrapport, zonder dag of tijd.

Zodra er een **bevestigde** act voor 2027 in de app staat (via de import, of doordat ik die erin zet), verschijnt bij beide accounts een waarschuwing met de vraag of 2026 afgesloten kan worden en 2027 mag beginnen. "Nog even bij 2026 blijven" verbergt de vraag; hij komt terug zodra er méér namen zijn.

### Bron van de 2026-oefendata

`src/seed-2026.js` bevat de acts zoals vermeld op [flock-app.app/festivals/lowlands-2026](https://flock-app.app/festivals/lowlands-2026) (per dag) en [timetable.lol/tables/lowlands_2026_timetable](https://timetable.lol/tables/lowlands_2026_timetable). Namen, dagen, podia en aanvangstijden zijn overgenomen; waar de bron een eindtijd gaf is die gebruikt, anders is het blok 60 minuten. De clubnachten op Adonis en de doorlopende Hacienda-blokken lopen zoals in de bron tot in de nacht. Er zijn geen optredens of tijden verzonnen.

## Vormgeving

De app gebruikt een eigen beeldtaal die aansluit bij de Lowlands-huisstijl: het geel-roze-violet van de festivalidentiteit, horizontale balken als grafisch motief en een zwaar, gespatieerd woordbeeld. Het logo (`public/logo.svg`) is een eigen ontwerp — een laag gelegen zon met een vlag en drie balken — géén kopie van het officiële Lowlands-logo. De gradient zit in de kop, het logo, de actieve tabbladen, knoppen en de cijfers op het dashboard; de beoordelingskleuren (paars, groen, geel, oranje, rood, grijs) blijven daar bewust buiten, zodat een kleur in de app altijd hetzelfde betekent.

## De zes tabbladen

- **Dashboard** — de aftelling, wat er nu speelt en welk gekozen optreden hierna begint (met waarschuwing binnen 30 minuten), je favorieten, hoeveel er nog onbeoordeeld is, de meningsverschillen, en daaronder het volledige **nieuws en de geruchten**. Nieuws heeft een groene rand en het label **NIEUWS**; een gerucht een oranje rand, het label **GERUCHT** en de regel "niet bevestigd". De waarschuwingsknop wijst Guusje op iets belangrijks.
- **Artiesten** — zoeken door **alle drie de dagen** tegelijk, met de treffers per dag gegroepeerd. Filters: **Alles**, **Onbeoordeeld** (met teller), **Favorieten** en **Verschil** (jij en Guusje scoren verschillend). Bij **Onbeoordeeld** zie je van beiden hoeveel er nog open staat en kies je per persoon: alleen jouw openstaande acts, alleen die van Guusje, of wat jullie beiden nog moeten beoordelen. Met twee keuzemenu's beperk je de lijst verder tot één **dag** (alle dagen, of vrijdag, zaterdag, zondag) en één **podium** (alle podia of een specifiek podium); de kop boven de lijst laat zien welke dag en welk podium je hebt gekozen, en de telling loopt mee. Met het keuzemenu **Alle soorten optredens** beperk je de lijst tot de categorieën die Lowlands zelf op [lowlands.nl/acts](https://lowlands.nl/acts/) gebruikt: **Muziek**, **Comedie**, **Wetenschap**, **Theater & dans**, **Film**, **Kunst**, **Specials**, **Talks** en **Literatuur**. De acts buiten de muziektijdlijn komen uit dezelfde bron als de site zelf: [lowlands.nl/acts](https://lowlands.nl/acts/) per categorie, met de dag, tijd en het podium die Lowlands erbij zet (`scripts/build-lowlands-program.mjs`). Noemt de site geen dag — installaties, het LL Science-programma, de kunstwerken — dan blijft die leeg en staan ze onder **Nog geen dag** in plaats van dat er een tijd verzonnen wordt. Oude waarden uit eerdere versies (dj-set, cabaret, stand-up, theater, dans, overig) worden automatisch omgezet. Kun je het soort niet bepalen, dan blijft het **Soort onbekend**: de app kiest nooit zelf een categorie. Die acts krijgen een gestippeld label en je filtert ze met **Soort onbekend** of met de knop **zonder soort**. Elke dag heeft een eigen kleur: blauw voor vrijdag, teal voor zaterdag, indigo voor zondag — bewust buiten de beoordelingskleuren.
- **Blokkenschema** — zoals op het terrein: podia onder elkaar, de tijd van links naar rechts, elk blok op zijn echte aanvangstijd, met begin- en eindtijd en de podiumvolgorde van het festival. Filter op **Alles**, **jezelf**, **Guusje**, **Beiden 4+** of **Favorieten**. Overlappende optredens krijgen een rood **!** — maar alleen als die clash ertoe doet: minstens één van jullie heeft een van beide acts op **interessant** of hoger gezet. Twee acts waar niemand iets mee wil, of twee onbeoordeelde acts, krijgen geen markering. Met **🚫 Overslaan verbergen** haal je de acts weg die jij op **Overslaan** hebt gezet (en de acts die jullie samen overslaan); Guusje's persoonlijke “overslaan” laat jouw schema intact. De verborgen acts tellen ook niet mee op de afdruk. Jullie gedeelde keuze staat in het blok (bijvoorbeeld **SAMEN**), een overgeslagen act is gedimd. Horizontaal scrollen werkt met touch; de podiumnamen blijven links staan. Met **🖨 Printen** kies je de stand en zet je het schema op papier of in een pdf: wit papier, zwarte tekst en alleen de beoordelingskleuren van jullie beiden — jouw kleur als balk links van het blok met de begintijd in dezelfde kleur, die van Guusje als balk rechts met haar label eronder (bijvoorbeeld **G · Heel graag**). De afdruk toont alle drie de dagen, één per pagina (liggend A4), met de filter die op dat moment aan staat. **🖨 Favorieten + heel graag** is de compacte variant: alleen optredens die jij of Guusje op favoriet (paars) of heel graag (groen) hebt gezet.
- **Ons programma** — per dag de gekozen optredens met de gedeelde keuze, de overlappen en de overstappen die te krap zijn of waarvan de looptijd nog onbekend is, plus wat er nog te beslissen valt.
- **Plattegrond** — de officiële kaart van 2026 (zie hieronder) plus zelf in te vullen looptijden tussen podia.
- **Instellingen** — naam wijzigen, back-up downloaden, meldingen aanzetten, wijzigingenlog, editie wisselen, de programmering importeren, installatie op je telefoon en uitloggen.

## Beoordelen, notities en vergelijken

Iedereen beoordeelt elke artiest onafhankelijk, met vijf niveaus en een eigen kleur:

| Kleur | Betekenis |
| --- | --- |
| Paars | **Favoriet** — absoluut zien |
| Groen | **Heel graag** zien |
| Geel | **Interessant** |
| Oranje | **Twijfel** |
| Rood | **Overslaan** |
| Grijs | **Nog niet beoordeeld** |

Per gebruiker bewaart de app de beoordeling, een persoonlijke notitie (max. 280 tekens) en het moment van de laatste wijziging. In het detailpaneel staan de beoordelingen van jou en Guusje **naast elkaar**, met elkaars notitie en met de conclusie "Jullie zitten op één lijn", "Verschil van mening" of "Nog niet compleet". Dezelfde gegevens zie je terug in de lijsten en in het schema (kleur = jij, rondje = Guusje). In het artiestenoverzicht staat bij elke artiest een pil per persoon — **JIJ** en **Guusje** — met de beoordeling in de eigen kleur en het label voluit (**Favoriet**, **Heel graag**, **Interessant**, **Twijfel**, **Overslaan**, of gestippeld **Nog niet**). Zijn jullie beiden klaar, dan zegt een labeltje erbij of jullie het **eens** zijn, er **samen** warm voor lopen, of dat er **verschil** is.

## Soort optreden

Elke act laat zien wat voor optreden het is: **Muziek**, **Dj-set**, **Cabaret**, **Theater**, **Stand-up**, **Dans**, **Film** of **Overig**, met waar bekend de muzieksoort erbij (bijvoorbeeld punk, techno of nederpop). In het detailpaneel zet je het zelf goed; die keuze geldt meteen voor jullie beiden, dus je hoeft het maar één keer te doen. De standaard komt uit het schema: de clubpodia (Hacienda, Adonis) en de late Bravo-blokken staan als dj-set, de overige optredens als muziek. Muzieksoorten zijn alleen ingevuld waar ze bekend zijn — de app verzint er geen.

## Guusje tippen

Onderin het detailpaneel van een artiest staat **Tip Guusje**: schrijf in één of twee zinnen waarom diegene erbij moet zijn en verstuur. De tip komt meteen in de gedeelde omgeving, verschijnt op het dashboard onder **"tipte je"**, en de artiest krijgt in de lijst het label **getipt**. Zodra de ontvanger het detailpaneel opent of op **Gezien** tikt, is de tip gelezen. Tips zijn geen beoordelingen: ze veranderen niets aan iemands kleur of keuze.

## Informatie, video en muziek per artiest

In het detailpaneel van elke artiest staat bovenaan **Over deze artiest**: een korte beschrijving uit Wikipedia (met de bron erbij), één YouTube-video en één Spotify-nummer, allebei direct in het scherm af te spelen. Daaronder staan drie knoppen — **Spotify**, **YouTube** en **Wikipedia** (of **Meer info** als er geen artikel is) — die dezelfde artiest in een nieuw tabblad openen.

`public/artist-info.json` wordt gegenereerd door `scripts/build-artist-info.mjs`. Dat script zoekt de artiest bij Deezer (met naamcontrole), haalt de inleiding van het Wikipedia-artikel op, leest het Spotify-id uit Wikidata (P1902) en het eerste topnummer uit de openbare Spotify-embed, en kiest een YouTube-video waarvan de titel of het kanaal de artiest bevat. Elke video wordt vóór opname gecontroleerd bij de oEmbed-API van YouTube. Ontbreekt een bron, dan blijft dat onderdeel leeg: er wordt niets aangevuld of verzonnen, en de knoppen werken dan met de zoekpagina van Spotify of YouTube.

```bash
node scripts/build-artist-info.mjs            # alleen wat nog ontbreekt
node scripts/build-artist-info.mjs --refresh  # alles opnieuw
```

## Samen kiezen

Per optreden kiezen jullie één gedeelde status: **Samen**, **Eric alleen**, **Guusje alleen**, **Apart / nog te bepalen** of **Overslaan**. Die keuze geldt voor jullie beiden en staat meteen in het schema en in Ons programma. Overlappende keuzes worden als conflict gemeld, en bij een overstap tussen twee podia waarschuwt de app als de looptijd te krap is.

## Live-modus

Tijdens Lowlands loopt het schema mee met de klok in **Europe/Amsterdam**. Er staat een verticale lijn op de huidige tijd, de acts die nu spelen lichten op, en bij het openen scrolt het schema naar nu. De knop **Volgen** pauzeert het automatisch meelopen; blader je zelf door het schema, dan stopt het volgen vanzelf en blijft de tijdas staan waar je kijkt. **Nu** brengt je terug naar het huidige tijdstip. Op het dashboard staat wat er nu speelt en welk gekozen optreden hierna komt; binnen 30 minuten voor de start krijg je een melding in de app en, als je dat hebt toegestaan, als systeemmelding.

## Plattegrond en looptijden

De tab toont de **officiële plattegrond van Lowlands 2026**: `public/plattegrond-2026.jpg`, overgenomen van lowlands.nl/plattegrond (geraadpleegd 6 november 2026). Tik op de kaart voor het volledige formaat; de afbeelding zit in de service-worker-cache, dus je kunt hem tijdens het festival ook zonder bereik openen.

De indeling van **2027 is nog niet gepubliceerd**. De kaart en de podialijst eronder gelden daarom voor 2026 als oefenstand en kunnen volgend jaar afwijken; de app tekent geen verzonnen kaart en noemt 2027 nergens bevestigd.

Per podepaar vul je de **afstand in meter** in, niet de tijd. De app rekent zelf met een gemiddelde wandelsnelheid van **3 km/u** (50 meter per minuut) en toont meteen wat dat betekent: 250 meter is 5 minuten lopen. Die looptijd gebruikt Ons programma om te waarschuwen bij een te krappe overstap. Zonder ingevulde afstand zegt de app eerlijk dat de looptijd onbekend is, in plaats van te gokken.

## Wijzigingen uit de organisatie

De app kan geen officiële Lowlands-feed lezen (die bestaat nog niet). Zodra de organisatie een schema publiceert of aanpast, plak je dat in **Instellingen → Programma bijwerken** als CSV of JSON.

**Aanvullen of vervangen.** Aanvullen is de standaard: alleen wat in de import staat wordt toegevoegd of bijgewerkt, de rest van het schema blijft staan. Dat is de stand die je wilt bij de eerste namen en bij losse wijzigingen. Kies **Vervangen** als je het volledige, definitieve schema plakt — dan worden acts die er niet meer in staan afgelast (niet verwijderd, zodat beoordelingen blijven staan).

De app vergelijkt op artiestnaam en meldt daarna bij beide accounts:

- nieuwe acts;
- gewijzigde tijd, dag of podium (met oud → nieuw);
- geschrapte of afgelaste acts.

Bij openstaande wijzigingen verschijnt een roze balk bovenaan; per act staat dan een label **gewijzigd**. Iedereen kan de meldingen zelf als gelezen markeren.

### CSV-formaat

```
naam,dag,start,eind,podium,status,genre,land,bron
Turnstile,1,21:00,22:00,Alpha,bevestigd,hardcore,VS,
```

- `dag`: 1 = vr 21 aug (2026) of vr 20 aug (2027), 2 = za, 3 = zo (ook `vr`, `zaterdag` of `2027-08-22` werkt).
- Een eindtijd na middernacht (bijv. `00:30`) telt automatisch door als nachtblok.
- `podium`: Alpha, Bravo, Heineken, Lima, India, X-Ray, Echo, Juliet, ArmadiLLow of Hacienda.
- `status`: `bevestigd`, `gerucht` of `speculatie`.
- Een act zonder dag en tijd is een kandidaat en verschijnt onderaan bij **Artiesten**.

JSON kan ook: een array of `{ "acts": [ ... ] }`.

## Nieuws en geruchten

Het nieuws staat op het **Dashboard**, gesorteerd op publicatiedatum: het nieuwste bovenaan. Elk bericht heeft een datum, een bron en een label:

- **Nieuws** (groen) — ergens echt aangekondigd of bevestigd, met bron en datum.
- **Gerucht** (oranje) — een aanwijzing of interpretatie zonder bevestiging.

Nieuws over een ander festival is geen Lowlands-bevestiging. Zo'n bericht is wél echt nieuws (met bron), maar de samenvatting zegt erbij wat het voor Lowlands betekent.

## Back-up

In **Instellingen** download je één JSON-bestand met alles: edities, podia, acts (inclusief soort en muzieksoort), beoordelingen, notities, keuzes, looptijden, wijzigingen, nieuws en tips.

Onderaan elk bericht staat **Waarschuw <naam>**: daarmee zet je een bel klaar bij de ander. Die ziet dan bovenaan een roze balk, een teller op het Dashboard en een kaart met de titel en een **Gezien**-knop. Met **Bel eraf** haal je de waarschuwing weer weg. Iedereen kan zelf nieuws toevoegen via **Toevoegen** (titel, soort, datum, samenvatting, bron).

De acht startberichten staan in `src/seed-news.js` en komen uit het weekrapport, met de bron en publicatiedatum erbij. Ze zijn versiegestuurd (`SEED_NEWS_VERSION`): een tekstcorrectie werkt bestaande rijen bij zonder de vlag "belangrijk" te wissen.

## Back-up

**Instellingen → Back-up** downloadt één JSON-bestand met alle beoordelingen, notities, keuzes, looptijden, wijzigingen, nieuws en het volledige schema (`/api/export`). Bewaar dat bestand ergens veilig; het is de terugvaloptie naast de D1-database.

## Toegang

Inloggen gaat met Sign in with Freebuff. Daarna is eenmalig de **huiscode** nodig: `biddinghuizen2027`. Zonder die code kan niemand anders meedoen of meelezen.

## Lokaal draaien

Node staat projectlokaal in `.tools/` (niet in versiebeheer).

```bash
export PATH="$PWD/.tools/node-v22.23.4-win-x64:$PATH"
npm install
npm run build
npx wrangler dev --port 8787
```

Lokale login gebruikt de development-client met `APP_ORIGIN=http://localhost:8787` (zie `wrangler.jsonc`).

## Tests

```bash
export PATH="$PWD/.tools/node-v22.23.4-win-x64:$PATH"
node --test test/program.test.js test/api.test.js
```

- `program.test.js` — parsing en wijzigingsdetectie.
- `api.test.js` — de volledige API in workerd met twee gesimuleerde accounts (inloggen, beoordelen, notities, keuzes, looptijden, importeren, wijzigingen, per-account gelezen-status, CSRF, export).

## Deployen

```bash
npm run build
```

Daarna `deploy.json` gebruiken met de Sites-deployer. De D1-database (`DB`) is gekoppeld in `wrangler.jsonc`; in de hosted omgeving staat dezelfde binding.
