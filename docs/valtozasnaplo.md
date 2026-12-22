# Változásnapló

A verziószám dátum alapú (`ÉÉÉÉ.HH.NN`), ld. `deploy/README.md` „Ágak, verziók, kiadások”.

## Csak a teszten (staging) — még nincs élesben

- **2026.12.22.15** — Dokumentumok: megnyitás a böngészőben, a dokumentum adatlapja megszűnt.
  - A PDF és a kép a böngésző saját nézegetőjében nyílik meg új ablakban (a névre vagy a szem gombra kattintva);
    a többi fájl (Word, Excel, szöveg) letöltődik. A beépített előnézet (PDF.js) kikerült.
  - A sor végén Művelet oszlop: megnyitás és „…” gomb. A „…” ablakban: Adatok szerkesztése (név, típus, ingatlan,
    bérlő, tulajdonos, megjegyzés), Új verzió feltöltése, Verziók és napló (minden verzió megnyitható/letölthető),
    Letöltés, Törlés.
  - A rezsitételek mellékletei és az elkészült átadás-átvételi jegyzőkönyv is így nyílik meg (a jegyzőkönyv elkészülte
    után kérdés: „Megnyitod most?”). A Naplóban a dokumentumok neve már nem hivatkozás.
- **2026.12.22.14** — E-mailek és PDF-ek az alkalmazás arculatával.
  - Minden kimenő e-mail (bizonylat, felszólítás, emlékeztetők, regisztráció, meghívó, jelszó, előfizetés): szürke
    háttéren fehér kártya vékony kobaltkék felső csíkkal, fölötte a házas logó és a „Lakáskezelő” felirat, Poppins betű
    (ahol a levelezőprogram nem tölti be, ott rendszerbetű), kobaltkék gomb 4 px sarokkal. A levelek szövege nem változott.
  - PDF-ek (bizonylat, adókimutatás, átadás-átvételi jegyzőkönyv): beágyazott Poppins betű, kobaltkék felső csík és logó,
    halványkék-szürke dobozok 4 px-es sarokkal; a bizonylat végösszege halványkék dobozban, kobaltkék összeggel
    (sztornónál piros). Az elrendezés és a tartalom nem változott.
- **2026.12.22.13** — Fejléc: a Felhasználók és a Beállítások ikonja a csengő mellé került (Beállítások csak
  adminisztrátornak), az oldalsáv menüjéből lekerültek; az aktív oldal ikonja kiemelt. A profil előtt halvány függőleges
  vonal választja el a funkciógombokat.
- **2026.12.22.12** — Javítás: a lenyíló mezők feliratára (pl. Rezsi felvétele, „Tétel”) kattintva a böngésző saját
  listája nyílt meg; most a feliratra kattintva is az alkalmazás saját listája nyílik (újabb kattintásra bezárul).
- **2026.12.22.11** — Lenyíló listák: a kinyíló lista és a sorai is 4 px-re lekerekítettek (eddig 10 és 7 px).
- **2026.12.22.10** — Sarkosabb cellák: a Befizetések rács cellái és jelmagyarázata, az ingatlan Pénzügyek fülén a havi
  rezsi csempék, valamint a Rezsi rács cellái is 4 px-re lekerekítettek, mint a teendő-csempék.
- **2026.12.22.9** — Bizonylatok, Művelet oszlop: a nyomtatás és a „…” gomb a Vezérlőpult teendő-csempéinek
  stílusában (szürke csempe, keret nélkül, nagyobb ikon).
- **2026.12.22.8** — Oldalsáv: az aktív menüpont halványszürke hátteret kap, és rámutatáskor is beszürkül; a szürke
  sávok hézag nélkül érnek egymáshoz.
- **2026.12.22.7** — Sarkosabb csempék: a típus-ikoncsempék (Teendők, csengő, események) és a dátumcsempék
  (Közelgő határidők) sarka 4 px-re lekerekített, sarkosabb, mint a kártyáké.
- **2026.12.22.6** — Egybefüggő fejléc (asztali nézet): a felső sáv a teljes szélességben fut, a logó benne ül bal
  oldalt, az oldalsáv alatta kezdődik; a fejléc alatt finom árnyék. Mobilon nem változott.
- **2026.12.22.5** — Bizonylatok: új Művelet oszlop, PDF a böngésző nézegetőjében.
  - Minden bizonylattáblában (ingatlan, bérlő, tulajdonos adatlap) a sor végén nyomtatás gomb és „…” gomb.
  - A nyomtatás gomb a PDF-et a böngésző saját PDF-nézegetőjében, új ablakban nyitja meg (onnan nyomtatható).
  - A „…” felugró ablakot nyit: fent a bizonylat sorszáma és a bérlő, alatta egymás alatt a használható műveletek:
    Fizetés rögzítése, Sztornó, Letöltés (sikertelen bizonylatnál Újrapróbálás).
  - A bizonylat adatlapjáról lekerült a beépített PDF-előnézet; helyette „Megnyitás” gomb (böngésző nézegetője, új ablak).
- **2026.12.22.4** — Vezérlőpult: a négy mutatócsempe (Kiállítva, Befizetve, Kintlévőség, Rezsi) csak mutat, nem
  kattintható. A Kintlévőség csempe eddig a bérlőnkénti részletező ablakot nyitotta, ahonnan fizetési felszólítás is
  küldhető volt; az ablak megszűnt, így a felszólítás most a felületről nem küldhető (a szerveroldali funkció megmaradt).
- **2026.12.22.3** — Az ingatlan, bérlő és tulajdonos adatlapja mindig az első (Áttekintés) fülön nyílik; eddig az
  utoljára nézett fülön nyílt, ami egy másik tételnél véletlenszerűnek tűnt. A célzott hivatkozások (pl. teendőből a
  Rezsi vagy az Egyenleg, dokumentumról visszalépve a Dokumentumok) továbbra is a megfelelő fülre visznek.
- **2026.12.22.2** — „Összes teendő” felugró ablakban.
  - Vezérlőpult, Teendők: a „+ N további teendő” a teljes teendőlistát nyitja felugró ablakban (eddig helyben nyílt le).
  - Csengő: a panel alján „Összes teendő” (eddig „Összes teendő a Vezérlőpulton”), ugyanezt az ablakot nyitja, bármelyik
    oldalon. Az ablakban a sorok olyanok, mint a Vezérlőpulton; fejlécben a darabszám és a sürgősek száma.
- **2026.12.22.1** — Rövidebb fejlécek: a cím alól lekerült a magyarázó második sor az ingatlan adatlap Dokumentumok és
  Ingatlannapló fülén, a Beállítások fül „Havonta ismétlődő rezsitételek” kártyáján, valamint a bérlő és a tulajdonos
  adatlap Dokumentumok fülén.
- **2026.12.21.16** — Táblázatfejléc: minden táblázat fejléce halványszürke hátteret kap (mint az ingatlan adatlap
  Bérlők fülén), így jobban elválik a soroktól.
- **2026.12.21.15** — Egységesebb listák.
  - Ingatlanok, Tulajdonosok, Bérlők: a kereső a lista kártyájának tetején, saját sávban; a cím és a gombok egy sorban.
  - Bérlők és Tulajdonosok lista: a sor végén a szerkesztés- és törlés-gomb helyett nyíl, mint az Ingatlanok listában;
    a sorra kattintva az adatlap nyílik, ott van a szerkesztés (kártyák) és a törlés.
  - Dokumentumok: a PDF-fájlok csempéjén egyszerű, nagyobb PDF-ikon (külön „PDF” felirat nélkül); az ikon a menüvel
    egyező Phosphor készletből.
- **2026.12.21.14** — Láthatóbb fülek, egyszerűbb csempék.
  - Minden füles oldalon (ingatlan, bérlő, tulajdonos adatlap, Beállítások) a fülsáv halványkék, az aktív fül fehér,
    lekerekített „chip” kék felirattal; mobilon a sáv vízszintesen görgethető.
  - Ingatlan adatlap, Áttekintés: a négy csempén csak a cím és az összeg (a harmadik, magyarázó sor lekerült).
- **2026.12.21.13** — Apróságok.
  - Felhasználók lista: a saját név mellől lekerült a „(te)” jelölés.
  - Ingatlan adatlap, Legutóbbi események: a pötty helyett típus-ikoncsempe, mint a vezérlőpult Teendőinél
    (lejárt fizetés piros, kiállított bizonylat kék, befizetés zöld).
- **2026.12.21.12** — Vezérlőpult: az ingatlankártyákon nem látszik a bérlő neve (csak az ingatlan neve és állapota).
- **2026.12.21.11** — Belépés és regisztráció Google-lel; cím és telefon a regisztrációnál.
  - Belépés: „Bejelentkezés Google-lel” gomb. Meglévő fióknál azonnal belép (e-mailes belépési kód nélkül, mert a
    Google igazolta a fiókot); új e-mail-címnél a regisztráció kiegészítése következik (név és e-mail kitöltve,
    jelszó nem kell). A gomb csak akkor jelenik meg, ha a szerveren be van állítva a Google kliensazonosító.
  - Regisztráció: „Regisztráció Google-lel” gomb; új kötelező mezők: cím és telefonszám. A cím a bizonylat
    kiállítói adataiba is bekerül kezdőértéknek (a Beállításokban módosítható).
  - A belépő és a regisztrációs oldalon csak az űrlap látszik (az illusztráció lekerült).
- **2026.12.21.10** — Vezérlőpult: szellősebb, átláthatóbb ingatlankártyák; az egyenleg kiemelve nagy számmal
  (pirosan, ha tartozás), alatta a bérleti díj, a rezsi és a következő bizonylat tágabb sorokban.
- **2026.12.21.9** — Javítások.
  - Ingatlan adatlap, Adatok fül: a Tulajdonosok kártya és az alatta lévő kártyák között újra van hézag.
  - Vezérlőpult, üdvözlő sáv: a gombok újra jobbra, az illusztráció előtt; az illusztráció nem lóg ki a sávból.
- **2026.12.21.8** — Új üdvözlő sáv, kevesebb magyarázó szöveg.
  - Vezérlőpult: az üdvözlő kártya halvány kék sáv lett; balra a köszönés és alatta a gombok, jobbra nagyobb
    illusztráció, amely a sáv aljára ül és felül kilóg.
  - Adókimutatás: lekerült az alcím, a „Kedvezőbb: … kevesebb” címke (a kedvezőbb csempe zöld kerete maradt), a bérlő
    által levont SZJA mondata és az egyéb költségek magyarázata. Befizetések: lekerült az oldal alcíme.
  - Bérlők lista: a „Díj alapja” oszlop megszűnt (a devizanem a bérlő adatlapján és űrlapján látszik).
  - Adatlapok (ingatlan, bérlő, tulajdonos): az adatkártyák nem helyben szerkeszthetők, hanem a kártya fejlécében
    lévő kék „Szerkesztés” gombbal, popupban (ugyanazokkal a mezőkkel és ellenőrzéssel); a kártyán csak az értékek
    látszanak. A „Kattints egy adatra, és írd át…” súgó lekerült.
  - Minden „Szerkesztés” gomb kék (a listák ceruzás gombjai, a felhasználók és a rezsitételek sorai is).
- **2026.12.21.7** — Egysoros listák, halvány pillék.
  - Minden listában csak egy sor szöveg van soronként (a második, kisbetűs sor megszűnt, pl. cím, telefonszám, „minden
    hó 1.”, feltöltő neve); a sorok magassága a korábbi maradt. Az Ingatlanok lista alatti megjegyzés is lekerült.
  - A pillék (állapotcímkék, rezsi- és befizetés-jelölők) a teendő-csempék stílusát kapták: halvány háttér, élénk
    színű felirat.
  - Vezérlőpult: a négy összeg-csempén csak a cím és az összeg (a Kintlévőség csempéje kattintásra továbbra is
    megnyitja a részleteket).
  - Ingatlan adatlap, Pénzügyek fül: a Rezsi és a Befizetések egy-egy saját hátterű kártyán, nagyobb címmel; a fül
    tetején lévő „Rezsi / Befizetések” ugróhivatkozások megszűntek.
