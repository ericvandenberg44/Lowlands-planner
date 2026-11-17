# Lowlands Planner – Eric & Guusje

Gedeelde festivalplanner voor Eric en Guusje. Installeerbaar op iPhone en Android (PWA), met twee eigen accounts in dezelfde omgeving. Iedereen beoordeelt zelf, ziet elkaars keuzes en plant samen de dag.

## Twee edities: oefenen op 2026, plannen voor 2027

De app opent standaard in **Lowlands 2026** en is dan gevuld met de volledige programmering van 21–23 augustus 2026: 159 acts over de podia van dat jaar, met dag, podium en aanvangstijd. Zo kunnen jullie beoordelen, het blokkenschema en de clashes al oefenen voordat er één naam voor 2027 bekend is. Beoordelingen, notities en keuzes hangen aan de act, dus wat je in 2026 doet blijft staan.

In **Instellingen → Editie** wissel je tussen 2026 en 2027. De 2027-stand begint met tien kandidaten, zonder dag of tijd: vier **gerucht**-namen uit het weekrapport (media meldden ze in verband met Lowlands) en zes **speculatie**-namen uit het [Festileaks-topic over Lowlands 2027](https://forum.festileaks.com/threads/lowlands-2027.4338/), waar een nieuw album of een tour het enige haakje is. Bij elke naam staat de **postlink** waar die naam en dat haakje staan, niet het hele topic. Beide soorten staan in de app onder **niet bevestigd**, met de bron erbij; de app maakt van een forumwens nooit een bevestiging. Verwacht je een naam niet meer, dan tik je in de geruchtenlijst op **verbergen**: hij verdwijnt uit de lijst en de tellingen, maar blijft bestaan met zijn beoordelingen, komt bij een herstart niet terug en staat onderaan als **verborgen** met **terugzetten**. Bevestigt de organisatie de naam alsnog, dan komt hij vanzelf weer in de lijst.

**Paklijst.** Op het dashboard staat de paklijst: 97 items in zeven categorieën, overgenomen van de [Festival Paklijst van Festileaks](https://festileaks.com/de-festival-paklijst/) (opgehaald 17 november 2026, zonder de affiliate-links — wat je nodig hebt, niet waar je het koopt). Je vinkt af wat ingepakt is; jullie zien elkaars vinkjes en wie het laatst afvinkte. De lijst zelf staat één keer per versie in `public/packing.js` en wordt met `INSERT OR IGNORE` ingevoegd, dus een nieuwe versie laat bestaande vinkjes staan. Zonder bereik gaat een vinkje mee in de wachtrij, net als een beoordeling.

Zodra er een **bevestigde** act voor 2027 in de app staat (via de import, of doordat ik die erin zet), verschijnt bij beide accounts een waarschuwing met de vraag of 2026 afgesloten kan worden en 2027 mag beginnen. "Nog even bij 2026 blijven" verbergt de vraag; hij komt terug zodra er méér namen zijn.

### Bron van de 2026-oefendata

`src/seed-2026.js` bevat de acts zoals vermeld op [flock-app.app/festivals/lowlands-2026](https://flock-app.app/festivals/lowlands-2026) (per dag) en [timetable.lol/tables/lowlands_2026_timetable](https://timetable.lol/tables/lowlands_2026_timetable). Namen, dagen, podia en aanvangstijden zijn overgenomen; waar de bron een eindtijd gaf is die gebruikt, anders is het blok 60 minuten. De clubnachten op Adonis en de doorlopende Hacienda-blokken lopen zoals in de bron tot in de nacht. Er zijn geen optredens of tijden verzonnen.

## Vormgeving

De app gebruikt een eigen beeldtaal die aansluit bij de Lowlands-huisstijl: het geel-roze-violet van de festivalidentiteit, horizontale balken als grafisch motief en een zwaar, gespatieerd woordbeeld. Het logo (`public/logo.svg`) is een eigen ontwerp — een laag gelegen zon met een vlag en drie balken — géén kopie van het officiële Lowlands-logo. De gradient zit in de kop, het logo, de actieve tabbladen, knoppen en de cijfers op het dashboard; de beoordelingskleuren (paars, groen, geel, oranje, rood, grijs) blijven daar bewust buiten, zodat een kleur in de app altijd hetzelfde betekent.

## De zes tabbladen

- **Dashboard** — de aftelling, wat er nu speelt en welk gekozen optreden hierna begint (met een vertrekadvies: weg om HH:MM, op basis van de loopafstand tussen de podia), je favorieten, hoeveel er nog onbeoordeeld is, de meningsverschillen, en daaronder het volledige **nieuws en de geruchten**. Nieuws heeft een groene rand en het label **NIEUWS**; een gerucht een oranje rand, het label **GERUCHT** en de regel "niet bevestigd". De waarschuwingsknop wijst Guusje op iets belangrijks. Daaronder staan **Waar sta je** (per account, zodat het vertrekadvies een vertrekpunt heeft) en **Onze tent** (één gedeeld punt op de camping, terug te vinden binnen vijf meter).
- **Artiesten** — zoeken door **alle drie de dagen** tegelijk, met de treffers per dag gegroepeerd. Filters: **Alles**, **Onbeoordeeld** (met teller), **Favorieten** en **Verschil** (jij en Guusje scoren verschillend). Bij **Onbeoordeeld** zie je van beiden hoeveel er nog open staat en kies je per persoon: alleen jouw openstaande acts, alleen die van Guusje, of wat jullie beiden nog moeten beoordelen. Met twee keuzemenu's beperk je de lijst verder tot één **dag** (alle dagen, of vrijdag, zaterdag, zondag) en één **podium** (alle podia of een specifiek podium); de kop boven de lijst laat zien welke dag en welk podium je hebt gekozen, en de telling loopt mee. Met het keuzemenu **Alle soorten optredens** beperk je de lijst tot de categorieën die Lowlands zelf op [lowlands.nl/acts](https://lowlands.nl/acts/) gebruikt: **Muziek**, **Comedie**, **Wetenschap**, **Theater & dans**, **Film**, **Kunst**, **Specials**, **Talks** en **Literatuur**. De acts buiten de muziektijdlijn komen uit dezelfde bron als de site zelf: [lowlands.nl/acts](https://lowlands.nl/acts/) per categorie, met de dag, tijd en het podium die Lowlands erbij zet (`scripts/build-lowlands-program.mjs`). Noemt de site geen dag — installaties, het LL Science-programma, de kunstwerken — dan blijft die leeg en staan ze onder **Nog geen dag** in plaats van dat er een tijd verzonnen wordt. Oude waarden uit eerdere versies (dj-set, cabaret, stand-up, theater, dans, overig) worden automatisch omgezet. Kun je het soort niet bepalen, dan blijft het **Soort onbekend**: de app kiest nooit zelf een categorie. Die acts krijgen een gestippeld label en je filtert ze met **Soort onbekend** of met de knop **zonder soort**. Elke dag heeft een eigen kleur: blauw voor vrijdag, teal voor zaterdag, indigo voor zondag — bewust buiten de beoordelingskleuren.
- **Blokkenschema** — zoals op het terrein: podia onder elkaar, de tijd van links naar rechts, elk blok op zijn echte aanvangstijd, met begin- en eindtijd en de podiumvolgorde van het festival. Filter op **Alles**, **jezelf**, **Guusje**, **Beiden 4+** of **Favorieten**. Overlappende optredens krijgen een rood **!** — maar alleen als die clash ertoe doet: minstens één van jullie heeft een van beide acts op **interessant** of hoger gezet. Twee acts waar niemand iets mee wil, of twee onbeoordeelde acts, krijgen geen markering. Met **🚫 Overslaan verbergen** haal je de acts weg die jij op **Overslaan** hebt gezet (en de acts die jullie samen overslaan); Guusje's persoonlijke “overslaan” laat jouw schema intact. De verborgen acts tellen ook niet mee op de afdruk. Jullie gedeelde keuze staat in het blok (bijvoorbeeld **SAMEN**), een overgeslagen act is gedimd. Horizontaal scrollen werkt met touch; de podiumnamen blijven links staan. Met **🖨 Printen** kies je de stand en zet je het schema op papier of in een pdf: wit papier, zwarte tekst en alleen de beoordelingskleuren van jullie beiden — jouw kleur als balk links van het blok met de begintijd in dezelfde kleur, die van Guusje als balk rechts met haar label eronder (bijvoorbeeld **G · Heel graag**). De afdruk toont alle drie de dagen, één per pagina (liggend A4), met de filter die op dat moment aan staat. **🖨 Favorieten + heel graag** is de compacte variant: alleen optredens die jij of Guusje op favoriet (paars) of heel graag (groen) hebt gezet.
- **Ons programma** — per dag een tijdlijn van de gekozen optredens op hun tijd, met tussen elk tweetal het loopstuk (tijd, herkomst en de speling die overblijft), de overlappen die om een keuze vragen, en wat er nog te beslissen valt.
- **Plattegrond** — de officiële kaart van 2026 (zie hieronder), zelf in te vullen looptijden tussen podia, de **loopklok** om een overstap op het terrein te meten, gps-**check-ins** bij de podia en de **GPX-import** van een gelopen wandeling.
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

Bovenaan staan vier tellers: **Samen**, **Overlap**, **Krappe overstap** en **Nog te beslissen**. Omdat de losse overstappenlijst in de tijdlijn is opgegaan, zegt de teller Krappe overstap ook **waar** het misgaat: eronder staat "Krappe overstappen op **za 21** (2) · **zo 22** (1)", en elke dag is een knop naar die dag, waar de tijdlijn de overstap zelf laat zien met zijn getallen.

**De dag als tijdlijn.** Kies een dag en je ziet de gekozen optredens op hun tijd, met tussen elk tweetal het loopstuk: "18 min overstap, 12 min lopen (met de klok gemeten) — 6 min speling". De looptijd komt uit dezelfde routes als het vertrekadvies, en de herkomst staat erbij: zelf ingevuld, met de klok gemeten, uit je gps of van de kaart. Is de afstand niet bekend, dan staat er **afstand onbekend — meten** en verder niets; geen geschat kwartier, want dan zou de hele dag op een aanname rusten. Kom je te laat of is de overstap krap, dan noemt de regel de getallen; overlappen twee keuzes, dan zegt hij dat je moet kiezen; is de eindtijd van een optreden onbekend, dan is de overstap niet te berekenen en staat dat er ook. De rijen zijn dezelfde als in de lijsten, dus je kunt erop tikken om te beoordelen of je keuze te wijzigen, en keuzes zonder tijd staan eronder los met hun naam. De regels staan in `public/dayplan.js`; de vorm (de rijen en de loopstukken) in `public/day-timeline-view.js`, zodat de app en de voorbeeldpagina dezelfde tijdlijn tekenen. Beide zijn los getest (`test/dayplan.test.js`, `test/day-timeline-view.test.js`).

**Zien zonder data.** Zolang er nog geen optredens met tijden zijn, is de tijdlijn in de app leeg. Op **`/dagplan-preview`** staat hij gevuld met verzonnen acts, tijden en afstanden — inclusief een stuk dat uit drie metingen de mediaan neemt, een overstap via de ingang, een krap en te laat stuk, een overlap, eenzelfde podium, een onbekende afstand, een ontbrekende eindtijd, een ontbrekend podium en een keuze zonder tijd. Bovenaan de pagina staat dat het voorbeelddata zijn en dat er niets van in de echte planning staat.

Per optreden kiezen jullie één gedeelde status: **Samen**, **Eric alleen**, **Guusje alleen**, **Apart / nog te bepalen** of **Overslaan**. Die keuze geldt voor jullie beiden en staat meteen in het schema en in Ons programma. Overlappende keuzes worden als conflict gemeld, en bij een overstap tussen twee podia waarschuwt de app als de looptijd te krap is.

## Live-modus

Tijdens Lowlands loopt het schema mee met de klok in **Europe/Amsterdam**. Er staat een verticale lijn op de huidige tijd, de acts die nu spelen lichten op, en bij het openen scrolt het schema naar nu. De knop **Volgen** pauzeert het automatisch meelopen; blader je zelf door het schema, dan stopt het volgen vanzelf en blijft de tijdas staan waar je kijkt. **Nu** brengt je terug naar het huidige tijdstip. Op het dashboard staat wat er nu speelt en welk gekozen optreden hierna komt; op het moment dat je moet vertrekken (starttijd min de loopafstand van het podium waar je nu staat) krijg je een melding in de app en, als je dat hebt toegestaan, als systeemmelding.

## Plattegrond en looptijden

De tab toont de **officiële plattegrond van Lowlands 2026**: `public/plattegrond-2026.jpg`, overgenomen van lowlands.nl/plattegrond (geraadpleegd 6 november 2026). Tik op de kaart voor het volledige formaat; de afbeelding zit in de service-worker-cache, dus je kunt hem tijdens het festival ook zonder bereik openen.

De indeling van **2027 is nog niet gepubliceerd**. De kaart en de podialijst eronder gelden daarom voor 2026 als oefenstand en kunnen volgend jaar afwijken; de app tekent geen verzonnen kaart en noemt 2027 nergens bevestigd.

De afstanden tussen de tien podia staan er al in: 45 overstappen, berekend uit de posities op de officiële kaart van 2026 met één echte meting als ijkpunt — Heineken–Alpha is 602 meter, goed voor 0,4181 meter per pixel (`scripts/walk-distances.mjs`, de waarden staan in `src/seed-routes.js`). Adonis staat niet op de kaart en blijft dus leeg. Pas je een afstand zelf aan, dan gaat jouw waarde voor de berekende. Achter elke afstand staat daarom waar hij vandaan komt: **kaart** (gestippeld) of **zelf gemeten** (effen). Die herkomst staat in de kolom `source` van de `routes`-tabel en komt ook terug in de waarschuwing bij een te krappe overstap.

Met **Herijk met mijn afstanden** past de Worker één kleinste-kwadratenfactor toe op alle zelf gemeten afstanden samen (minstens drie nodig), schrijft die naar de `settings`-sleutel `map_scale` en rekent de kaartafstanden opnieuw door. Zonder bereik op het terrein blijven beoordelingen, keuzes en notities bewaard: de app zet ze in een wachtrij in `localStorage` (`ll27:queue`, één regel per act, laatste invoer wint) — en daar horen ook de andere dingen die je op het terrein doet bij: een gemeten wandeling, een verwijderde wandeling, **waar sta je** en de tent. Het aantal nog niet verzonden regels staat als teller in de topbar en gaat weg zodra er weer verbinding is (bij het `online`-event, bij terugkeer in de app en na een geslaagde verversing). De lokale invoer blijft zichtbaar bovenop de serverstand tot de wachtrij leeg is; inhoudelijke fouten worden niet eindeloos opnieuw geprobeerd.

Eigen metingen blijven ongemoeid; de knop toont per overstap de afwijking voor en na. Wijzen drie of meer eigen metingen vanaf hetzelfde podium systematisch dezelfde kant op af (allemaal verder of allemaal korter dan de kaart), dan verschijnt **Herijk de positie van <podium>**: de Worker lost met de metingen van dat podium tegen de andere de plek op, laat uitschieters vallen en schrijft de verschuiving naar `settings.map_positions`. De posities zelf komen uit `src/map-geometry.js`, dat de onderlinge kaartafstanden omzet in coördinaten (10 podia, 45 overstappen) en per overstap de afstand terugrekent.

Per podepaar vul je de **afstand in meter** in, niet de tijd. De app rekent zelf met een gemiddelde wandelsnelheid van **3 km/u** (50 meter per minuut) en toont meteen wat dat betekent: 250 meter is 5 minuten lopen. Die looptijd gebruikt Ons programma om te waarschuwen bij een te krappe overstap. Zonder ingevulde afstand zegt de app eerlijk dat de looptijd onbekend is, in plaats van te gokken.

## Lopen op het terrein

De afstanden tussen de podia komen uit de kaart van 2026, maar op het terrein zijn hekken, publiek en rijen de echte wereld. Daarom kun je ze zelf meten, en wat je meet gaat als eigen meting de berekening in: het vertrekadvies en de waarschuwing bij een te krappe overstap gebruiken jouw tijd daarna in plaats van de kaart. Achter elke afstand blijft zichtbaar waar hij vandaan komt: **kaart**, **met de klok**, **uit je gps** of **zelf gemeten**.

### Loopklok

Onder **Plattegrond → Loopklok** kies je waar je weggaat — een podium, de camping, **de tent** of **de ingang van het terrein** — en tik je **Start lopen**. Bij aankomst kies je waar je aankomt en tik je **Aankomst — stop**. De teller loopt per seconde door, ook als je het scherm vergrendelt of de app opnieuw opent: de lopende meting staat in `localStorage` (`ll27:walk`). Daarna zie je de gemeten tijd (**0:42**, **12:05** of **1:03:20**) en het aantal minuten; met **Bewaar 12 min** gaat hij als overstap de app in. Korter dan **15 seconden** is geen meting maar een misklik, en wordt niet bewaard. De gemeten tijd is de looptijd; de afstand die erbij hoort rekent de app met 3 km/u terug (50 m/min), zodat de rest van de app hetzelfde blijft doen. Zonder bereik gaat de meting de wachtrij in (`routeOp`) en telt hij lokaal meteen mee.

**De tent als plek in de berekening.** Leg bij aankomst op de camping de tent vast (gps), start bij vertrek de loopklok **bij de tent**, stop bij **de ingang van het terrein**, en start daarna op het terrein een nieuwe meting vanaf de ingang naar het podium. Die twee stukken staan als eigen metingen in de routes (`ingang|tent`, `ingang|<podium>`, bron `klok`), en het vertrekadvies telt ze op: tent → ingang → podium. Ontbreekt een van de twee, dan is er geen afstand vanaf de tent en zegt de app welke meting nog mist — ze vult niets aan met de campingafstand of een gok. De vaste plekken (camping, tent, ingang) staan in `public/places.js`, zodat app en worker dezelfde ids en namen gebruiken.

**Via een tussenplek.** Is een paar niet direct gemeten, dan zoekt `routePath` (`public/leave.js`) de kortste route door de stukken die je wél hebt gemeten: van de tent naar de ingang en van daar naar het podium, of van podium naar podium via het tussenstuk. Die som is geen schatting maar een aantal echte metingen achter elkaar, dus de app zegt het erbij: **"14 min lopen via de ingang · 2 metingen"**, met het etiket **via** in plaats van **gemeten**. Een directe meting gaat altijd voor de som, en meer dan drie stukken achter elkaar zoekt de app niet — dat is geen route meer. Ontbreekt er een stuk, dan blijft de overstap onbekend en zegt de tijdlijn welke afstand je nog moet meten.

### Meerdere keren meten: de mediaan telt

Een meting kan misgaan — de klok te vroeg gestopt, een verkeerd podium, twee keer op Aankomst getikt. Daarom **overschrijft een nieuwe meting de vorige niet**. Elke meting van een stuk staat apart in `route_measures` met zijn **tijdstip** (het startmoment van de klok, niet het moment van opslaan: zonder bereik kan dat uren later zijn) en met wie hem deed. De overstap zelf is de **mediaan** van alle metingen van dat stuk: bij drie metingen telt de middelste, bij twee het gemiddelde van de twee, bij vier het gemiddelde van de middelste twee. Eén uitschieter van 1600 m naast 300 en 320 m laat de overstap dus op 320 m staan; die eerste fout staat wél nog in de lijst, zodat je hem kunt zien en overstemmen.

Onder **Plattegrond → Afstanden** staat bij zo'n stuk een uitklapbare regel — **"3 metingen · mediaan 320 m"**, standaard open zodra er meer dan één meting is — met daaronder elke meting op zijn tijdstip (**21 aug 18:30 · 320 m · met de klok · Eric**). De knop **Opnieuw meten** zet dat stuk alvast in de loopklok: start bij het ene podium, tik bij aankomst op het andere, en de mediaan schuift weer de goede kant op. De rekensom staat in `src/route-stats.js` (`medianMeters`, `measureSource`), los van de database en getest in `test/route-stats.test.js`. Zijn alle metingen op dezelfde manier gedaan, dan blijft de herkomst **met de klok** of **uit je gps** staan; bij een mix zegt de app eerlijk **mediaan van 3** in plaats van te doen alsof het één klokmeting was.

Een geïmporteerde wandeling is ook een meting: haal je hem weg met **Verwijder** in de gps-lijst, dan verdwijnt precies die meting en rekent de app de mediaan opnieuw uit — pas als er niets meer over is, valt de overstap terug op de kaart of op onbekend.

### Check-ins met de telefoon-gps

Bij **Start lopen** en **Aankomst** vraagt de app één gps-meting — geen doorlopende opname. Dat kost bijna geen accu en werkt op het moment dat je je telefoon toch pakt; iOS staat achtergrondlocatie voor een webapp sowieso niet toe. Elke check-in komt met zijn nauwkeurigheid in beeld: **check-in Alpha · ± 8 m — goed · 3× gemeten**. De schaal is eerlijk: tot 30 m **goed**, tot 60 m **redelijk**, daarboven **zwak**, en een meting slechter dan 200 m wordt weggegooid in plaats van als plek bewaard.

De punten staan per toestel in `localStorage` (`ll27:points`), per podium. Een tweede meting op dezelfde plek weegt mee naar hoe nauwkeurig hij is (8 m telt veel zwaarder dan 80 m), maar de onzekerheid wordt nooit beter dan 60% van de beste losse meting: herhaald meten op dezelfde plek deelt nu eenmaal dezelfde afwijking van gebouwen, staal en publiek. Een meting die ver van een al vaker gemeten plek ligt (minstens drie metingen, verder dan 150 m of vier keer de nauwkeurigheid) wordt als uitschieter geweigerd, en de app zegt dat erbij.

Wat de app **niet** doet: de afstand tussen twee check-ins als gelopen route presenteren. Er staat dan ook "hemelsbreed 340 m tussen de twee check-ins — dat is niet de gelopen route, dus de looptijd hierboven blijft de meting." De tijd blijft de meting; de gps geeft alleen de plek.

### Wandelingen uit een GPX-bestand

Strava heeft geen gratis API voor dit gebruik, dus de route loopt via het bestand: exporteer de wandeling in Strava als GPX (bij de activiteit de drie puntjes → **Export GPX**) en kies hem onder **Plattegrond → Loopklok → Strava-wandeling**. De app leest de **tijd** tussen het eerste en laatste punt en de **afstand** over de punten (een sprong van meer dan een kilometer is een gat in de gps en telt niet mee). Alleen die twee getallen en de starttijd gaan naar de server; het spoor zelf blijft op je toestel.

- **Eén account mag importeren.** Dat staat vast als account-id in `settings.walks_owner` — het account dat als eerste bij de huiscode kwam. Een naam kun je wijzigen, een account-id niet. Alleen dat account ziet de import; de server weigert een ander (`/api/walks`, `/api/walks/remove`), ook als die de knop zou vinden.
- **Twee podia kiezen.** De app weet niet waar een GPX begon, dus je kiest vertrek en aankomst; hetzelfde podium twee keer kan niet. De server controleert verder: 15 seconden tot 6 uur, 10 meter tot 12 kilometer, en beide podia moeten bestaan.
- **Dubbel importeren telt niet dubbel.** Elke wandeling krijgt een vingerafdruk van starttijd, seconden en meters (`startedAt|seconds|meters`), met een unieke index op account + vingerafdruk. Hetzelfde bestand nog eens importeren geeft "Deze wandeling stond er al bij — niets dubbel geteld" en overschrijft de overstap niet opnieuw.
- **Verwijderen zet de overstap eerlijk terug.** Bij een verkeerde import tik je ✕ en daarna **Weg ermee**. De overstap gaat terug naar wat er nog is: een andere wandeling voor hetzelfde stuk, anders de afstand van de kaart, en anders helemaal geen meting — de app verzint geen tijd.
- **Ook offline.** Importeren zonder bereik gaat dezelfde wachtrij in (`walkOp`) en telt lokaal al mee; verwijderen kan ook offline (`walkRemoveOp`).
- **Gelopen vandaag.** De teller rekent met de dag in **Europe/Amsterdam**, niet in UTC: een wandeling om 00:30 hoort bij de nieuwe festivaldag. Je ziet je laatste vijf wandelingen met tijd en afstand, plus het totaal van vandaag en van alles bij elkaar.

### Waar sta je

Het vertrekadvies moet weten waar je vandaan komt, ook bij het eerste optreden van de dag. Op het dashboard staat daarom **Waar sta je**: kies een podium, **de camping**, **de tent** of **de ingang** en tik **Bewaren**. Die keuze hoort bij jouw account (`users.here`), dus Guusje houdt de hare — jullie staan niet altijd samen. Het advies rekent vanaf dat punt; kies je **Camping**, dan gebruikt de app de afstand camping ↔ podium als die bekend is, en zegt hij het eerlijk als die nog ontbreekt — met een knop **Afstanden invullen** die je naar de plattegrond brengt.

Die afstanden vul je niet tien keer via het algemene formulier in: onder **Plattegrond → Camping → podium** staan alle podia onder elkaar met hun afstand in meter, en met **Alle ingevulde afstanden bewaren** gaan ze in één keer de deur uit. Wat je leeg laat blijft zoals het is, en per podium staat er wat er al bekend is (**5 min · zelf gemeten**). Met **Nog niet gekozen** haal je de keuze weer weg.

### De tent

Op de camping is "waar stond onze tent" de vraag van de laatste nacht. Op het dashboard staat **Onze tent**: ga bij de tent staan en tik **Leg de tent vast**. De app vraagt één gps-meting en bewaart één **gedeeld** punt (`settings.tent`) — jullie slapen in dezelfde tent, dus Guusje ziet hetzelfde punt, en de laatste vastlegging wint. De nauwkeurigheid gaat mee, met de datum erbij: **Vastgelegd 16 nov, 14:54 · ± 7 m — goed**. Is de meting grover dan 20 m, dan zegt de kaart dat je hem beter opnieuw kunt vastleggen als je er staat.

Later tik je **Zoek de tent**: weer één meting, en de app laat de afstand zien met de richting van je beweging ten opzichte van de vorige meting (**· je komt dichterbij** of **· je loopt ervandaan**). Binnen de straal van **5 meter** zegt hij **Je staat bij de tent** — maar alleen als de meting dat waar kan maken. Is de meting grover dan twee keer de straal (10 m), dan staat er: "Je bent binnen 5 m van de tent, maar de meting is ± 40 m — redelijk — kijk even rond." Liever een eerlijke zoekopdracht dan een stellige onwaarheid. De afstand is hemelsbreed, geen gelopen route. Met **Wissen** haal je het punt weg en **Opnieuw vastleggen** vervangt het; zonder bereik gaat de tent de wachtrij in (`tentOp`) en staat er **nog niet verzonden** bij.

### Plekken op de kaart

Naast de podia zijn er dingen die je zoekt en niet op het podium staat: een wc, de ehbo, iets te eten, een kraam, of de plek waar je met z'n tweeën afspreekt als de telefoon het laat afweten. Die zet je zelf op de kaart: kies onder **Plattegrond → Plekken** het soort, tik op **Plaats op de kaart** en tik daarna op de plattegrond. Je kunt er een naam bij typen (**WC bij de Bravo-ingang**), leeg laten mag — dan heet de plek zoals zijn soort.

De plek wordt bewaard als **kaartpixel** op de 2560 × 2560-kaart, precies in dezelfde wereld als de podia, en verschijnt meteen als marker; op de kaart tikken kan ook zonder bereik, dan staat er **wachtrij** bij tot de tik verzonden is (`spotAddOp`). De afstand in de lijst rekent met dezelfde regel als de podia: pixelafstand × **0,4181 meter per pixel** × de herijkingsschaal, afgerond op 10 meter, en de looptijd bij **3 km/u**. Kies je een andere plek in **Afstand vanaf** — een podium of een andere plek — dan rekent de hele lijst opnieuw. Herijk je de kaart, dan schuiven deze afstanden automatisch mee; de app tekent geen eigen kaart en verzint geen posities.

De plekken zijn **gedeeld**, net als de routes: Guusje ziet wat jij tikt en andersom, en iedereen mag een plek weghalen (✕, dan **Weg**). Dat is ook offline mogelijk (`spotRemoveOp`). Naast de afstand staat steeds waar hij bij hoort (**400 m · 8 min**) en bij een wachtrij-plek dezelfde afstand vanaf de serverstand. Wat de app **niet** doet: een gelopen route tekenen of de afstand als looptijd presenteren die hij niet kan onderbouwen — het is hemelsbreed op de kaart, en de kaart is die van 2026.

## Wijzigingen uit de organisatie

Lowlands publiceert geen machinaal leesbaar blokkenschema; de officiële updates leest de app wel (zie **Nieuws en geruchten**). Zodra de organisatie een schema publiceert of aanpast, plak je dat in **Instellingen → Programma bijwerken** als CSV of JSON.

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

## Kaartverkoop

Op het dashboard staat **Kaartverkoop 2027**: de verwachting is **zaterdag 6 februari 2027 om 11:00** via Ticketmaster, met een aftelklok in dagen, uren, minuten en seconden. De kaart zegt in één oogopslag wat voor datum het is: het etiket op de kaart is **GESCHAT** of **BEVESTIGD**, en de regel onder de datum zegt hetzelfde ("via Ticketmaster · geschatte datum"). Zolang lowlands.nl niets meldt staat er **GESCHAT** met de uitleg erbij — "Geschat, **niet bevestigd**" — en de klok telt naar de **verwachte** verkoop, ook zo genoemd voor een schermlezer. Komt de datum er echt, dan wordt het etiket **BEVESTIGD**, telt de klok "tot de verkoop" en zegt de kaart wie het bevestigde.

De onderbouwing staat eronder in **De verkoopmomenten 2019–2026**, elk jaar met datum, tijd, prijs en de bron erbij: 2019 op 2 februari, 2020 op 8 februari, 2021 geen reguliere verkoop (de 2020-kaarten bleven geldig; alleen de laatste 1.500 resttickets gingen op 22 april weg), 2022 op 12 februari (na een presale), 2023 op 4 februari, 2024 op 3 februari, 2025 op 8 februari en 2026 op 7 februari. Alle zeven reguliere verkopen begonnen op een zaterdag in februari om 11:00. Zes februari 2027 is de eerste zaterdag van die maand; dat is waar de verwachting vandaan komt. De app toetst dat patroon aan de lijst zelf (`salePattern` in `public/tickets.js`), zodat de onderbouwing niet kan afwijken van de feiten eronder.

Zodra lowlands.nl de datum wél meldt, gaat de kaart **vanzelf** op **BEVESTIGD**. De worker zoekt in de nieuwslijst elk bericht van **lowlands.nl zelf** over de kaartverkoop van de komende editie (`officialSaleFromNews` in `src/news-feed.js`), haalt daar de datum en de tijd uit als ze er echt in staan (`saleFactsFromText`: "zaterdag 6 februari om 11:00", "6 februari 2027", "06-02-2027") — en alleen als die datum bij de verkoopwoorden zelf staat. Noemt een bericht eerst de festivaldatum ("van 20 tot 22 augustus", "20–22 augustus"), dan is dat geen verkoopdatum: de datum moet in dezelfde zin binnen tachtig tekens van woorden als *kaartverkoop*, *verkoop* of *tickets* staan, anders blijft de kaart bij de verwachting en geeft dat als `sale` mee in `/api/state`. Uit diezelfde stap komen ook de **prijs** en het **maximum per persoon**, en alleen als ze er letterlijk staan: een bedrag met een euroteken uit een zin over de verkoop ("€365", en "vanaf €200" met dat woord erbij) en een getal vlak bij "per persoon" of "p.p." ("maximaal 4 per persoon"). Een bedrag uit een andere zin, zoals de camping of parkeren, telt niet mee, en "maximaal 4 kaarten" zonder "per persoon" levert geen maximum op. De kaart zet ze op één regel met de bron erbij: "€365 · maximaal 4 tickets per persoon — volgens lowlands.nl". De kaart toont dan de datum uit dat bericht, telt naar dat moment en noemt de bron met titel en link ("Bevestigd door lowlands.nl: **Ticketverkoop Lowlands 2027** · lowlands.nl, 10 november 2026"). Staat er wel een officieel bericht maar geen leesbare datum, dan blijft de kaart op **GESCHAT** en zegt hij dat er een bericht is zonder datum, met de link erbij; zonder zo'n bericht staat er eerlijk dat er nog niets is — de app kijkt daarvoor bij elke verversing opnieuw mee. De sprong van **GESCHAT** naar **BEVESTIGD** zet de planner één keer de bel: dezelfde bel als bij kaartverkoopnieuws, gekoppeld aan het officiële bericht waar de datum uit komt (`alertSaleConfirmed` in `src/worker.js`). Die bel staat meteen in dezelfde stand, en komt daarna nooit meer terug — ook niet bij een volgende verversing, en ook niet als het bericht al een bel had omdat het als kaartverkoopnieuws binnenkwam. Een artikel van een andere site (Festileaks, OOR, Ticketmaster) bevestigt niets. Er is geen handmatige datum meer: alleen een officieel bericht van lowlands.nl zet de kaart op **BEVESTIGD**, en anders blijft het bij de verwachting. De historie is nooit een belofte over 2027: elke regel heeft een bronlink, en 2021 staat er met de reden waarom er geen gewone verkoop was.

**De directe link naar de verkoop.** Staat er een Ticketmaster-event van 2027 in de lijst, dan is dat de link op de kaart (**↗ Naar de verkoop bij Ticketmaster**); is die er niet, dan de ticketpagina die het officiële bericht zelf noemt (**↗ Naar de ticketpagina**). Daarvoor bewaart de parser de hrefs uit de update-kaart (`links` in `src/news-feed.js`, kolom `links` in de `news`-tabel), ook als ze in de inleiding genest zitten. Heeft geen van beide een link, dan staat er geen knop: een verkoop-URL verzint de app nooit.

**De verkoop in je agenda.** Bij een bevestigde datum staat op de kaart de knop **📅 Zet de verkoop in je agenda**. Die maakt een `.ics`-bestand (`public/ics.js`) dat je telefoon in Agenda of Google Agenda zet, met een alarm **1 uur en 10 minuten** vooraf (`SALE_ALARM_MINUTES = 70`) — dus ook als de app dicht is. De tijd uit het officiële bericht gaat als UTC het bestand in (11:00 in Amsterdam is 10:00 UTC in februari, 09:00 in de zomer), zodat de afspraak op elke telefoon op het juiste moment staat; er zit geen tijdzoneblok in en geen verzonnen eindtijd, want wanneer de verkoop stopt weet niemand. Noemt lowlands.nl wel de dag maar geen tijd, dan wordt het een afspraak voor **de hele dag** en blijft het alarm weg: een uur dat er niet is valt niet te wekken. Op een **GESCHATTE** datum staat de knop er niet — een alarm voor een moment dat niemand heeft aangekondigd is precies de afspraak die de app niet verzint.

**Het weer op de festivaldagen.** Onder de ticketkaart staat **Weer op Lowlands 2027** voor het Evenemententerrein Walibi Holland in Biddinghuizen (52,44 N / 5,77 O — de plek zelf, geen aanname). De verwachting komt van **Open-Meteo**, dat geen sleutel vraagt: per dag de temperatuur om 09:00, 15:00, 19:00 en 23:00 (het verloop door de dag), de minimum- en maximumtemperatuur, de neerslagkans en millimeters, de bewolking, de wind in km/u én Beaufort met de uitschieters, de zonkracht (UV) en het weerbeeld. Onder de cijfers staat **wanneer** er regen wordt verwacht: uit de uurlijkse kansen van Open-Meteo maakt `rainWindows` (`public/weather.js`) tijdvakken van aaneengesloten uren met 30% kans of meer, met de hoogste kans erbij ("Regenuren: 14:00–17:00 · 20:00–21:00 (hoogste kans 70%)"). Een droog uur ertussen maakt er twee tijdvakken; er wordt geen doorlopende bui verzonnen waar de cijfers een gaatje laten, en zonder uren boven de grens staat er geen tijdvak. Die 30% is dezelfde grens waarop het advies **kans op buien** zegt (`SHOWER_CHANCE` in `public/weather.js`), zodat tijdvakken en advies elkaar nooit tegenspreken: een tijdvak betekent buien in het advies, en een droog advies betekent geen tijdvak. Daaronder staat het advies, met vaste regels in `weatherAdvice` (`public/weather.js`) zodat hetzelfde weer altijd hetzelfde advies geeft: **ZONNEBRAND**-alarm vanaf UV 6 (en "zonnebrand mee" vanaf UV 3), kleding op basis van temperatuur en nacht (onder 10 °C een warme slaapzak), een poncho bij 60% regenkans en scheerlijnen bij 6 Bft of meer.

**Grafisch.** Naast de datum staat een zelfgetekend icoon bij het weerbeeld (zon, zon met wolk, wolk, mist, motregen, regen, sneeuw, buien, onweer — uit de WMO-code, en niets als de code onbekend is), en onder de kop staat een grafiek van de temperatuur door de dag: een lijn met de hoogste en laagste temperatuur erbij en de uren 00:00–23:00 eronder, met de neerslagkans per uur als balken onder de nullijn. Beide komen uit `public/weather-chart.js` en uit dezelfde uurlijkse reeks van Open-Meteo; een ontbrekend uur wordt overgeslagen in plaats van ingevuld, en zonder twee temperaturen blijft de grafiek weg.

**Eén kaart, twee plekken.** De hele kaart wordt gebouwd in `public/weather-card.js` (`weatherCardHtml`): het dashboard geeft alleen de status en de dagen mee, terwijl de opmaak, de adviezen, de grafiek en de kledingtekening in dat bestand zitten. Daardoor kan **`public/weather-preview.html`** dezelfde kaart tonen met verzonnen cijfers voor 20–22 augustus 2027 — warm en zonnig, een middag met buien, dan koel en wisselvallig — en daaronder de echte stand van vandaag ("nog te vroeg: vanaf wo 4 aug 2027 … nog 277 dagen"). Zo is de opmaak al te zien voordat Open-Meteo iets over de festivaldagen kan zeggen. De pagina rekent zelf niets uit: de verzonnen cijfers gaan door dezelfde `weatherDays`, `weatherAdvice` en grafiek als de echte verwachting, en de pagina staat bewust niet in de app-shell van de service worker.

**Wat trek je aan.** Onder het advies staat per dag een tekening van twee personen (Eric en Guusje) in de kleding van die dag, uit `public/weather-outfit.js`: vanaf 20 °C een t-shirt met korte broek en een jurkje, daaronder een hoody met lange broek; vanaf 30% regenkans een regenjas met capuchon, en vanaf 60% waterdichte schoenen in plaats van sportschoenen. Zonnebril vanaf UV 3 (met een petje erbij als het ook warm is), en modder op schoenen, broekspijpen en jaszoom zodra er buien vallen. De grenzen zijn dezelfde als die van `weatherAdvice` — en het kledingadvies noemt de regenjas sinds deze tekening ook — zodat tekst en plaatje nooit iets anders zeggen. Ontbreekt een cijfer, dan valt die kledingregel weg in plaats van dat er iets bij verzonnen wordt; het onderschrift noemt wat ieder aan heeft. De tekening is zelfgemaakte SVG (`weatherOutfitHtml`), dus ze werkt offline en print mee.

Een verwachting kan pas als de dagen binnen het bereik van de weerdienst vallen: **zestien dagen** vooruit. Daarvoor zegt de kaart eerlijk wanneer het wel kan ("vanaf za 4 aug 2027 … nog 277 dagen") in plaats van een verzonnen vooruitzicht, en erna ("deze dagen zijn geweest") toont hij niets. Binnen dat venster haalt de kaart de verwachting op, bewaart hem in de app zodat je hem ook zonder bereik ziet, en ververst hij hooguit elke half uur; de knop **Opnieuw** haalt hem meteen. Wat de bron niet geeft blijft leeg — er wordt geen temperatuur of verkoopdatum bij bedacht.

## Nieuws en geruchten

Het nieuws staat op het **Dashboard**, gesorteerd op publicatiedatum: het nieuwste bovenaan. Elk bericht heeft een datum, een bron en een label:

- **Nieuws** (groen) — ergens echt aangekondigd of bevestigd, met bron en datum.
- **Gerucht** (oranje) — een aanwijzing of interpretatie zonder bevestiging.

Nieuws over een ander festival is geen Lowlands-bevestiging. Zo'n bericht is wél echt nieuws (met bron), maar de samenvatting zegt erbij wat het voor Lowlands betekent.

Onderaan elk bericht staat **Waarschuw <naam>**: daarmee zet je een bel klaar bij de ander. Die ziet dan bovenaan een roze balk, een teller op het Dashboard en een kaart met de titel en een **Gezien**-knop. Met **Bel eraf** haal je de waarschuwing weer weg. Iedereen kan zelf nieuws toevoegen via **Toevoegen** (titel, soort, datum, samenvatting, bron).

Met **Ververs** haalt de app nieuwe berichten op bij negen bronnen: de officiële updates van **lowlands.nl** (HTML, met de leeftijd die de site zelf noemt — "6 dagen geleden" — omgerekend naar een datum op de dag van ophalen), de **Ticketmaster**-artiestpagina van Lowlands, de Lowlands-tag van **Festileaks**, de RSS van **3voor12**, de zoekfeed van **OOR**, het festivalnieuws van **Festivalinfo**, het **NU.nl**-dossier Lowlands (eigen feed), de **Lowlands-tag van Festival Fans** (die sinds augustus 2023 geen nieuwe Lowlands-berichten plaatst, dus meestal 0 berichten oplevert) en de **Lowlands-tag van jfk.nl** (alleen die tag: de rest van de site gaat over mode, auto's en horloges). Elk bericht houdt zijn eigen bronregel (**lowlands.nl, 10 november 2026**, **3voor12, 24 augustus 2026**, **NU.nl, 23 augustus 2026**) en link — je ziet bij elk bericht waar het vandaan komt en kunt doorklikken naar het origineel. Levert de updates-pagina ooit niets meer op — bijvoorbeeld na een restyling — dan valt de app terug op **lowlands.nl/sitemap.xml**: elke update daar heeft een echte `lastmod`-datum, en de titel komt dan uit de link (`/updates/stagevacature-ll27/` → **Stagevacature ll27**). Die terugval wordt alleen gebruikt als de pagina zelf geen enkel bericht oplevert.

De regel **Bronnen** onder de nieuwsberichten is kort: het aantal bronnen en alleen wat afwijkt (**Bronnen (8) · 3voor12: HTTP 500**). De volledige namenlijst staat in de uitklapper eronder. De namen komen uit de configuratie (`SOURCES`), dus een bron die erbij komt of weggaat staat er meteen goed; de foutreden per naam komt uit het logboek van de laatste verversing (alleen naam en reden, geen aantallen), en zolang er niet ververst is staat er **nog niet ververst**. Een bron die het weer doet, verliest zijn reden bij de volgende verversing. Het antwoord van `/api/news/refresh` houdt per bron alleen naam, aantal gevonden berichten en de reden als het misging.

**Een bron die niet antwoordt is geen lege bron.** Elke bron die helemaal niet bereikbaar is of een foutstatus geeft, staat bij **Ververs** met naam en reden in de melding (**3voor12: HTTP 500**, **OOR: niet bereikbaar**), net als een Ticketmaster-antwoord dat geen JSON is. Antwoordt een bron alsnog via zijn tweede feed of via de sitemap, dan is die gehoord en staat er geen fout — de reden blijft de laatste mislukking. "0 berichten" betekent daarmee echt: gekeken, niets nieuws. `ticketmasterItems` in `src/news-feed.js` geeft `null` voor een antwoord dat geen JSON is en `[]` voor geldige JSON zonder passend event; alleen dat tweede is "niets nieuws".

**Ticketmaster als aparte bron.** De concerten op de artiestpagina van Lowlands (`ticketmaster.nl/artist/lowlands-festival-tickets/877267`) staan niet in de HTML: de pagina laadt ze met JavaScript. Daarom vraagt **Ververs** dezelfde lijst op die de pagina zelf gebruikt (`/api/search/events/artist/877267`, Nederlands aanbod, ook uitverkochte en afgelaste events) en leest daar alleen de echte velden uit: titel, link, startdatum, verkoopstart en locatie. Zodra daar een **2027-event** staat, komt het als **gerucht** in de lijst — Ticketmaster is niet de organisatie, dus het blijft **niet bevestigd** tot lowlands.nl het meldt — met de bronregel **Ticketmaster, 16 november 2026** en de datum die er staat ("20 augustus 2027 · Evenemententerrein Walibi Holland, Biddinghuizen. Verkoopstart volgens Ticketmaster: 6 februari 2027.") — en belt de planner één keer, ook als lowlands.nl nog niets zegt. Dat is precies waarom deze bron erbij zit: in 2022 stond de datum op Ticketmaster eerder dan op lowlands.nl. Een event van een eerdere editie of zonder startdatum telt niet mee, en verkoopstart wordt nooit ingevuld als Ticketmaster hem niet noemt (`ticketmasterItems` in `src/news-feed.js`).

**De planner belt zelf bij de kaartverkoop.** Komt er via **Ververs** een bericht binnen over de kaartverkoop van de komende editie — het jaartal 2027, '27 of LL27, van lowlands.nl of van een van de andere bronnen — dan zet de planner dat bericht meteen op **Belangrijk** en zet hij één keer de bel aan bij jullie **allebei**: dezelfde 🔔-balk waarmee je elkaar waarschuwt, maar dan van **de planner**. Eén bel per onderwerp, dus als vier bronnen hetzelfde melden rinkelt de telefoon niet vier keer; latere berichten over dezelfde verkoop blijven wel belangrijk. De regel staat in `ticketSaleNews` (`src/news-feed.js`) en kijkt naar ticket-, kaartverkoop- en voorverkoopwoorden plus de komende editie, nooit naar een bericht over 2026. Wat lowlands.nl zelf plaatst is altijd **nieuws**; bij de andere bronnen bepaalt de kop of het een gerucht is. Een bericht over een editie die **al geweest is** komt er niet in, ook als de kop geen jaartal noemt: het jaartal mag in de inleiding staan (**Gezien: Lowlands 2026**), een terugblik-woord (recensie, verslag, aftermovie, foto's) verraadt een stuk dat niet over een komende editie kan gaan, en een bericht van vóór september van het jaar daarvoor kan niet over de komende editie gaan — de vorige editie moest toen nog beginnen (een bericht uit juli 2026 over "Lowlands" gaat over 2026, niet over 2027). Noemt een bericht de komende editie wél ("vlekkenplannen voor 2027", "bioscoopfilm in het voorjaar van 2027"), dan blijft het staan. Die regel geldt ook voor wat al in de lijst stond en voor de officiële updates van lowlands.nl (de aftermovie van de vorige editie valt af); festival-, tag- en overzichtspagina's tellen niet als artikel. De lijst staat in `src/news-feed.js` (`SOURCES`).

De twaalf startberichten staan in `src/seed-news.js` en komen uit het weekrapport, met de bron en publicatiedatum erbij. Ze zijn versiegestuurd (`SEED_NEWS_VERSION`): een tekstcorrectie werkt bestaande rijen bij zonder de vlag "belangrijk" te wissen.

## Back-up

**Instellingen → Back-up** downloadt één JSON-bestand met alle beoordelingen, notities, keuzes, looptijden, wijzigingen, nieuws en het volledige schema (`/api/export`). Bewaar dat bestand ergens veilig; het is de terugvaloptie naast de D1-database.

## Toegang

Inloggen gaat met Sign in with Freebuff. Daarna is eenmalig de **huiscode** nodig: `biddinghuizen2027`. Zonder die code kan niemand anders meedoen of meelezen.

## Lokaal draaien

Nodig: **Node 22** en npm. In deze werkomgeving staat Node projectlokaal in `.tools/` (buiten versiebeheer); heb je zelf Node 22 staan, dan kun je die regel overslaan.

```bash
export PATH="$PWD/.tools/node-v22.23.4-win-x64:$PATH"
npm install
npm run build      # bundelt src/worker.js naar dist/worker.js
npm run dev        # wrangler dev op http://localhost:8787
```

`npm run dev` start een volledige lokale omgeving:

- **De app** op http://localhost:8787. De bestanden uit `public/` worden rechtstreeks geserveerd, dus een wijziging in `app.js` of `styles.css` is na herladen zichtbaar.
- **Een lokale D1-database** in `.wrangler/state/`. Bij de eerste start maakt de Worker het schema aan en vult hij de oefenstand van 2026 (254 acts), de podia en het nieuws.
- **Lokale login** via de development-client: `APP_ORIGIN` staat in `wrangler.jsonc` op `http://localhost:8787`. Na het inloggen vraagt de app eenmalig de huiscode `biddinghuizen2027`.

Om met twee accounts te testen: log lokaal uit en log opnieuw in met het tweede account — beide werken op dezelfde lokale database. Opnieuw beginnen met een lege database doet je door de dev-server te stoppen, `.wrangler/state/` te verwijderen en opnieuw te starten.

Werk je aan de client, hoog dan bij een nieuwe versie de cachenaam in `public/sw.js` op (`ll27-v…`). Zonder dat blijft de oude versie op je telefoon staan, ook na herladen.

## Tests

```bash
export PATH="$PWD/.tools/node-v22.23.4-win-x64:$PATH"
npm test
```

Dat draait **189 tests** uit vijfentwintig bestanden:

- `program.test.js` — het inlezen van de programmering (CSV en JSON), het herkennen van nieuwe, gewijzigde en geschrapte acts, en de categorienormalisatie.
- `artist-info.test.js` — de vorm van `public/artist-info.json`: alleen acts uit de oefenstand, en per blok een bron met de juiste vorm (Wikipedia-link, YouTube-id van 11 tekens, Spotify-id van 22 tekens).
- `api.test.js` — de volledige API in workerd via Miniflare, met twee gesimuleerde accounts: inloggen met de huiscode, beoordelen, notities, keuzes, afstanden, importeren, wijzigingen, per-account gelezen-status, CSRF, de export, de tent als gedeeld punt en "waar sta je" per account.
- `icons.test.js` — bewaakt dat de PNG-iconen gerenderd zijn uit de huidige `public/logo.svg`, via de sha256 die `scripts/make-icons.mjs` in `scripts/icons.manifest.json` vastlegt, en dat elk icoon de maat heeft die het manifest belooft. Pas je het logo aan, dan faalt deze test tot je `npm run icons` draait en de nieuwe PNG's meecommit. Dat script gebruikt `sharp`, dat als devDependency in `package.json` staat en dus met `npm ci` meekomt.
- `map-geometry.test.js` — de posities die uit de kaartafstanden volgen, en het terugrekenen van elke overstap uit die posities.
- `calibration.test.js` — het herijken van schaal en podiumposities met eigen metingen, met uitschieters eruit.
- `queue.test.js` — de offline-wachtrij: samenvoegen, de laatste invoer wint, wanneer opnieuw proberen zinloos is, de telling, en de regels voor wandeling, verwijderen, "waar sta je" en de tent.
- `dayplan.test.js` — de dagtijdlijn: optredens op tijd, een loopstuk ertussen met de gemeten tijd en de speling, krap/te laat/overlap benoemd, een loopstuk via de ingang met het aantal metingen, en eerlijk "onbekend" (geen afstand, geen eindtijd, geen podium) zonder verzonnen tijd.
- `day-timeline-view.test.js` — de tijdlijn als html: de rij van het optreden komt van de app, de tussenplek en het aantal metingen staan in het loopstuk, zonder afstand staat de ontbrekende afstand erin in plaats van een tijd, en een keuze zonder tijd staat eronder.
- `route-stats.test.js` — de mediaan van meerdere metingen: één uitschieter verschuift hem niet, de stappen van 10 meter, en de herkomst blijft één naam of wordt eerlijk "mediaan".
- `leave.test.js` — het vertrektadvies: wanneer weg, vanaf welk punt, en eerlijk "onbekend" als de afstand mist; vanaf de tent telt de app de gemeten stukken tent → ingang en ingang → podium op, en zonder één van de twee is er geen afstand. De routezoeker telt ook langere paden door gemeten stukken op, laat een directe meting voorgaan en stopt bij drie stukken.
- `walkclock.test.js` — het rekenwerk van de loopklok: verstreken seconden, de kloktekst, de 15-secondengrens en de festivaldag in Europe/Amsterdam.
- `geofix.test.js` — de gps-kant: kwaliteit en nauwkeurigheid, het wegen en verfijnen van herhaalde metingen, het weigeren van een uitschieter, en de 5-metergrens van de tent.
- `gpx.test.js` — het lezen van een GPX: afstand over de punten, een gat van meer dan een kilometer overslaan, en de tijd tussen het eerste en laatste punt.
- `act-status.test.js` — de splitsing tussen bevestigde acts en geruchten die de app overal gebruikt.
- `news-feed.test.js` — het lezen van RSS-feeds, de officiële updates-pagina en de sitemap-terugval (met echte `lastmod`-datums), het Lowlands-filter, het weren van een oude editie, het herkennen van kaartverkoopnieuws, het lezen van Ticketmaster-events (2027 wel, 2026 niet, geen verzonnen verkoopstart, als gerucht in plaats van officieel bericht, en een antwoord zonder leesbare JSON dat geen lege lijst is), het lezen van de officiële verkoopdatum uit een lowlands.nl-bericht (met tijd, zonder jaartal het editiejaar, geen onmogelijke datum, alleen een datum bij de verkoopwoorden in plaats van de festivaldatum, en nooit bevestigd door een andere site, en de prijs en het maximum per persoon uit dezelfde zin als de verkoop, met "vanaf" ervoor en geen bedrag uit een andere zin), de bronnenlijst, en de directe verkooplink uit de hrefs van een officiële kaart (relatief wordt volledig, mailto telt niet, een Ticketmaster-event wint van de ticketpagina, en een event van een oude editie levert niets op).
- `news-refresh.test.js` — verversen in workerd met een eigen feed én een eigen lowlands.nl-pagina, met per bron de juiste bronregel, de sitemap die pas inspringt als de updates-pagina niets oplevert, een 2027-event van Ticketmaster dat als Belangrijk bericht binnenkomt met de bel van de planner (en een event van 2026 dat niets doet), de kaart die vanzelf op bevestigd springt als lowlands.nl de verkoopdatum meldt (en op verwachting blijft bij een bericht zonder verkoopdatum), de bel die de planner één keer zet bij de sprong naar bevestigd (ook als het bericht al in de lijst stond, en niet opnieuw bij de volgende stand), de bel die de planner zelf stuurt bij kaartverkoopnieuws (één keer, voor allebei, zonder tweede bel bij een volgend bericht), een Ticketmaster-pagina met HTML in plaats van JSON die als bronfout in de verversing staat in plaats van als "found 0", en vier bronnen naast elkaar die elk op hun eigen manier mislukken (HTML met een 503 die via de sitemap alsnog nieuws levert, een RSS-bron waarvan de tweede URL werkt, een RSS-bron met HTTP 500 en een bron waar niets luistert), met per bron de juiste reden en zonder fout bij wie het alsnog redde, en de verkooplink die uit de officiële update-kaart in de staat terechtkomt.
- `weather-chart.test.js` — de weericonen per WMO-code (en niets bij een onbekende code) en de temperatuurgrafiek: lijn, minimum en maximum, neerslagbalken alleen op natte uren, de urenlabels en geen grafiek zonder verloop.
- `weather-card.test.js` — de weerkaart zelf: cijfers, zonnebrandalarm, regenuren en advies per dag, en de drie lege standen (nog te vroeg, geweest, ophalen mislukt) met een geëscapete foutmelding.
- `weather-outfit.test.js` — de kleding bij het weer: t-shirt en korte broek bij warm, regenjas vanaf 30%, waterdichte schoenen vanaf 60%, hoody bij koeler weer, zonnebril vanaf UV 3, modder na buien, twee figuren in de tekening, en geen verzonnen kleding zonder cijfers.
- `weather.test.js` — de weervraag wijst naar het festivalterrein en de drie dagen, een verwachting kan pas vanaf zestien dagen vooruit (en niet daarvoor of erna), de dag bevat temperatuur door de dag, neerslag, wolken, wind en UV, de regenuren worden tijdvakken met de hoogste kans (en een droog uur splitst ze), regenuren en regenadvies spreken vanaf dezelfde grens van 30% (29% geeft geen tijdvak en "waarschijnlijk droog", 30% allebei wel), het advies volgt de vaste regels (zonnebrandalarm bij UV 6, poncho bij 60% regen, scheerlijnen bij 6 Bft) en ontbrekende cijfers blijven leeg.
- `tickets.test.js` — de kaartverkoop: de verwachting is echt een zaterdag om 11:00, de aftelklok rekent in dagen/uren/minuten/seconden en telt niet terug na de start, elk verkoopmoment heeft een bron, alle reguliere verkopen waren op zaterdag in februari om 11:00, en het patroon (4× eerste zaterdag, 3× tweede) klopt met de lijst, de kaart zegt of de datum **geschat** of **bevestigd** is, en de officiële datum uit het lowlands.nl-bericht vervangt de verwachting (zonder tijd geen aftelklok, nooit een onmogelijke datum).
- `ics.test.js` — de agenda-afspraak: 11:00 in Amsterdam wordt 10:00 UTC (in de zomer 09:00), het alarm staat op een uur en tien minuten vooraf, zonder tijd wordt het een hele-dag-afspraak zonder alarm, er komt geen eindtijd of tijdzoneblok in te staan, ontsnapte komma's en puntkomma's plus gevouwen regels blijven leesbaar, en 30 februari levert geen bestand op.
- `walks-owner.test.js` — dat alleen het eigenaar-account (op account-id) wandelingen mag importeren en verwijderen.
- `spots.test.js` — de plekken op de kaart: de vijf soorten, de naam die terugvalt op het soort, de afstand in pixels × meters, de looptijd bij 3 km/u en de grens van de kaart.

De tests bouwen de Worker zelf met esbuild (`test/build-test-worker.mjs`) en draaien hem in een echte workerd, dus ze testen dezelfde code die naar productie gaat. De workflow in `.github/workflows/tests.yml` draait `npm test` bij elke push en pull request op Node 22.

## Deployen

Er zijn twee routes: via Freebuff Sites (zo draait deze app) of op je eigen Cloudflare-account.

### Via Freebuff Sites

```bash
npm run build
```

Daarna `deploy.json` aanbieden aan de Sites-deployer: die uploadt `dist/worker.js` als Worker en `public/` als statische assets. De D1-binding heet `DB` en staat in `wrangler.jsonc`; in de hosted omgeving wordt dezelfde binding gebruikt. De inlogvariabelen (`FREEBUFF_CLIENT_ID`, `FREEBUFF_ISSUER`, `APP_ORIGIN`) vult het platform daar in — zet die niet zelf in de repo.

Preview en productie zijn aparte omgevingen met elk hun eigen database. Werk eerst in preview en publiceer pas als het daar werkt.

### Op je eigen Cloudflare-account

```bash
npx wrangler login
npx wrangler d1 create lowlands-planner     # geeft een database_id
# zet die id in wrangler.jsonc bij d1_databases[0].database_id
npm run build
npx wrangler deploy
```

Het schema en de oefendata worden bij de eerste request aangemaakt, dus migraties draaien is niet nodig. Wat je zelf moet regelen:

- **Een eigen OIDC-client.** De client-id in `wrangler.jsonc` hoort bij de Freebuff-omgeving en werkt alleen met de bijbehorende origin. Voor een eigen domein heb je een eigen client nodig; zonder die client kun je niet inloggen.
- **`APP_ORIGIN`** op je eigen origin zetten, bijvoorbeeld `https://planner.example.com`.
- **De huiscode** staat in `src/worker.js` (`JOIN_CODE`); pas die aan als je een andere wilt.

Deze route is hier niet gedraaid — de app in deze repo draait op Freebuff Sites — dus reken bij de eerste eigen deploy op wat uitzoekwerk.