- **2026.12.21.6** — Apró igazítások.
  - Ingatlan adatlap, Pénzügyek fül: a Befizetések kártyái a Rezsi-kártyákkal egy vonalban, kiérnek a szélig.
  - Tulajdonos adatlap, Áttekintés: az Összegzés helyett négy csempe (Ingatlanok, Kiadva, Kiállítva, Bizonylatok).
  - A sorvégi gombok ikonjai (megnézés, letöltés, kifizetve, sztornó, szerkesztés, törlés, újrapróbálás) és a
    popupok bezáró ikonja a menüvel egyező Phosphor készletből.
  - Vezérlőpult: kisebb üdvözlő illusztráció, több hellyel a gombok mellett.
- **2026.12.21.5** — Letisztultabb oldalak, popupok görgetés nélkül, új illusztrációk és ikonok.
  - Az oldalcímek alatti állapotsor (pl. „4 ingatlan, 4 kiadva”) és a listák alatti magyarázó szövegek megszűntek.
  - Adatlapok (ingatlan, bérlő, tulajdonos, bizonylat, dokumentum): csak a morzsamenü (a szülőoldalak), a nagy cím és
    a gombok; az alcím és az állapotcímke lekerült.
  - Minden lista legfeljebb 50 sort mutat, alul lapozóval.
  - Egy sorban minden kártya egyforma magas (az adatlapok panelei is soronként igazodnak).
  - Befizetések: a hónapra kattintva a részletek felugró ablakban nyílnak (a rácsban és az ingatlan havi csempéin is).
  - Popupok: nincs bennük görgetés, a magasságuk a tartalomhoz igazodik. A bérlő-űrlap háromoszlopos, a devizaválasztó
    csempékből áll, a jegyzőkönyv tömörebb.
  - Vezérlőpult: „Szia, …!” köszönés; a Teendők és a csengő soraiban típusonként színes ikoncsempe (fizetés, szerződés,
    rezsi, bizonylat, előfizetés), a sor egésze kattintható; a „Mentés képként” gomb megszűnt.
  - Tulajdonosok lista: az Ingatlanok oszlop helyett a tulajdonos címe. Bérlők lista: a Beköltözésnél csak a dátum.
  - Adókimutatás: a „Tájékoztató jellegű becslés” megjegyzés a lap tetején. Következő bizonylat: „Rezsi” felirat.
  - Új illusztrációk (Home Owner csomag, a fő színre festve) és új menüikonok (Phosphor).
- **2026.12.21.4** — Értesítések a csengőben; teli címkék; egyszerűbb oldalak.
  - A fejlécben csengő: minden teendő egy helyen, az összes ingatlanra (lejárt fizetés, hiányzó vagy kitöltendő rezsi,
    sikertelen vagy várakozó kiküldés, lejáró szerződés, előfizetés). A számláló a nyitott teendők száma, piros, ha
    van sürgős. A figyelmeztető sávok (ingatlan: Rezsi / Hátralék; előfizetés) és a „Tesztkörnyezet” sáv megszűntek.
  - A címkék (pl. Kiadva, Hiányzik, Rögzítve, „5 sürgős”) teli, erős színűek, fehér betűvel.
  - Vezérlőpult: a Teendők listában legfeljebb 4 sor, a többi a „+ N további teendő” alatt.
  - Bérlő adatlap: az „Egyenleg” fül neve „Folyószámla”, rajta csak a tranzakciók (az összesítők a lap tetején).
  - Befizetések: a „Csak a hátralékkal rendelkezők” kapcsoló megszűnt.
- **2026.12.21.3** — Saját fő szín és illusztrációk.
  - Fő szín: kobalt éjkék (#1D3FA6) a türkiz helyett.
  - Rajzolt illusztrációk (unDraw, a fő színre festve): üdvözlő kártya a Vezérlőpulton; kéthasábos belépés és
    regisztráció (tétlenség miatti kiléptetés után „viszlát” rajz); üres listák (ingatlan, bérlő, bizonylat,
    dokumentum, befizetés, nincs találat); „nem található” adatlapok rajzzal és vissza-gombbal.
- **2026.12.21.2** — Új arculat a „Nowa” admin-sablon kinézete alapján, saját kóddal.
  - Betű: Poppins (a Geist helyett). Türkiz fő szín, nagyon halvány háttér; fehér oldalsáv nagybetűs „Menü” felirattal,
    az aktív menüpontot türkiz szín és az oldalsáv szélén függőleges csík jelzi; fehér felső sáv a felhasználóval és a
    kilépéssel. Kártyák halvány kerettel és lágy árnyékkal; nagybetűs oldal- és kártyacímek, előttük türkiz csík;
    halványan színezett állapotcímkék.
  - A figyelmeztető sávok (ingatlan: Hátralék / Rezsi; előfizetés) a tartalom teljes szélességében.
- **Üzemeltetés (2026.12.21)** — A szerver t3.small (2 GB) lett. A rövid ideig futó design-környezet (8444-es port,
  `design` ág) megszűnt, az új arculat a tesztre került. Felhasználói változás nincs.
- **2026.12.21** — Megbeszélés pontjai: visszamenőleges rezsitétel, leolvasási emlékeztető, új fülek (F-61–F-70).
  - Fix rezsitétel szerkesztésekor „Hatály” választható (az elmúlt 12 hónap): a már kiszámlázott hónapok
    különbözete bérlőnként egy „Egyenleg-korrekció” sorként kerül az egyenlegbe; új bizonylat nem készül (F-61).
  - Mérőóránként (villany, gáz, víz) „Leolvasás e-mailben”: 30 / 60 / 90 naponta levél a bérlőnek, hogy olvassa
    le az órát és válaszoljon az állással (F-62).
  - Bizonylaton és a bizonylat adatlapján: „Átutalandó tárgyhóra vonatkozóan” (F-63).
  - A havi csempék teljes szélességben, széles kijelzőn 12 egy sorban, kisebben 2×6 (F-65).
  - Ingatlan adatlap fülei: Áttekintés · Pénzügyek · Bizonylatok · Adatok · Dokumentumok · Napló · Beállítások;
    a Beállítások fülön a szerződés és bizonylat adatai, az ismétlődő rezsitételek és a beköltözési tudnivalók
    (F-66, F-67). Az Adatok fülön a bérlő kártyáján nincs Egyenleg sor (F-68).
  - A bizonylat-előtag egyedi: foglalt előtagnál felugró ablak jelzi, melyik ingatlané (F-69).
  - 60 perc tétlenség után automatikus kijelentkezés; minden kattintás újraindítja az időt (F-70).
- **2026.12.15** — Előző egyenleg a bizonylaton; Pénzügyek fül az ingatlan adatlapján (F-41, F-58, F-59).
  - A bizonylaton a végösszeg alatt az előző egyenleg (hátralék vagy túlfizetés) és a „Fizetendő összesen”,
    tájékoztatásul (a bizonylat összegének nem része); a kísérő e-mailben és a bizonylat adatlapján is (F-41).
  - Az ingatlan adatlapján új „Pénzügyek” fül: a rezsi havi csempékkel (a Befizetések mintájára: rögzítve /
    kitöltendő / hiányzik), a kiválasztott hónap tételei, a befizetések, a bizonylatok és az ismétlődő
    rezsitételek egy helyen; a „Rezsi” menüpont megszűnt (F-58, F-59).
  - Ingatlanok: a Mind / Kiadva / Üres / Inaktív szűrő megszűnt; az inaktív ingatlanok a lista végén.
  - Ingatlan adatlap: a figyelmeztető sáv új, semleges kinézetű — soronként egy teendő (Rezsi, Hátralék) a
    megoldás gombjával.
- **2026.12.07.2** — Menü: csoportcímek nélkül, egy listában.
- **2026.12.07** — Ingatlan adatlap: egy „Adatok” fül; bizonylatok: megtekintés gomb; a Bizonylatok menüpont megszűnt.
  - Az ingatlan adatlapján a „Bérlő és szerződés”, a „Tulajdonosok” és az „Adatok” fül egy „Adatok” fül lett
    (bérlő és szerződés, tulajdonosok, alap- és műszaki adatok, beköltözési tudnivalók, bérlők).
  - A bizonylatlistákban új szem ikon a bizonylat megtekintéséhez; a fizetés rögzítése gomb (pipa) zöld.
  - A „Bizonylatok” menüpont megszűnt; a Vezérlőpult „Bizonylat készítése” gombja közvetlenül a készítő ablakot
    nyitja. A havi bizonylatlista (ZIP-export, sikertelenek újrapróbálása) a Vezérlőpult „Kiállítva” mutatójáról
    és a teendőkből továbbra is elérhető.
  - Menü: az „Árfolyamok” a Beállítások alá került (külön fül a Beállítások és a Napló mellett); a „Partnerek”
    csoport neve „Alapadatok” (Tulajdonosok, Bérlők); a „Befizetések” a Kimutatás csoportba került (a Pénzügy csoport
    megszűnt).
- **2026.12.04** — Előkészület a sybell VPS-re költözéshez (nincs felhasználói változás).
  - A számla-PDF-ek S3-tárolója kulccsal is elérhető (`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` a `.env`-ben);
    kulcs nélkül minden a régi (az EC2 gépszerepköre).
  - `deploy/vps/`: a költözés kipróbált szkriptjei (VPS-előkészítés, titkosított adatátvitel, visszatöltés
    sorszám-ellenőrzéssel, tanúsítvány, kitétel SSH-val, éjszakai mentés, ellenőrzés) és a menet leírása.
- **2026.12.01.8** — Vezérlőpult, ingatlanlista, napló, jegyzőkönyv, rezsi gyorsfelvétel (F-21, F-23, F-38, F-42, F-44–F-56).
  - Vezérlőpult: a mutatók kattinthatók (Bizonylatok, Befizetések, Rezsi); a Kintlévőség ablakban bérlőnként a
    rendezetlen bizonylatok, felszólítás küldése, egyenleg, befizetések (F-46, F-51). A lejárt fizetés teendőnél
    „Felszólítás”: e-mail a bérlőnek a lejárt bizonylatokról és a bankszámlaszámról (F-44).
  - „+ Rezsi felvétele” gomb a Vezérlőpulton, az Ingatlanok, a Rezsi oldalon és az ingatlan adatlapon: egy tétel
    rögzítése egy ablakban (F-56). A Rezsi oldalon a „Tétel” legördülő lista lett.
  - Ingatlanok: a minta szerinti oszlopok (cím, állapot, bérlő, díj, egyenleg, rezsi, következő bizonylat), szűrő
    (Mind / Kiadva / Üres / Inaktív), keresés címre és bérlőre (F-55).
  - Bérlő adatlap: az egyenleg a lap tetején, minden fülön; az ingatlan Bérlő fülén az első sor (F-48).
  - Adókimutatás: a bevétel alatt az ebből levont SZJA (F-45).
  - Bizonylat PDF melléklete: Lakbér / Rezsi tételenként, részösszeggel / Összesen (F-50).
  - Ingatlan adatlap új „Napló” füle: be- és kiköltözés, díjváltozás, jegyzőkönyv, költség, felszólítás, és kézi
    bejegyzések (F-21).
  - Átadás-átvételi jegyzőkönyv be- és kiköltözéshez: mérőóra-állások, leltár (a következő jegyzőkönyv ebből indul),
    kulcsok, észrevételek; aláírható PDF (F-23).
  - A havi rácsok keskeny képernyőn az aktuális hónapra görgetnek (F-42); a fix rezsitétel módosításánál jelzés,
    hogy csak a ki nem számlázott hónapokra hat (F-38).
- **2026.12.01.7** — Bizonylat PDF, Vezérlőpult, címek, adókimutatás (F-28, F-29, F-31, F-34).
  - Bizonylat PDF: ha sok a rezsitétel, a fő táblában csak a lakbér és egy „Rezsi (N tétel)” összesítő sor áll; a
    tételek külön „Melléklet: rezsitételek” táblában, összesen sorral (F-28).
  - Vezérlőpult: a „Kiállítva” mutató alatt a lakbér és a rezsi külön; a Teendők és a Közelgő határidők kártya
    egymagas (F-29).
  - Adó és éves kimutatás: „Tájékoztató jellegű” jelölés (oldal, Excel, PDF); új „Egyéb levonható költségek” rész
    (biztosítási díj, szerződéssel kapcsolatos díj, amortizáció, javítás, egyéb), a javítás csak számlával igazolva
    számít; a tételes elszámolásban a rezsi és az egyéb költség külön sorban (F-31).
  - A bérlő, a tulajdonos és az ingatlan neve, címe hosszú szövegnél tördelődik, Enterrel ment; az ingatlan Adatok
    fülén „Teljes cím” sor (F-34).
- **2026.12.01.6** — Ingatlan adatlap fülekkel; a kiadás neve V2.0 (F-27).
  - Az ingatlan adatlapja a minta szerinti fülekre bomlik: Áttekintés (havi bérleti díj, egyenleg, idei bevétel és
    rezsi, a következő bizonylat tervezete, legutóbbi események), Rezsi (kattintható havi diagram, a hónap tételei, a
    havonta ismétlődő rezsitételek), Bizonylatok, Befizetések, Bérlő és szerződés (bérlő, szerződés- és bizonylatadatok,
    beköltözési tudnivalók, korábbi bérlők), Tulajdonosok (hányad, adószám, bevételrész), Adatok, Dokumentumok.
  - Fent figyelmeztetés, ha a közeli bizonylathoz hiányzik a rezsi, vagy van lejárt bizonylat; „Rezsi rögzítése”,
    „Bizonylat készítése” és „···” (inaktiválás, törlés) gomb.
  - A bérlő és a tulajdonos adatlapja ugyanígy fülekkel (Áttekintés, Bizonylatok / Ingatlanok, Egyenleg, Adatok,
    Dokumentumok).
  - A menü alján a kiadás neve V2.0.
- **2026.12.01.5** — Befizetések oldal és az ingatlan Befizetések füle (F-26).
  - Új menüpont (Pénzügy → Befizetések): ingatlanonként és havonta, kifizették-e a bizonylatot (zöld: kifizetve, ezer
    Ft-ban; kék: nyitott, még nem járt le; sárga: részben; piros: lejárt), soronként a hátralék. Fent a várt, a
    befizetett összeg és a hátralék; szűrhető ingatlanra, évre, és csak a hátralékkal rendelkezőkre.
  - Egy cellára kattintva a hónap részletei (bizonylat, határidő, várt, befizetve), és onnan befizetés rögzíthető.
  - Alul az év befizetéseinek listája (törölhető); új befizetés bizonylathoz kötve vagy anélkül is felvehető.
  - A bizonylathoz nem kötött befizetés a bérlő legrégebbi rendezetlen bizonylatára számít.
  - Az ingatlan adatlapján új „Befizetések” fül ugyanezzel, havi csempékkel. A „Párosításra vár” rész nem készült el.
- **2026.12.01.4** — Rezsi: havi rács ingatlanonként (F-25).
  - A Rezsi oldal (a menüben „Rezsi felvétel” helyett „Rezsi”) egy táblában mutatja az összes ingatlan havi rezsijét
    (ezer Ft-ban): zöld a rögzített, sárga a kitöltendő, piros a következő bizonylathoz hiányzó hónap, szürke, ha nem
    lakott ott bérlő; a jövőbeli hónapok üresek. Fent: hány ingatlan rezsije kész a következő bizonylatokhoz.
  - Egy cellára kattintva alul a hónap tételei látszanak (a kitöltendők összege ott beírható), és új tétel rögzíthető
    számlacsatolással; mellette az előző hónap tételei egy kattintással (vagy mind egyszerre) átmásolhatók.
  - A részletes szerkesztés (módosítás, törlés, csatolmányok) a megszokott rezsi-ablakban maradt.
- **2026.12.01.3** — Adó és éves kimutatás külön menüpontban (F-24).
  - Új oldal (Kimutatás → Adó és éves kimutatás) a 11.22-i minta szerint: tulajdonos- és évválasztó, a két számítás
    (10% költséghányad / tételes, a kedvezőbb zöld kerettel), ingatlanonkénti bontás (hányad, bevétel, költség, a bérlő
    által levont SZJA) és a tájékoztató megjegyzés.
  - Tulajdonosonként a tulajdoni hányaddal arányosan számol (üres hányadnál egyenlő arányban); „Minden ingatlan”
    választással hányad nélkül, teljes összeggel.
  - Letölthető Excelben és PDF-ben. Cégnél (nem magánszemély bérbeadó) az oldal csak tájékoztat.
- **2026.12.01.2** — Vezérlőpult: csak a minta elemei; új háttérszínek (F-19).
  - Lekerültek a diagramok és az adózási kimutatás; a Vezérlőpulton csak a teendők, a határidők, a négy mutató és az
    ingatlan-kártyák maradtak (a kimutatások az F-24-nél külön oldalra kerülnek).
  - Minden oldalon (a minta szerint): fehér oldalsáv, szürke tartalom-háttér, fehér kártyák és táblák; az aktív menüpont
    szürke kitöltést kap. A panelek fejléce kék helyett semleges világosszürke.
- **2026.12.01.1** — Új Vezérlőpult a minta szerint, mentés képként (F-19).
  - Fejléc: köszönés, a mai dátum és hogy hány ingatlan van kiadva; „Rezsi rögzítése” (a Rezsi felvételre, egy
    kiválasztott ingatlannál annak a rezsijére) és „Bizonylat készítése” (a Bizonylatokra) gomb.
  - Teendők: lejárt fizetés (bérlőnként, az egyenlegnél nem több), hiányzó vagy kitöltendő rezsi a 31 napon belüli
    bizonylathoz, sikertelen és még ki nem küldött bizonylat, lejárt és a Beállításokban megadott napon belül lejáró
    szerződés. Piros: sürgős, sárga: figyelendő; mindegyik mellett ugrás a megfelelő oldalra.
  - Közelgő határidők: bizonylatok kiállítása, fizetési határidők, be- és kiköltözés (31 napon belül), a szerződések
    lejárata (90 napon belül).
  - Mutatók: kiállítva az évben, befizetve az évben (és hány százaléka a kiállítottnak), kintlévőség (a tartozó bérlők
    egyenlege, a bérlőkhöz ugrással), rezsi az évben. Az előző évi összehasonlító szöveg megszűnt.
  - Ingatlan-kártyák: bérlő, bérleti díj, egyenleg, a következő bizonylat rezsijének állapota, a következő bizonylat
    napja; kattintásra az ingatlan adatlapja.
  - A diagramok és az adózási kimutatás alul, a „Kimutatások” alatt maradtak.
  - „Mentés képként”: a Vezérlőpult PNG-képként letölthető (a szűrők és gombok nélkül).
- **2026.11.30.8** — A bizonylat a teljes összegről szól; az SZJA csak tájékoztatás (B-06).
  - Ha a bérlő vonja le az SZJA-t, a bizonylat (PDF) tételei és végösszege a teljes összeg (lakbér + rezsi), az SZJA nem
    tételsor. A végösszeg alatt tájékoztatásul: „A bérlő által levont és befizetett SZJA” és „Átutalandó”.
  - A bizonylat adatlapján ugyanez a bontás látszik. Az egyenleg és a befizetések továbbra is az átutalandó összeggel
    számolnak (a bérlő ennyit utal, az SZJA-t ő fizeti be). Migráció nincs.
  - A már elkészült és eltárolt PDF-ek nem változnak; az új bizonylatok és a tárolt PDF nélküliek már így jelennek meg.
- **2026.11.30.7** — Egységes állapotnevek (B-05).
  - Rezsi: minden oldalon (Ingatlanok, Rezsi felvétel, ingatlan adatlap, havi lista) ugyanazok a szavak: „Rendben”,
    „Kitöltendő”, „Hiányzik”, valamint „Bizonylaton”, „Lezárva”, „Utólagos tétel”. Megszűnt a „Rögzítve”,
    az „Automatikus” és a „Nincs adat”.
  - Bizonylat: az Ingatlanok oldalon is „Kiküldve” / „Nem küldött” / „Sikertelen”, mint mindenhol máshol.
- **2026.11.30.6** — Nyelvhelyesség a felületen és a levelekben (B-01).
  - Adózási kimutatás: „Kedvezőbb, 174 780 Ft-tal kevesebb adó”; „Ebből … SZJA-t a bérlő von le a bérleti díjból, és ő
    fizet be (a bizonylatokon szerepel).”
  - Helyesírás mindenhol (felület, e-mailek, hibaüzenetek): rezsitétel, e-mail-cím, áfa (kisbetűvel),
    szerződéslejárat-értesítő, rezsiemlékeztető; a gombokon egységesen „Mégse”; „…” a „...” helyett.
  - Apróbb javítások: „Legenerálva” → „Elkészült”, hiányzó vessző a mellékletek állapotánál, „kerül felhasználásra”
    helyett „használja”; az ingatlan Rezsitételek fülén a már nem létező gombra hivatkozó súgó frissült.
- **2026.11.30.5** — Táblák kisebb képernyőn: kevesebb sortörés (B-02).
  - 1280 px széles képernyőn az Ingatlanok és a Bérlők táblában a fejlécek, az összegek, az időpontok és az ingatlan
    neve nem törnek több sorba; a Bérlők listában az ingatlan legfeljebb két sorba törik (eddig 3–4).
  - A Bérlők és a Tulajdonosok listában a „Szerkesztés” / „Törlés” gombok helyett ikongombok vannak (ceruza, kuka).
  - 1440 px alatt kisebb a cellaköz. Ennél is keskenyebb (pl. 1024 px) képernyőn a sok oszlopos tábla a saját keretén
    belül vízszintesen görgethető, az oldal nem csúszik szét.
- **2026.11.30.4** — Bizonylatok: a sztornó gomb X ikont kapott (B-03).
  - A bizonylatlistákban (ingatlan, bérlő adatlap stb.) a sztornó gomb ikonja dokumentum helyett X, piros, és a többi
    gombtól távolabb áll (teli piros gomb fehér X-szel), így nem téveszthető össze a letöltéssel. A megerősítő ablak marad: kiírja, mi történik, és
    hogy nem vonható vissza.
- **2026.11.30.3** — Javítás: a Rezsi oldal éves összege egyezik az ingatlan adatlapjával (B-04).
  - A 2/16-nál az ingatlan adatlapján 409 779 Ft, a Rezsi oldalon 435 579 Ft állt: az adatlap a mai hónapig számolt, a
    Rezsi oldal az egész évet (a decemberi 25 800 Ft-os árammal, más lakásnál az előre kitöltött hónapokkal is).
  - A Rezsi oldal összege mostantól szintén a mai hónapig számol („összesen novemberig”), és mellette látszik az egész
    évre várható összeg is; a következő év kiválasztásakor a tervezett éves összeg. Migráció nincs.
- **2026.11.30.2** — Javítás: a szerződéslejárat-értesítő (B-07 / F-12).
  - A teszten nem jött értesítő, mert a Beállításokban nem volt megadva értesítési cím (cím nélkül eddig nem ment
    levél), és az ellenőrzés csak naponta egyszer, 9:00-kor futott.
  - Ha nincs külön cím megadva, az értesítő a cég adminisztrátorainak megy.
  - Az ellenőrzés napközben (9 és 20 óra között) félóránként fut, így egy most megadott lejáratról legkésőbb fél órán
    belül szól; egy lejáratról továbbra is egyszer. A Beállítások és a bérlő adatlapjának súgószövege frissült.
- **2026.11.30.1** — Beköltözés: külön pipa az e-mailhez és a jegyzőkönyvhöz (F-04 javítás).
  - A tesztelés során egy pipa nélküli sor is kiment az e-mailben, mert eddig az e-mail minden sort vitt, a pipa csak a
    jegyzőkönyvre vonatkozott. Mostantól két oszlop van: „E-mail” (ezek a sorok mennek ki a bérlőnek) és „Jegyzőkönyv”
    (ezek kerülnek az átadás-átvételi jegyzőkönyvre). Egy sor lehet mindkettőben, vagy egyikben sem (belső feljegyzés).
  - A meglévő sorok „E-mail” pipája bekapcsolva indul (eddig is kimentek), az új sor is így jön létre.
  - Kis képernyőn a két pipa felirattal a sor alján van. Migráció: új oszlop (MoveInItems.InEmail, alapból igaz).
- **2026.11.26.2** — Felhasználói napló a Beállításokban (F-15).
  - Beállítások → „Napló” fül: ki, mikor, mit csinált, a legfrissebb elöl (100-asával, „Továbbiak betöltése”).
    Szűrhető felhasználóra (a „Rendszer” az automatikus műveleteké), típusra és ingatlanra; a `#naplo` címmel közvetlenül nyitható.
  - Minden létrehozás, módosítás és törlés bekerül (ingatlan, bérlő, tulajdonos, havi rezsi, rezsi tétel, beköltözési
    tudnivaló, bizonylat, befizetés, dokumentum, dokumentumtípus, beállítások, felhasználó), mezőnként a régi és az új
    értékkel, magyar mezőnevekkel; a hivatkozások (ingatlan, bérlő, bizonylat…) névvel. A bejelentkezések is.
  - A titkos adatok (jelszó, API-kulcs) értéke nem kerül a naplóba, csak a változás ténye. Az automatikus műveletek
    közül csak a bizonylat (ütemezett kiállítás) kerül be; a rezsi előre kitöltése nem.
  - A beköltözési tudnivalók mentése mostantól soronként frissít, így a naplóba csak a valóban változott sor kerül.
  - Migráció: új AuditEntries tábla (a napló az élesítéstől kezdve gyűlik, visszamenőleg nincs adat).
- **2026.11.26.1** — Beköltözés: tudnivalók táblázatban, átadás-átvételi jegyzőkönyv (F-04).
  - Az ingatlan „Beköltözés” fülén a szabad szöveg helyett táblázat van: Jegyzőkönyv (pipa), Megnevezés, Megjegyzés.
    Sor felvehető és törölhető; a táblázat a fülsáv Mentés gombjával mentődik.
  - A kiküldött e-mailben a tudnivalók táblázatként szerepelnek (megnevezés – megjegyzés).
  - „Jegyzőkönyv készítése”: a bepipált sorokból átadás-átvételi jegyzőkönyv (PDF) készül a kiválasztott bérlőre
    (átadó, átvevő, az ingatlan címe, ellenőrzőlista üres négyzetekkel, hely az észrevételeknek, kelt, két aláírás).
    A PDF a dokumentumok közé kerül „Jegyzőkönyv” típussal, az ingatlanhoz és a bérlőhöz kötve, és megnyílik az adatlapja.
  - Migráció: a meglévő szöveg soronként egy-egy sor lett; a „Megnevezés: megjegyzés” alakú sor a kettőspontnál
    kettéválik. Jegyzőkönyvre egyik sor sincs bepipálva.
- **2026.11.17.1** — Kódátnézés: megbízhatóbb automatikus bizonylat-kiküldés, gyorsabb egyenleg.
  - Automatikus kiküldés: eddig csak a beállított perc pontos egyezésekor indult; ha a szerver épp abban a percben
    újraindult (pl. telepítés), aznap kimaradt. Most a beállított időpont utáni 30 percen belül is pótolja, és egy
    ingatlant naponta egyszer próbál meg (hiba esetén nem küldi újra).
  - Egyenleg (bérlők, folyószámla, vezérlőpult): az előre kitöltött 24 hónap rezsijét már nem tölti be feleslegesen,
    csak a már kiszámlázott hónapokig — az eredmény ugyanaz (a valós adatokon ellenőrizve), kevesebb munkával.
  - Kivezetve a felületről már nem hívott kódrészek (kényszerített rezsi-előkészítés, a nem mutatott
    „ki nem számlázott rezsi” összeg). Migráció nincs.
- **2026.11.12.4** — Javítás: az ingatlan adatlapján nincs többé második görgetősáv.
  - Az ingatlan adatlapján a tartalom panelje mellett az egész oldal is görgethető volt (két görgetősáv). Az ok egy
    rejtett, képernyőolvasónak szánt címke volt a „Megjegyzés” táblában, amely kilógott a görgethető panelből.
    A javítás minden adatlapra és oldalra érvényes. Migráció nincs.
- **2026.11.12.3** — Adatlapok: a fejlécek halvány kék színűek (szürke helyett).
  - A táblák fejlécének és a fülsávnak a háttere halvány kék lett. Migráció nincs.
- **2026.11.12.2** — Adatlapok: a táblák fejléce és a fülsáv halvány szürke.
  - Az adatlapok tábláinak fejléce (pl. „Jelenlegi bérlő”, „Alapadatok”) és az alsó fülsáv (Bizonylatok, Rezsi, …)
    halvány szürke hátteret kapott, hogy elváljon a fehér tartalomtól. Migráció nincs.
- **2026.11.12.1** — SZJA-levonás: a bérleti díj 90%-ának 15%-a.
  - Ha a bérlő (kifizető) fizeti be az SZJA-t, a bizonylaton a levonás mostantól a bérleti díj 90%-ának 15%-a
    (10% költséghányad), nem a teljes bérleti díj 15%-a. Pl. 330 000 Ft lakbérnél 44 550 Ft (eddig 49 500 Ft).
  - A már kiállított bizonylatok nem változnak; a szabály az ezután készülőkre érvényes. Számlázón át kiállított
    számlánál és cég bérbeadónál továbbra sincs levonás.
  - Migráció nincs.
- **2026.11.11.16** — Bérlőnként választható, hogy a bizonylat a tárgyhavi vagy az előző havi rezsit vigye.
  - Bérlő adatlap, Bérlet tábla: új „Rezsi a bizonylaton” mező. „Tárgyhavi (alap)”: a bizonylat a saját hónapja
    rezsijét viszi, ahogy eddig. „Előző havi (egy hónap csúszással)”: a bizonylat a bérleti díj mellé az előző hónap
    rezsijét viszi (pl. a decemberi bizonylaton „Áram (2026. november)”), a tárgyhavi rezsi a következő bizonylatra
    marad.
  - A csúszással fizető bérlőnél minden ehhez igazodik: a „Rezsi a … bizonylathoz” jelzés, a Rezsi felvétel
    „következő bizonylat” jelölése és a rezsi-emlékeztető az előző hónapot nézi; a tárgyhavi rezsi a következő
    bizonylatig nem számít tartozásnak (utólagos tételnek); az előre kitöltés a bizonylattal rendelkező hónapot is
    kitölti, amíg a következő hónap bizonylata el nem készült.
  - Az első bizonylatra nem kerül a bérlő beköltözése előtti hónap rezsije.
  - Migráció: `TenantUtilityBillingTiming` (új oszlop a bérlőknél, alapértéke a tárgyhavi).
- **2026.11.11.15** — A számviteli bizonylat (PDF) új, áttekinthetőbb elrendezést kapott.
  - Az adattartalom változatlan: a bizonylat neve, száma, időszaka, a kiállító (név, cím, bankszámlaszám), a bérbe
    vevő (név, cím, adószám), a gazdasági esemény megnevezése, a tételek, az árfolyam-megjegyzés, a bérleti díj
    jogosultjai (név, lakcím, adóazonosító jel, tulajdoni hányad), a kelt és az aláírás helye.
  - Új elrendezés: fejléc a bizonylat adataival jobbra, a két fél egymás mellett, a tételek táblázata jobbra zárt
    összegekkel, a végösszeg kiemelve (egyetlen tételnél is látszik). A kelt a fejlécben is szerepel, a láblécben
    a bizonylat száma és az oldalszám áll. Sztornónál a „SZTORNÓ” piros felirattal a név fölött áll.
  - A bizonylat színei visszafogottak: a felső sáv és a végösszeg kiemelése sötétszürke (sztornónál piros).
  - A már elkészült és eltárolt PDF-ek nem változnak; az új elrendezés az ezután készülő (és a tárolt PDF nélküli,
    megnyitáskor előállított) bizonylatokra érvényes. Számlázóból (Billingo, Számlázz.hu) jövő számlát nem érint.
  - Migráció nincs.
- **2026.11.11.14** — Ingatlan adatlap: három csempe az idei számokkal.
  - A fejléc alatt új csempesor áll: a rezsi megoszlása körcikk-diagramon (a legnagyobb öt tétel külön szelet, a
    többi „Egyéb”; mellette a tételek összege és aránya, a szeletre állva buborék), a Bevétel (az idei időszakokra
    kiállított bizonylatok összege és darabszáma) és a Kiadások (az idén az aktuális hónapig felvett rezsi).
  - A jövőbeli hónapok előre kitöltött rezsije nem számít bele. A jóváírás (negatív összegű tétel) nem szelet: a
    jelmagyarázatban külön sorban áll, a Kiadások összegét csökkenti.
  - Migráció nincs.
- **2026.11.11.13** — A menü alján a kiadás neve látszik: V1.1.
  - Az oldalsáv alján a dátum-alapú változatszám (pl. v2026.11.11.12) helyett „V1.1” áll. A pontos változat a
    feliratra állva olvasható, és a tesztkörnyezet felső sávjában továbbra is látszik.
  - Migráció nincs.
- **2026.11.11.12** — Rezsi felvétel: az „Év” mezőben csak az aktuális és a következő év választható.
  - A Rezsi felvétel oldalon az „Év” szabadon írható szám helyett legördülő lista, két értékkel: az aktuális és a
    következő év (ezekre van a rezsi előre kitöltve). Alapból a következő bizonylat éve van kiválasztva.
  - Migráció nincs.
- **2026.11.11.11** — A rezsi előre, 24 hónapra kitöltődik: az aktuális és a következő év minden hónapja.
  - Az ingatlan rezsije a rezsi tételekből magától elkészül az aktuális és a következő év hónapjaira (a fix tételek
    összeggel, a nem fixek kitöltendőként), nem csak a hónap megnyitásakor. Fut a rezsi megnyitásakor és naponta a
    háttérben is, így évváltáskor az új következő év is kitöltődik.
  - Egy hónap akkor töltődik ki, ha még nem volt előkészítve és nincs benne tétel (a kézzel törölt tétel nem jön
    vissza), nincs rá érvényes bizonylat, és a hónapban van bérlője az ingatlannak.
  - Visszafelé csak az ingatlan első bizonylatának hónapjáig tölt (ha még nincs bizonylata: a következő bizonylat
    hónapjától), hogy a program bevezetése előtti, soha ki nem számlázott hónapok rezsije ne kerüljön magától a
    következő bizonylatra. Ilyen hónap a megnyitásával továbbra is kitölthető.
  - A rezsi tétel változása átvezetődik az előre kitöltött hónapokra, a következő bizonylat hónapjától: módosításkor
    az érintetlen havi tételek az új megnevezést és összeget kapják, új tétel a már kitöltött hónapokba is bekerül,
    törléskor az érintetlen havi tételek is törlődnek. A kézzel átírt, kitöltött, megjegyzéssel vagy csatolmánnyal
    ellátott és a már bizonylatra került tétel változatlan marad.
  - Vezérlőpult: a rezsi-kimutatás és az adóbecslés csak az aktuális hónapig számol, a jövőbeli hónapok előre
    kitöltött rezsije nem számít bele. Bizonylatra továbbra is csak a bizonylat hónapjáig felvett tétel kerül.
  - Migráció nincs.
- **2026.11.11.10** — Az utólagos rezsitétel beleszámít az egyenlegbe; az árfolyamoknál a követett deviza törölhető.
  - Egyenleg: az utólagos tétel (már kiszámlázott hónaphoz utólag felvett, még bizonylatra váró rezsitétel)
    tartozásnak számít, és beleszámít a bérlő egyenlegébe (bérlő adatlap, Bérlők lista, vezérlőpult). Az Egyenleg
    fül listájában külön sorként látszik („Utólagos rezsi: …, a következő bizonylatra kerül”), az egyenleg-sávban
    pedig „Utólagos rezsi” néven. Amint bizonylatra kerül, onnantól a bizonylat terhel (nincs dupla terhelés).
  - A még ki nem számlázott hónap felvett vagy előre behúzott rezsije továbbra sem számít az egyenlegbe; a
    „Rezsi, bizonylatra vár” jelző lekerült az egyenleg-sávról.
  - Az egyenleg-sávról az „Utolsó befizetés” jelző is lekerült (a befizetések az Egyenleg fülön látszanak).
  - Bérlő adatlap, Bérlet tábla: a „Lakbér fizetése” mező megszűnt (a lakbér mindig előre fizetendő). Csak annál a
    bérlőnél látszik, akinél korábban „Utólag” volt beállítva; átállítás után ott is eltűnik.
  - A táblázat minden sorának végén kuka ikon áll; megerősítés után a deviza lekerül a listáról, és a bérlők
    deviza-választékából is. Később a „Deviza hozzáadása” gombbal újra felvehető.
  - Nem törölhető az a deviza, amelyik egy bérlő bérleti díjának devizája (a program megmondja, hány bérlőnél;
    előbb őket kell átállítani), és a három alap deviza sem (EUR, USD, GBP: náluk a kuka szürke).
  - Devizát a cég adminisztrátora törölhet. Új végpont: `DELETE /api/exchange-rates/{kód}`. Migráció nincs.
- **2026.11.11.9** — Az egyenlegben csak a kiszámlázott összeg számít; a Bérlet tábla és a rezsi ablak egyszerűsödött.
  - Egyenleg: a felvett (vagy a rezsi tételekből előre behúzott), de még bizonylatra nem került rezsi nem számít
    bele a bérlő egyenlegébe — abba csak a kiállított bizonylatok és a befizetések. Érinti a bérlő adatlapját
    (egyenleg-sáv, Egyenleg fül), a Bérlők lista Egyenleg oszlopát és a vezérlőpult „Összesített egyenleg” és
    „Várt és kifizetett” részét.
  - A még ki nem számlázott rezsi összege a bérlő egyenleg-sávjában tájékoztatásul továbbra is látszik („Rezsi,
    bizonylatra vár”, „nincs az egyenlegben” megjegyzéssel); az Egyenleg fül listájában már nem szerepel.
  - Bérlő adatlap, Bérlet tábla: a „Szerződés lejárata” mező megszűnt; a lejárat a csempén látszik, és ott a
    ceruza gombbal adható meg, módosítható vagy törölhető.
  - „Lakbér fizetése”: csak az „Előre (tárgyhó)” választható. Az „Utólag” csak annál a bérlőnél látszik, akinél
    korábban az volt beállítva.
  - Árfolyamok: az angol font (GBP) is bekerült az EUR és az USD mellé. A program ugyanúgy az MNB
    árfolyam-szolgáltatásából (API) kérdezi le, óránként és a „Frissítés most” gombbal. A bérlőnél a bérleti díj
    devizája GBP is lehet (a bérlő adatlapján mostantól az USD is választható, ahogy az űrlapon eddig is).
  - Árfolyamok: új devizák vehetők fel. A „Deviza hozzáadása” gomb ablakában az MNB által közölt, még nem követett
    devizák listája áll (kód, megnevezés, aktuális árfolyam; kódra és névre kereshető); a „Hozzáadás” gombbal a
    deviza felkerül a listára, és onnantól óránként frissül. Devizát a cég adminisztrátora vehet fel. A táblázat
    a megnevezést is mutatja.
  - A bérlőnél a „Bérleti díj devizája” (adatlap és űrlap) a forint mellett minden követett devizát felkínál,
    névvel és kóddal.
  - Bérlő adatlap: a „Bérlet kezdete” csempe megszűnt; három csempe maradt (Szerződés lejárata, Kiállítva
    összesen, Kiállítva az aktuális évben). A beköltözés dátuma a Bérlet táblában továbbra is látszik.
  - Rezsi ablak: a „Rezsi tételek behúzása” sáv megszűnt (a tételek megnyitáskor maguktól bekerülnek). Ahol a
    megnyitás nem húzza be őket (már kiszámlázott hónap, bérlő nélküli hónap, későbbi hónap, vagy utólag felvett
    rezsi tétel), ott a tétel a „+ Sor hozzáadása” gombbal kézzel vehető fel.
  - Migráció nincs.
- **2026.11.11.8** — Bérlő adatlap: az Összegzés négy csempe lett.
  - Az „Összegzés” tábla helyett az egyenleg-sáv alatt négy csempe áll egy közös keretben: Bérlet kezdete (alatta,
    mióta bérlő), Szerződés lejárata (alatta, hány nap múlva jár le, vagy a lejárat-jelzés), Kiállítva összesen és
    Kiállítva az aktuális évben (alattuk a bizonylatok száma).
  - A „Kiállítva 2026-ben” felirat helyett „Kiállítva az aktuális évben” áll. A „Bizonylatok” és az „Utolsó
    bizonylat” sor megszűnt; a bizonylatok száma (és a sikertelenek jelzése) a csempék alatt látszik.
- **2026.11.11.7** — Rezsi ablak: a rezsi tételek alapból ott vannak; nincs üres új sor.
  - A hónap megnyitásakor a rezsi tételek maguktól bekerülnek (a fixek összeggel, a nem fixek kitöltendőként),
    nem kell megnyomni a „Rezsi tételek behúzása” gombot. A gomb megmarad a később felvett rezsi tételek
    pótlására.
  - Biztonsági feltételek — a megnyitás csak akkor készíti el a hónapot, ha:
    - a hónapban még nincs egyetlen tétel sem, és még nem volt előkészítve (a törölt tétel nem jön vissza);
    - a hónapra még nincs érvényes bizonylat (különben a fix tétel utólagos tételként még egyszer számlázódna);
    - a hónapban volt bérlője az ingatlannak;
    - a hónap nem későbbi a következő bizonylat hónapjánál, és belül van a 36 hónapos ablakon.
  - Az „Új tételek” alatt alapból nincs üres sor: a „+ Sor hozzáadása” gomb nyit egyet.
  - Migráció nincs.
- **2026.11.11.6** — A kiemelő szín újra narancs (#F4511E).
  - A kék próba után visszaállt a minta szerinti narancs: jelölő, fókusz, kijelölés, megnyitható sorok
    rámutatása, fülek aláhúzása, diagramok kiemelt sávjai. Más nem változott.
- **2026.11.11.5** — A kiemelő szín narancs helyett kék.
  - Az aktív menüpont jelölője, a fókusz, a kijelölés, a megnyitható sorok rámutatása, a fülek aláhúzása és a
    diagramok kiemelt sávjai kékek (#2563EB). A fekete fő gomb és a többi szín nem változott.
  - A kiemelő szín egy helyen, a `styles.css` `--accent*` tokenjeiben cserélhető; a diagramok is ezt követik.
- **2026.11.11.4** — Új arculat a megadott minta alapján (az egész felületen).
  - Váz: világosszürke háttér; az oldalsáv a háttéren ül, a tartalom egy nagy fehér, lekerekített lapon.
  - Oldalsáv: a márkajel és a felhasználó fehér kártyában; csupa nagybetűs, ritkított csoportcímek; az aktív
    menüpont fehér kártya, narancs jelölővel a bal szélen.
  - Színek: a fő gomb fekete, a többi gomb fehér, vékony szürke kerettel; a kiemelő szín narancs (jelölő, fókusz,
    kijelölés, diagram-sávok). A zöld márkaszín megszűnt.
  - Gombok és mezők: alacsonyabbak (36, illetve 38 px), 8 px lekerekítéssel, vékonyabb betűvel.
  - Táblázatok: halványszürke fejléc, oszlopelválasztó hajszálvonalak; megnyitható sornál rámutatáskor narancs
    árnyalat és jelölő a bal szélen.
  - Állapotok: kis, pasztell hátterű címkék ikon nélkül (lila: rendben, sárga: figyelmeztetés, piros: hiba,
    zöld: fizetve, szürke: inaktív).
  - Vezérlőpult: a négy mutató egy közös keretben, függőleges vonalakkal elválasztva; a változás kis zöld/piros
    címkében.
  - Kisebb, egységes címsorok (oldalcím 20 px), fülek narancs aláhúzással, ablakok nagyobb lekerekítéssel.
  - Csak megjelenés változott: működés, adat és migráció nincs. A betűtípus (Geist) maradt.
- **2026.11.11.3** — Adózási kimutatás a vezérlőpulton (V1.1 / 12. pont).
  - Vezérlőpult: új „Adózási kimutatás” kártya két csempével — „Adó 10% költséghányaddal” és „Adó tételes
    költségelszámolással”. Mindkettő a kiválasztott évre és ingatlanra (vagy az összesre) mutatja a becsült
    SZJA-t (15%), alatta a bevételt, a levont költséget és a jövedelmet. A kedvezőbb csempe ki van emelve, és
    kiírja, mennyivel kevesebb.
  - Számítás: bevétel = a kiállított bizonylatok összege (bérleti díj és a bizonylatra került rezsi; a bérlő által
    levont SZJA sora nélkül; a sikertelen és a sztornózott bizonylat kimarad). 10%: jövedelem = bevétel × 90%.
    Tételes: jövedelem = bevétel − költség.
  - Költség: minden felvitt, összeggel rendelkező rezsi tétel, amely nem „tovább számlázandó” (a rezsi tételekből
    készültek és az egyedileg felvittek is). A „tovább számlázandó” tétel nem vonható le.
  - Havi bontás (lenyitható táblázat): hónaponként a bevétel, a költség, és mindkét esetben a jövedelem és az adó.
    Az éves tételes adó az éves jövedelemből számol, ezért veszteséges hónap mellett kisebb lehet a havi adók
    összegénél.
  - Ha a bérlő vonja le az SZJA-t, külön sor mutatja, mennyit vont már le a bizonylatokon.
  - Figyelmeztetés a kártyán és a rezsi ablakban az új tételeknél: minden felvitt, nem „tovább számlázandó” tétel
    költségként számít. A kimutatás becslés, nem adótanácsadás.
  - Csak magánszemély bérbeadónál látszik (cégnél nem). Migráció nincs.
- **2026.11.11.2** — Bérleti szerződés lejárata és értesítő (V1.1 / 11. pont).
  - Bérlő: új „Szerződés lejárata” dátum a bérlő adatlapján (Bérlet tábla) és a bérlő űrlapján. A lejárat nem
    lehet a beköltözés előtt.
  - Beállítások → „Bérleti szerződés lejárata”: értesítési e-mail címek (több is, legfeljebb 5, vesszővel
    elválasztva) és hogy hány nappal a lejárat előtt szóljon (1–365, alapértelmezés 30). Címek nélkül nem megy
    értesítő.
  - Az értesítő naponta egyszer, reggel 9-kor megy: egy összesített levél („Lejáró bérleti szerződések”) a
    megadott címekre azokról a bérlőkről, akiknek a szerződése a megadott napon belül lejár, vagy már lejárt.
    Kiköltözött bérlőről nem szól.
  - Egy lejáratról egyszer megy értesítő. Ha a dátumot átírják (hosszabbítás), az új dátumról megint szól, amikor
    az is a megadott napon belülre kerül.
  - Jelzés a felületen: a megadott napon belül „N nap múlva lejár”, utána „N napja lejárt” felirat a bérlő
    adatlapján (Összegzés), a Bérlők listában és az ingatlan adatlapján a jelenlegi bérlőnél.
  - Migráció: `LeaseExpiry` (Tenants: LeaseEndDate, LeaseExpiryNoticeFor; AppSettings: LeaseExpiryEmails,
    LeaseExpiryNoticeDays).
- **2026.11.11** — Több címzett a bérlő értesítőihez (V1.1 / 10. pont).
  - A bérlő E-mail mezőjébe több cím is írható (legfeljebb 5), vesszővel, pontosvesszővel, szóközzel vagy új
    sorral elválasztva. Az adatlapon a címek egymás alatt látszanak, a mező a tartalmához nő.
  - A bérlőnek szóló levelek (bizonylat, sztornó bizonylat, beköltözési tudnivalók) minden megadott címre
    kimennek: egy levél megy, amelynek minden cím a címzettje (a címzettek látják egymás címét).
  - Hibás címnél a mentés megáll, és megnevezi a hibás címet (űrlapon, adatlapon és a szerveren is).
  - Számlázó programok: a Billingo-partnerhez az összes cím bekerül, a Számlázz.hu számlára az első (az csak
    egy címet fogad). A számlát mindkét esetben továbbra is a Lakáskezelő küldi ki.
  - Teszt-környezet: a csak felhasználóknak küldő szűrés címenként érvényes — több cím közül azok kapják meg,
    amelyek felhasználóhoz tartoznak.
  - Migráció nincs.
- **2026.11.10.10** — Rezsi értesítő a kitöltendő tételekről (V1.1 / 9. pont).
  - A rezsi-emlékeztető levél (a Beállításokban megadott rezsi kontaktnak, a rezsi-határnapon) mostantól
    ingatlanonként felsorolja a teendőket:
    - a következő bizonylat hónapjának kitöltendő (nem fix, még összeg nélküli) tételeit név szerint;
    - a korábbi hónapokból megmaradt kitöltetlen tételeket, a hónapjukkal;
    - vagy azt, hogy a hónapra még nincs rögzített rezsi.
  - Akkor is szól, ha a hónap rezsije rendben van, de korábbról maradt kitöltetlen tétel. Ingatlanonként és
    időszakonként továbbra is egyszer megy ki.
  - A levél tárgya „Rezsi: kitöltendő tételek”, és gomb visz belőle a rezsi felvételre.
  - A bizonylat az emlékeztetőtől függetlenül kimegy a beállított időben. Az összeg nélküli tétel nem kerül rá;
    ha később kitöltik (például amikor megjön a szolgáltató számlája), a következő bizonylatra kerül. (Ez a
    2026.11.10.8 óta így működik.)
  - Migráció nincs.
- **2026.11.10.9** — Finomítások a tesztelés után (Mentés gomb, rezsi ablak, rezsi tétel ablak).
  - Adatlap: a módosított tábla fejléce a „Mégsem” és a „Mentés” gombbal görgetéskor a képernyő tetején marad,
    amíg a tábla látszik. Ugyanígy a fülsáv, amíg a Beköltözés fül szövege mentetlen.
  - Rezsi ablak: másfélszer szélesebb lett; a „Bezárás” és a „Mentés” gombsor görgetéskor is az ablak alján marad.
  - Rezsi ablak, kitöltendő tétel: a sorban rögtön beviteli mező van az összegnek (nincs külön „Kitöltés” gomb).
    Menthető a sor „Mentés” gombjával, Enterrel, vagy az ablak alján a „Mentés” gombbal, amely az összes kitöltött
    mezőt egyszerre menti.
  - Rezsi tétel ablak: a két beviteli mező (Megnevezés, Összeg) után következik egymás alatt a két pipa (Fix,
    Tovább számlázandó). Nem fix tételnél az Összeg mező a helyén marad, de nem tölthető ki.
  - Migráció nincs.
- **2026.11.10.8** — Rezsi reform: rezsi tételek, a hónap rezsije magától elkészül (V1.1 / 7. és 8. pont).
  - Az ingatlan adatlapján új „Rezsi tételek” fül a havonta ismétlődő rezsinek, négy oszloppal: Megnevezés,
    Összeg, Fix, Tovább számlázandó.
    - Fix tétel: minden hónapban a megadott összeggel kerül a hónap rezsijébe.
    - Nem fix tétel: az összeget havonta kell kitölteni („Kitöltendő”). Amíg nincs kitöltve, nem kerül
      bizonylatra; ha később kitöltik, a következő bizonylatra kerül, a hónapjával jelölve.
    - Tovább számlázandó = Igen: a bérleti díj már tartalmazza, ezért nem kerül külön a bérlő bizonylatára (és az
      egyenlegébe sem); csak a tulajdonosi elszámolásban szerepel. Nem: külön sorként rákerül a bizonylatra.
  - A hónap rezsije a rezsi tételekből készül el, nem kell minden hónapban kézzel felvenni:
    - gombbal: a havi rezsi ablakban a „Rezsi tételek behúzása” gomb pótolja a hiányzó tételeket;
    - magától: a rezsi-határnapon (a bizonylat előtt, hogy legyen idő kitölteni a nem fix tételeket), és
      legkésőbb a bizonylat kiállításakor, kézi és időzített kiállításnál is.
  - Az automatikus előkészítés hónaponként egyszer fut: a kézzel törölt havi tétel nem jön vissza magától.
  - Az egyedi (kézzel, akár utólag felvett) tételek továbbra is bekerülnek a bizonylatba. Az egyedi tételnél is
    beállítható a „Tovább számlázandó”.
  - A rezsi állapota három értékű lett: Rendben / Kitöltendő / Hiányzik (ingatlanlista, rezsi felvétel,
    ingatlan adatlap). A rezsi-emlékeztető a kitöltendő tételekre is szól.
  - Az összeg nélküli tétel már nem kerül (nullás sorként sem) bizonylatra, és nem zárolódik.
  - Migráció: `UtilityItems` (két új tábla, két új mező a havi tételeken; meglévő adatot nem módosít: a meglévő
    tételek egyediek, és nem „tovább számlázandók”).
- **2026.11.10.7** — Csatolmány a rezsitételhez, kiküldés a bizonylattal (V1.1 / 6. pont).
  - A rezsi felvételénél minden tételhez csatolható fájl (pl. a szolgáltatói számla vagy a mérőóra fotója): új
    tételnél a „Csatolmány” gombbal, meglévő tételnél a sor „Csatolmány” gombjával. Egy tételhez legfeljebb 10
    fájl, fájlonként 15 MB; PDF, kép és irodai fájl.
  - A csatolmány az ingatlan Dokumentumok fülén is megjelenik („Rezsi számla” típussal), ott megnyitható és
    letölthető. A tétel törlésekor a csatolmányai is törlődnek.
  - A bérlő adatlapján új beállítás, „Rezsi mellékletek”: Nincs beállítva (rákérdez) / Kapja a bizonylattal /
    Nem kapja.
  - Bizonylat készítésekor a bizonylatra kerülő tételek csatolmányai a levélhez csatolhatók:
    - ha a bérlőnél be van állítva, az dönt, a program nem kérdez;
    - ha nincs beállítva, kézi készítésnél egy ablak felsorolja a csatolmányokat (Mellékletekkel /
      Mellékletek nélkül / Mégse);
    - az időzített (automatikus) küldés beállítás nélkül mellékletek nélkül megy.
  - A bizonylat adatlapján látszik, hány melléklet tartozott hozzá, és kimentek-e.
  - A levél csatolmányai együtt legfeljebb 18 MB-ot tehetnek ki; ami ebbe nem fér bele, kimarad, és ez a
    bizonylat adatlapján látszik.
  - Telefonon a rezsi ablak sorai két szintre törnek, nem kell oldalra görgetni.
  - Migráció: `UtilityAttachments` (új mezők; meglévő adatot nem módosít).
- **2026.11.10.6** — Adatlap: mentés gombbal, figyelmeztetés mentetlen adatoknál (V1.1 / 5. pont, átdolgozva).
  - Az adatlap mezői már nem mentődnek maguktól. Amint egy tábla valamelyik mezője módosul, a tábla jobb felső
    sarkában megjelenik a „Mégsem” és a „Mentés” gomb, a módosított mező mellett pedig a „Nincs mentve” jelzés.
  - „Mentés”: a tábla összes módosított mezőjét egyszerre menti (Enter a mezőben ugyanezt teszi). Hibás értéknél
    nem ment, a hibát a mező mellett jelzi.
  - „Mégsem”: visszaírja az utoljára mentett értékeket (Esc a mezőben csak azt a mezőt állítja vissza).
  - Ha mentetlen adat van, és menüpontra, hivatkozásra vagy a Kilépés gombra kattintasz, a program rákérdez:
    „Vannak mentetlen adatok. Biztosan ki akarsz lépni?” (Maradok / Kilépés mentés nélkül).
  - A böngészőfül bezárásakor, frissítéskor és a böngésző Vissza gombjánál a böngésző saját figyelmeztetése
    jelenik meg (ennek a szövegét a böngésző adja).
  - Érvényes az ingatlan, a bérlő, a tulajdonos és a dokumentum adatlapján. Az ingatlan „Beköltözés” fülén a
    Mentés és a Mégsem gomb a fülsáv jobb oldalán jelenik meg; mentetlen szöveg nem küldhető ki.
  - Migráció nincs.
- **2026.11.10.5** — Figyelmeztetés módosított adatlap elhagyásakor (V1.1 / 5. pont, első változat).
  - Az azonnali mentés mellett kilépéskor felsorolta a módosításokat, és vissza lehetett állítani őket. A
    2026.11.10.6 felváltotta: élesbe már az új működés kerül.
- **2026.11.10.4** — Beköltözési tudnivalók e-mailben (V1.1 / 4. pont).
  - Az ingatlan adatlapján új „Beköltözés” fül: egyetlen szabad szöveg (pl. kapukód, wifi, mérőórák helye,
    szemétszállítás, hibabejelentés, házirend), legfeljebb 5000 karakter. A mező elhagyásakor magától mentődik.
  - „A bérlőnek kiküldhető” pipa: ha nincs bepipálva, a szöveg belső feljegyzés marad, és nem küldhető ki.
  - „Kiküldés a bérlőnek” gomb: megerősítés után e-mailben elküldi a szöveget. Címzett az ingatlan jelenlegi
    bérlője; ha leendő (még be nem költözött) bérlő is van, listából választható.
  - A fül mutatja, hogy a bérlő megkapta-e már, és mikor. Újra is kiküldhető, például ha változott a szöveg.
  - A levél a cég nevében megy, a válasz a cég e-mail címére érkezik (mint a bizonylatoknál).
  - Migráció: `MoveInInfo` (két új mező az ingatlanon, egy a bérlőn; meglévő adatot nem módosít).
- **2026.11.10.3** — Összesített egyenleg a Vezérlőpulton (V1.1 / 3. pont).
  - Új csempe: „Összesített egyenleg” (tartozás pirossal, túlfizetés zölddel, vagy rendezett), alatta a várt és a
    kifizetett összeg. Az Ingatlan választóval egy ingatlanra szűkíthető.
  - Új diagram: „Várt és kifizetett összeg ingatlanonként”. Az X tengelyen az ingatlanok, az Y tengelyen az összeg,
    ingatlanonként két oszlop (várt, kifizetett). A buborék és a „Táblázat” az ingatlan egyenlegét is mutatja.
  - Számítás, a teljes időszakra (az Év választó erre a részre nem hat):
    - várt: a kiállított bizonylatok (a sztornó negatív) és a bizonylatra váró rezsi;
    - kifizetett: a rögzített befizetések;
    - egyenleg: a kettő különbsége. Megegyezik a bérlők adatlapján látható egyenlegek összegével.
  - A bizonylathoz kötött befizetés a bizonylat ingatlanához, a többi a bérlő ingatlanához számít. Ingatlan nélküli bérlő
    befizetése csak az összesítettben szerepel.
  - Migráció nincs.
- **2026.11.10.2** — Ingatlanválasztó a Vezérlőpulton (V1.1 / 2. pont).
  - A fejlécben az Év mellett „Ingatlan” választó: „Összes ingatlan” vagy egy ingatlan (az inaktívak a lista végén,
    „(inaktív)” jelöléssel).
  - Egy ingatlant választva minden csak arra vonatkozik: a kiállított összeg, az előző évvel való összevetés, a rezsi,
    a havi diagramok, a bizonylatok állapota és a következő 30 nap eseményei.
  - A „Kiadott ingatlanok” csempe helyén ilyenkor az „Ingatlan állapota” látszik (Kiadva / Üres / Inaktív) a mai
    bérlő nevével. Az „Ingatlanonként” bontás eltűnik, a „Következő 30 nap” teljes szélességű.
  - Évváltáskor a kiválasztott ingatlan megmarad.
  - Migráció nincs.
- **2026.11.10** — Megjegyzés a rezsitételhez (V1.1 / 1. pont).
  - A rezsi-felvételi ablakban minden tételhez megadható egy nem kötelező megjegyzés (pl. mérőállás, a szolgáltatói
    számla száma), legfeljebb 500 karakter.
  - A rögzített tétel neve alatt látszik, és a tétel szerkesztésekor módosítható vagy törölhető.
  - Csak belső: a bizonylatra (PDF, bizonylat adatlapja, e-mail) nem kerül rá.
  - Migráció: UtilityEntryNote. Egy új oszlop kerül be; meglévő adatot nem módosít.

## Élesben

### v2026.11.04.3 — 2026. 11. 04.

- **2026.11.04.3** — Rezsi felvétel: az évválasztó és a hónapok táblázata sincs külön dobozban (csak a grafikon kártya).
- **2026.11.04.2** — Rezsi felvétel:
  - az ingatlan kiválasztása után nem ugrik fel magától a felvételi ablak, csak az ingatlan rezsi-felülete nyílik meg;
  - az ingatlanlista teljes szélességű, külön doboz nélküli táblázat.
- **2026.11.04** — Rezsi felvétel: először a lakás kiválasztása.
  - Ha több ingatlan van, az oldal egy listával indul. Minden sorban szerepel:
    - a bérlő;
    - a következő bizonylat hónapja és a kiállítás napja;
    - a rezsi állapota (Rögzítve / Hiányzik).

    Az inaktív ingatlanok a lista végén vannak.
  - Egy sorra kattintva megnyílik az ingatlan rezsi-felülete (hónapok, grafikon), és rögtön feljön a felvételi
    ablak a következő bizonylat hónapjára.
  - „Másik ingatlan” gombbal vagy a böngésző Vissza gombjával lehet visszamenni a listára. Az ingatlan címe a
    linkben is benne van (`?id=…`), így közvetlenül is megnyitható.
  - Ha csak egy ingatlan van, a lista kimarad.
  - Telefonon a lista kártyaszerű sorokból áll, nincs oldalirányú görgetés.

### v2026.11.03.21 — 2026. 11. 03.

- **2026.11.03.21** — A felvett, de még bizonylatra nem került rezsitétel is tartozásként jelenik meg a bérlő
  egyenlegében.
  - **Kinél:** az ingatlan jelenlegi bérlőjénél, mert ő kapja meg a következő bizonylaton.
  - **Folyószámla:** külön sor „Rezsi: Víz (2026. november)” megnevezéssel és „még nincs bizonylaton” jelöléssel.
  - **Összesítők:**
    - folyószámla: „Rezsi, még nincs bizonylaton”;
    - egyenleg-sáv: „Rezsi, bizonylatra vár”.

    A Bérlők lista egyenlege is tartalmazza.
  - **Bizonylatra kerüléskor:** a tétel kikerül ebből a sorból, és a bizonylat terhel helyette, tehát nincs dupla
    terhelés. Sztornó után a tétel újra itt jelenik meg.
  - **Kivételek:** a régi, kizárt tételek és a 36 hónapnál régebbiek nem számítanak bele.
  - **Lejárt hátralék:** a bizonylatra váró rezsi nem lehet lejárt, ezért nem számít bele.

### v2026.11.03.20 — 2026. 11. 03.

- **2026.11.03.20** — Egyenleg-sáv a bérlő adatlapján, a fejléc alatt.
  - Nagy számmal mutatja az egyenleget, színnel jelölve: tartozás (piros), túlfizetés (zöld), rendezett.
  - Mellette:
    - a kiállított és a befizetett összeg;
    - a lejárt hátralék (a fizetési határidőn túli, ki nem fizetett bizonylatokból, legfeljebb a teljes tartozás);
    - az utolsó befizetés dátuma és összege.
  - Gyorsgombok: „Befizetés rögzítése” és „Folyószámla”, ez utóbbi az Egyenleg fülre ugrik.
  - Telefonon az adatok egymás alá kerülnek, a négy adat két oszlopban.
  - Az Összegzés panelről az Egyenleg sor kikerült, mert a sáv mutatja.
- **2026.11.03.19** — Fizetés rögzítése a bizonylatra dátummal és összeggel, részletekben is.
  - A „Fizetés rögzítése” ablak (pipa gomb a bizonylattáblákban, gomb az adatlapon) kéri:
    - a dátumot (alapból ma);
    - a befizetett összeget (alapból a hátralék);
    - egy nem kötelező megjegyzést.

    Az ablak mutatja a végösszeget, az eddig befizetett összeget és a hátralékot.
  - Ha a bérlő fizeti az SZJA-t, a teljes összeg az SZJA-mentes végösszeg (a bizonylaton az „SZJA levonás (15%)” sor már
    levonja). Az ablakban ilyenkor „Végösszeg (SZJA-mentes)” látszik.
  - Állapot:
    - „Részben fizetve”, amíg a befizetések nem érik el a végösszeget;
    - utána „Fizetve” az utolsó részlet dátumával.

    Az adatlap a befizetéseket egyenként is listázza.
  - Minden befizetés a bérlő Egyenleg fülén is megjelenik, a bizonylatra hivatkozva. Ha ott törlöd, a bizonylat
    fizetettsége újraszámolódik. „Befizetések visszavonása”: a bizonylat összes befizetését törli.
  - Migráció: InvoicePartialPayments (befizetett összeg a bizonylaton, a meglévő befizetésekből kitöltve).
- **2026.11.03.18** — A bizonylat fizetettre állítható, dátummal.
  - A bizonylattáblákban pipa gomb, a bizonylat adatlapján „Fizetettre állítás” gomb. A fizetés napja alapból a mai
    nap, átírható; jövőbeli dátum nem adható meg.
  - A fizetett bizonylat állapota „Fizetve ÉÉÉÉ. HH. NN.”, az adatlapon külön „Fizetve” sor is van.
  - A bizonylat végösszege befizetésként a bérlő egyenlegébe is bekerül, a bizonylatra hivatkozva.
  - Visszavonás: az adatlapon a „Fizetés visszavonása” gombbal, vagy a befizetés törlésével az Egyenleg fülön. Mindkét
    esetben a jelölés és a befizetés is megszűnik.
  - Migráció: InvoicePaid. Csak új oszlopok kerülnek be; meglévő adatot nem módosít.
- **2026.11.03.17** — Egyenlegkövetés, lakbérfizetés módja és SZJA a bérlőnél, tételenkénti rezsi-zárolás.
  - Rezsi: a bizonylatra került tétel zárolt, amíg a bizonylatot nem sztornózzák. Sztornó után újra szerkeszthető, és a
    következő bizonylatra kerül. Zárolt tételnél látszik, melyik bizonylaton szerepel.
  - Utólagos tétel: már bizonylatolt hónapra is felvehető tétel, legfeljebb 36 hónapra visszamenőleg. Nem zárolt, és a
    következő bizonylatra kerül külön sorként, a hónapjával, pl. „Víz (2026. szeptember)”.
  - Bérlő adatlap → Bérlet:
    - „Lakbér fizetése”: előre (a bizonylaton a tárgyhónap) vagy utólag (az előző hónap), pl. „Bérleti díj (2026. október)”;
    - „SZJA-t fizeti” (csak magánszemély bérbeadónál): ha a bérlő, a bizonylaton „SZJA levonás (15%)” sor csökkenti a lakbért.
  - Egyenleg: a bérlő adatlapján új „Egyenleg” fül a kiállított bizonylatokkal (a sztornó negatív), a befizetésekkel és
    futó egyenleggel. „Befizetés rögzítése” gomb (dátum, összeg, megjegyzés), befizetés törölhető. Az egyenleg az
    Összegzés panelen és a Bérlők listában is látszik (tartozás pirossal, túlfizetés zölddel).
  - Javítás: a bizonylat az időszakban ott lakó bérlőé; korábban a kiköltözött bérlő is megkaphatta.
  - Migráció: BalanceAndLateUtilities. Új oszlopok és TenantPayments tábla. A meglévő rezsitételek az időszakuk aktív
    bizonylatához kötődnek (zároltak). A korábbi hónapok soha nem bizonylatolt tételei nem kerülnek utólag a következő
    bizonylatra; a sztornózott időszakéi igen.
- **2026.11.03.16** — Cégeknek: Számlázz.hu vagy Billingo összekötés.
  - Regisztrációkor választható: magánszemélyként vagy cégként / egyéni vállalkozóként adsz bérbe. A Beállításokban később is átállítható.
  - Cégnél a Beállítások → „Bérbeadó és számlázó” részben köthető össze a számlázó:
    - Billingo: API-kulcs és számlatömb;
    - Számlázz.hu: Számla Agent kulcs, nem kötelező előtag;
    - kapcsolatpróba;
    - alapértelmezett áfa a bérleti díjra és a rezsire (TAM, AAM, 27%, 18%, 5%, 0%), ingatlanonként az adatlapon felülírható.
  - Összekötés után a havi díjról valódi számla készül a számlázóban (saját sorszám, NAV-bejelentés):
    - a PDF-et onnan vesszük át;
    - a levelet a Lakáskezelő küldi;
    - a sztornó is a számlázóban készül.
  - Kiállított számla nem készíthető újra, javításhoz sztornózni kell.
  - A kulcsok a felületről nem olvashatók vissza.
  - Javítás: a sztornó mindig pontosan az eredeti végösszegét nullázza. Ha az eredeti tételei nem adják ki, egy kiegyenlítő sor kerül rá. A tesztkörnyezet mintabizonylatainál a rezsi sorok hiányoztak, ezt a mintaadatokban is javítottam.
  - Migráció: InvoicingProviders. Csak új oszlopok kerülnek be; meglévő adatot nem módosít.
- **2026.11.03.15** — „Számla” helyett mindenhol „bizonylat”, mert magánszemély bérbeadó nem állít ki számlát, csak
  bizonylatot:
  - menü, oldalcímek, gombok, fülek, táblák, ablakok és üzenetek: például „Bizonylatok” menüpont, „Bizonylat készítése”, „Sztornó bizonylat”;
  - a kiállítás szavai is átírva: „Kiállítás napja” a „Számlázási nap” helyett, „Következő kiállítás”, „Kiállítva 2026-ban”;
  - a bérlőnek küldött levél alapértelmezett szövege, a rezsi emlékeztető, a havi csomag (bizonylatok-ÉÉÉÉ-HH.zip, „Bizonylatszám” oszlop).

  Az e-mail sablonban az új helyőrző a {bizonylatszám}; a régi {számlaszám} is működik tovább. Nem változott: a
  bankszámla, a rezsi-szolgáltatók számlái (dokumentumtípus) és a saját előfizetés Billingo-számlái.
- **2026.11.03.14** — Az ikonok a Phosphor Icons készletből jönnek (MIT licenc: ingyenes, a felületen semmit nem kell
  feltüntetni). A Flaticon ikonok és a „Uicons by Flaticon” forrásmegjelölés mindenhonnan kikerültek (menü lábléce,
  platform menü). A legördülő nyíl, a kiválasztott elem pipája és az állapotcímkék ikonjai is lecserélődtek.
  A rezsi emlékeztető e-mail is a következő számla időszakát nézi (nem az aktuális hónapot): ingatlanonként a
  számlázás előtti utolsó határnapon (Beállítások → Rezsi emlékeztető, pl. 25 → dec. 1-i számlázásnál nov. 25.)
  szól, ha arra az időszakra még nincs rezsi; a levélben ingatlanonként az időszak és a számlázás ideje is szerepel.
- **2026.11.03.13** — Archiválás helyett sztornózás: a kiállított számla nem törölhető és nem archiválható, csak
  külön sztornó bizonylat készíthető hozzá (a számla sorában vagy adatlapján a Sztornózás gombbal). A sztornó
  bizonylat az eredeti sorait negatív összeggel tartalmazza, saját sorszámmal (pl. FUT-2026-011-S), az eredetire
  hivatkozva; ha az eredeti ki volt küldve, a bérlő e-mailben megkapja. Jelölés: „Sztornózott” (eredeti) és
  „Sztornó”. Mindkettő bekerül a havi csomagba (ZIP és összesítő; a sztornó negatív, így az összesen helyes).
  Sztornózás után az időszak rezsije szerkeszthető, és új számla készíthető rá („/2” sorszámmal). A korábban
  archivált számlák sztornózottak lettek, és elkészült hozzájuk a sztornó bizonylat (migráció: InvoiceStorno).
  Új: saját adatlap minden számlának. Bal oldalon:
  - az adatok;
  - a tételek;
  - a kapcsolódó bizonylatok (eredeti, sztornó, új számla).

  Jobb oldalon a PDF előnézete 60%-on. Megnyitás: a számla sorszámára kattintva.
  A „Számla csomagok” menüpont neve „Számlák”, számla ikonnal. A címkék („pillek”) doboz és kapszula nélkül:
  az állapot színes szöveg egy kis ikonnal, a szűrők aláhúzott fülként, a számlálók sima számként jelennek meg.
  Az ÁSZF-ből kikerült a Flaticon-forrásmegjelölés (a menü alján megmaradt).
- **2026.11.03.12** — Saját adatlap minden dokumentumnak (a listában a névre kattintva). Bal oldalon:
  - az adatok, helyben szerkeszthetően: név, típus, kapcsolódó ingatlan, bérlő és tulajdonos, megjegyzés; mellettük a fájl, a formátum, a méret, a verzió és a feltöltés adatai;
  - a verziók listája;
  - a napló: ki mikor töltötte fel, nézte meg, töltötte le vagy módosította.

  Jobb oldalon az előnézet, alapból 60%-os nagyítással (100% = valódi méret), +/− gombokkal, oldalszámmal.
  Fejléc-műveletek: Letöltés, Új verzió (a korábbi verziók megmaradnak, visszanézhetők és letölthetők), Törlés.
  A dokumentumtípusok szerkeszthetők: új típus, átnevezés, sorrend, törlés („Típusok” gomb, vagy a típus-választó
  „Típusok szerkesztése…” eleme). A Dokumentumok fül Feltöltés gombja a fülsáv jobb sarkába került (mint a Rezsi fülön).
  Migráció: DocumentVersions, DocumentEvents, DocumentTypes (a meglévő dokumentumok 1. verzióként, típussal megmaradnak).
- **2026.11.03.11** — Minden ikon a Flaticon ikonkészletéből (Uicons, regular rounded): menü, gombok, fülek,
  táblák, a Dokumentumok fájltípus-jelei (PDF, Word, Excel, kép, CSV), a keresőmezők, a bezáró és eltávolító gombok
  (✕ helyett), a vissza/tovább nyilak és a legördülő listák nyila, pipája. Az ikonok saját szerverről jönnek
  (a 2026.11.03.14-től Phosphor Icons).
- **2026.11.03.10** — Dokumentumok az ingatlan, bérlő és tulajdonos adatlapján (új „Dokumentumok” fül): szerződés,
  szkennelt rezsi számla, jegyzőkönyv, fotó vagy bármilyen PDF, kép, Word, Excel, szöveg (fájlonként legfeljebb 15 MB).
  Feltöltés gombbal vagy behúzással, egyszerre több fájl, folyamatjelzővel; a kategóriát a fájlnévből javasolja.
  Egy dokumentum több adatlaphoz is kapcsolható (pl. a bérleti szerződés az ingatlannál és a bérlőnél is látszik).
  Előnézet saját ablakban: PDF oldalanként nagyítással, kép, szöveg; lapozás a dokumentumok között. Átnevezés,
  kategória, megjegyzés módosítása, törlés. A fájlok az S3 tárhelyre kerülnek, ha az be van állítva, különben az
  adatbázisba (migráció: Documents, DocumentContents). A feltöltött fájl típusát a tartalma alapján is ellenőrizzük.
- **2026.11.03.9** — A kiállított számlák nem törölhetők, csak archiválhatók (a bizonylat és a PDF megmarad, de nem
  számít bele az összesítőkbe, a havi csomagba és a Vezérlőpultba; a táblákban „Archivált” címkével, halványan
  látszik). Archiválás után az időszak rezsi tételei újra szerkeszthetők, és új számla készíthető rá „/2”, „/3”
  végződésű sorszámmal (migráció: Invoices.ArchivedAt, ArchivedByUserId; az egyediség csak a nem archivált
  számlákra vonatkozik). A rezsi ablak alapból egy üres sorral nyílik, a meglévő tételek soron belül
  szerkeszthetők. A Számla csomagok év szűrője egyszerű legördülő lista, csak azokkal az évekkel, amelyekre van számla.
- **2026.11.03.8** — Arculat: mély erdőzöld (#1E5B47) fő szín, grafitszürke szöveg, meleg-szürke felületek. Emberibb,
  kevésbé „gépi” felület: nincsenek nagybetűs címkék a címek fölött, a táblafejlécek, menücsoportok és státuszcímkék
  mondatkezdők, a díszítő pöttyök eltűntek (a számlálók egy mondatban: „4 aktív, 3 hiányzó rezsi…”), a felületek
  laposak, árnyék nélkül. A szövegekből kikerült a hosszú gondolatjel és a „·” elválasztó (természetes írásjelek
  helyette; a jogi szövegekben a magyar „–” gondolatjel), az oldalcímek „Oldal | Lakáskezelő” alakúak, a Vezérlőpult
  kevesebb magyarázó alcímet kapott.
- **2026.11.03.7** — Arculat-finomítás: fekete és narancs helyett zafírkék (#2257E6) fő szín (gombok, linkek, aktív
  elemek, márkajel, diagramok), sötét tengerészkék (#13233F) szöveg, hideg kékesszürke felületek és világos
  oldalsáv. A diagramok kategóriaszínei narancs és citromsárga nélkül (színtévesztésre ellenőrizve).
- **2026.11.03.6** — Új arculat: Midnight Black (#02070A) szöveg, sötét oldalsáv és elsődleges gombok; Electric
  Blue (#0297DE) aktív elemek, fókusz és diagramok; Cantaloupe Orange (#FC734D) kiemelés (márkajel, aktív
  menüpont jelölője). Új betűtípus: Geist és Geist Mono (saját szerverről, magyar ékezetekkel). A színek
  kontrasztja WCAG AA szerint ellenőrizve.
- **2026.11.03.5** — A „Számlázás” menüpont megszűnt: számlát az ingatlan adatlapján és a Számla csomagok oldalon a
  „Számla készítése” gombbal lehet készíteni (alapból a következő számla időszakára; meglévő számlánál előbb
  rákérdez). A sikertelen számlák a Számla csomagok hónap-sorát lenyitva újrapróbálhatók, és minden számlatáblából
  (adatlapok, csomagok) törölhetők. A böngésző saját ablakai (figyelmeztetés, megerősítés, beírás) és a natív
  legördülő listák helyett mindenhol a Lakáskezelő saját, egységes dizájnú ablakai és listái jelennek meg
  (egérrel, érintéssel és billentyűzettel is).

### v2026.11.03.4 — 2026. 11. 03.

- **2026.11.03.4** — Számla generálása folyamatjelzővel (Számlázás: „Számla generálása most”, „Újrapróbálás”):
  a sáv a valós lépéseket követi (adatok, PDF, tárhely, e-mail, rögzítés), a végén az eredménnyel. A számlán a
  rezsi tételesen látszik (minden rögzített tétel külön sor, pl. Áram, Gáz, Közös költség), alatta „Összesen”
  sorral; a sorok sorrendje rögzített (migráció: InvoiceLines.Position). A már kiküldött számlák nem változnak.
- **2026.11.03.3** — A Beállítások oldal tetején „Előfizetés” rész: állapot (díjmentes / üzemeltető / próbaidő /
  aktív / fizetés sikertelen / csak olvasható), érvényesség, aktív ingatlanok, díj, mentett kártya, és gomb az
  Előfizetés oldalra (fizetés, kártya, számlák).
- **2026.11.03.2** — A „Rezsi: Rendben / Hiányzik” jelzés a következő számla időszakát nézi, nem az aktuális
  hónapot (pl. dec. 5-i számlázásnál a decemberi rezsinek kell meglennie — akár már november végén rögzítve).
  Az ingatlanlistán látszik, melyik hónap számlájához; az adatlapon és a Rezsi felvételben is ez az alapértelmezett
  hónap, a hónaptáblázat jelöli a „következő számla” hónapját. A Rezsi felvétel „Havi rezsi bontás” diagramja
  megújult (a Vezérlőpulttal egyező stílus: tengely, tételenkénti színek, buborék, kattintásra megnyíló hónap).
- **2026.11.03.1** — A Vezérlőpult a kezdőoldal: belépés után, a főoldalról és az oldalsáv logójáról is ide jut
  a felhasználó.

### v2026.11.03 — 2026. 11. 03.

- **2026.11.03** — Új „Vezérlőpult” menüpont diagramokkal, évválasztóval: kiszámlázott összeg (az előző év azonos
  időszakához mérve), rezsi összesen, kiadott ingatlanok aránya; havi kiszámlázott összeg az előző évvel
  összevetve; számlák állapota (kiküldve / nem küldött / sikertelen); ingatlanonkénti összegek; rezsi havonta
  kategóriánként; közelgő események a következő 30 napban (számla-kiküldések, be- és kiköltözések). Minden
  diagram mellett táblázatos nézet is van.

### v2026.11.02.9 — 2026. 11. 02.

- **2026.11.02.9** — Számla csomagok: a lenyíló számlalista teljes szélességű, külön keret nélkül.

### v2026.11.02.8 — 2026. 11. 02.

- **2026.11.02.8** — Számla csomagok: a hónap sorára kattintva alatta lenyílik a csomag számláinak listája
  (sorszám, ingatlan, bérlő, kiállítás, összeg, állapot, PDF-letöltés); újabb kattintásra visszazáródik.

### v2026.11.02.7 — 2026. 11. 02.

- **2026.11.02.7** — A Platform admin teljesen különálló: saját fiókok (nem a cégek felhasználói), saját belépés
  (platform-login.html: jelszó + e-mailes kód, zárolás, jelszó-beállító link, min. 12 karakteres jelszó), saját
  munkamenet. A platform-token csak a platform-végpontokat éri el, a cégek fiókjai a platformot nem; az
  alkalmazásból eltűnt a „Platform admin” gomb. Az első fiók a `PLATFORM_ADMIN_EMAIL` címmel jön létre.
- **2026.11.02.6** — Bérlő- és tulajdonos-adatlap az ingatlan-adatlap mintájára (helyben szerkeszthető
  panelek, összegzés; bérlőnél az ingatlan és a számlái, tulajdonosnál az ingatlanai hányaddal és a számlák),
  a listákból és az ingatlan-adatlapról elérhetően.
- **Beállítások / Platform admin** — A cégek Beállítások oldalán csak a rezsi-emlékeztető, a számlakibocsátó
  adatai (új: válaszcím) és a számla e-mail szövege maradt. Az e-mail küldés (Mailgun/SMTP) és a számla-tárhely
  (S3) platform-szintű lett: a cégek levelei a platform fiókján mennek, a cég nevével feladóként és a cég
  e-mail címével válaszcímként. A Platform admin külön felületet kapott (saját oldalsáv: Cégek, Fizetések,
  Díjak és fizetés, E-mail és tárhely, Szolgáltató és jogi adatok), az alkalmazásból a „Platform admin” gombbal.

### v2026.11.02.5 — 2026. 11. 02.

- **2026.11.02.5** — SaaS 4. lépés: ÁSZF (adatfeldolgozási feltételekkel) és adatkezelési tájékoztató, a
  szolgáltató adataival és a díjakkal automatikusan kitöltve (Platform oldal). Regisztrációnál kötelező az
  elfogadásuk (a változat és az időpont a cégnél tárolódik), fizetésnél a fogyasztói azonnali-teljesítés kérése.
  Platform oldal: díjmentes napok jóváírása egy cégnek, az összes díjfizetés listája. Linkek a belépési,
  regisztrációs oldalon és az oldalsávban.
- **2026.11.02.4** — SaaS 3. lépés: előfizetés. Ingatlanonkénti havi díj, éves fizetésnél kedvezménnyel,
  próbaidővel (alapár: bruttó 1990 Ft / ingatlan / hó, a Platform oldalon módosítható). Bankkártyás fizetés a Barion oldalán (a kártya a megújításokhoz elmentve), automatikus
  megújítás, minden fizetésről Billingo-számla. Sikertelen megújításnál türelmi idő, utána (és lejárt
  próbaidőnél) a fiók csak olvasható, és nem megy ki bérlői számla/emlékeztető. Előfizetés oldal (díjcsomag,
  számlázási adatok, fizetések és számlák, lemondás) és Platform oldal az üzemeltetőnek (díjszedés
  főkapcsolója, árak, ÁFA, Barion- és Billingo-kulcsok, cégek áttekintése). A díjszedés alapból kikapcsolt.
- **2026.11.02.3** — SaaS 2. lépés: önálló regisztráció (új cég, e-mail-megerősítéssel), kollégák meghívása
  e-mailben (a jelszót a meghívott maga állítja be), szerepkörök (adminisztrátor / munkatárs — a Beállításokat
  és a felhasználókat csak az adminisztrátor kezeli, a cégnek mindig marad aktív adminisztrátora). A
  rendszerlevelek (belépési kód, meghívó, megerősítés) az üzemeltető postafiókjából, a termék nevével mennek.
  Jól látható „Kilépés” gomb és a cég neve az oldalsávban. A 7 napig meg nem erősített regisztrációk törlődnek.
- **2026.11.02.2** — SaaS 1. lépés: több cég (előfizető) egy rendszerben, szigorúan elkülönített adatokkal.
  Minden adat egy céghez tartozik; a meglévő adatok az első cégbe kerülnek (neve a számlakibocsátó neve).
  A beállítások cégenként külön vannak. Automata tesztek a cégek elkülönítésére, és ezek minden PR-nál
  lefutnak (GitHub Actions).
- **2026.11.02** — Új dizájn a Yardly mintájára, a logó zöldjével; ingatlan-adatlap (helyben szerkeszthető
  panelek, számlák/rezsi/bérlők fülek), új adatlap-mezők (cím, típus, hrsz, alapterület, mérőórák, kaució…).
  Saját betűkészlet (Google Fonts nélkül). Teszt-környezet: „TESZT” sáv, e-mail csak a felhasználóknak.

### Korábban

- **2026.10.30** — A számla csak munkanapon megy ki (hétvégére/ünnepre eső nap → következő munkanap).
- **2026.10.02** — .NET 10; kötelező e-mailes kétlépcsős belépés, fiókzárolás, visszavonható munkamenetek,
  biztonsági fejlécek; árfolyam devizánként egy, óránként frissülő sor; titkosított szerverlemez.
