# Echo: memoria permanentă a proiectului

> Se citește **primul**, înainte de orice lucru la Echo, de oricine (om sau Claude). Aici stă tot ce am învățat: ce urmărim și ce nu mai facem.
> Copia principală e în repo, `docs/KNOWLEDGE.md`. O copie identică stă în fișierele proiectului: `agentready/fundatie/KNOWLEDGE.md`.
> Versiunea 1, 22.11.2026. Scris din memoria proiectului, din documentele din `fundatie/`, din `CLAUDE.md`, `docs/DESIGN.md` și din toate discuțiile cu ZoZo din 19–22.11.2026.

## Cum se folosește

- **Partea A** spune ce trebuie să facem și ce urmărim mereu. Fiecare punct are motivul și felul în care îl aplicăm.
- **Partea B** spune ce NU mai facem. Fiecare punct e o greșeală reală, cu data, în forma „Nu / În schimb / De ce”.
- **Partea C** e regula de întreținere: cum și când se completează documentul.
- Când o regulă de aici se ciocnește cu altceva, ordinea e: ce spune ZoZo acum → acest document → `CLAUDE.md` → restul documentelor.

---

## Pe scurt, despre proiect

- **Ce e Echo:** o platformă care arată magazinelor online din România și Ungaria dacă le recomandă AI-urile (ChatGPT, Claude, Gemini, Google AI Overviews etc.), de ce nu, și le repară problemele. Are și o parte gratuită pentru cumpărători (căutare prin toate AI-urile, magazine de încredere). Numele „Echo.ai” e provizoriu, ales pe 19.11.2026 („un semn care se întoarce la tine cu feedback”).
- **Cine lucrează:** ZoZo (proprietar, scrie în română) și Claude. Răspunsurile și textele pentru utilizator sunt în română; codul și commiturile în engleză.
- **Unde:** repo `gymzzk-cloud/echo` (privat). Online: https://echo-ai-9fnz.onrender.com (Render, workspace „ZoZo”). Un merge pe `main` publică automat.
- **Magazinele noastre de test:** shopexpert.com/ro (întâi), shopexpert.com/hu (mai târziu), hardlineconstruct.ro.
- **Documente obligatorii:** `CLAUDE.md` (reguli de lucru), `docs/DESIGN.md` + `docs/design/ghid-vizual.html` (design), `PLAN-TEHNIC.md` și `FUNCTII.md` din `fundatie/`.

---

## A. Ce trebuie / ce urmărim

### A0. Doar date reale, verificate (regula de bază)

0. **Echo lucrează doar din realitate: ce e efectiv în feed-urile trimise AI-urilor, ce apare efectiv în răspunsurile AI și ce e pe site-ul live.** *(ZoZo, 23.11.2026: „este important ca echo să cumpere realitatea, ce este în feeduri ai, ce apare din răspunsurile ai, și fără să greșim… doar din date reale putem lucra”; „așa tot ce facem e inutil dacă nu oferim informații corecte”)*
   De ce: o singură afirmație falsă face clientul să nu mai creadă nimic din panou.
   Cum:
   - Nicio afirmație din presupuneri. Fiecare cifră, problemă sau recomandare vine dintr-o sursă reală (feed, răspuns AI salvat, pagina live) și are lângă ea linkul spre dovadă.
   - Când nu am putut verifica (timeout, firewall, pagină pe care nu o recunoaștem), scriem **„nu am putut verifica”**, nu „lipsește”. O verificare nesigură nu intră în scor și nu creează acțiuni (starea `unknown` din audit).
   - Nu inventăm date nici în codul propus („Rezolvă”): siglă, zile de retur, livrare sau plată necitite de pe site rămân „[completează]”.
   - **Nimic nu e raportat „gata” până nu e verificat pe producție pe ShopExpert RO**, magazinul etalon: deschidem paginile panoului pe https://echo-ai-9fnz.onrender.com și comparăm cu shopexpert.com/ro. După fiecare publicare, workerul rulează singur verificarea pe etalon (`src/core/golden.ts`, rezultatul în /admin/magazine); dacă găsește o afirmație falsă, nu raportăm gata.
   - Adevărul despre etalon (verificat de mână, 23.11.2026): JSON-LD Product complet pe produse; sitemap la `/ro/sitemap.xml` (≈9.700 adrese, răspunde în ~11 s); CUI RO16766463 în Termeni; produsele au „Detalii tehnice / Avantaje / Conținut pachet”; fără bloc Organization; fără `lang` pe `<html>`; fără ANPC/SOL; shopexpert.ro și hardlineconstruct.ro sunt ale aceluiași client; shop-expert.ro și shexpert.ro NU sunt (B60).

0b. **Orice listă e ordonată după importanță și spune câte arată din câte sunt.** *(ZoZo, 23.11.2026: „mereu să ții cont de ordinea de importanță, sau să întrebi înainte cum vrei să fie sortarea sau câte produse afișăm”)*
   De ce: dacă lista e tăiată fără să spunem, clientul crede că produsul lipsește (B39: „GSR 18V-65 (SOLO)” nu apărea la căutare).
   Cum:
   - Înainte de orice listă nouă (căutare, tabel, top, propuneri), hotărâm ordinea după ce contează pentru magazin: potrivirea exactă (cod producător, EAN) întâi, apoi ce e mai relevant (vânzări, apariții în AI, gravitatea problemei), apoi restul.
   - Spunem mereu câte arătăm și câte am găsit („Arătăm 50 din 63”), cu paginare sau cu un sfat de restrângere. Nicio listă nu se taie în tăcere.
   - Când nu e clar ce ordine sau câte rânduri vrea ZoZo, **întrebăm înainte** de a construi, cu o propunere recomandată.

0c. **Scorul se arată separat pe „Produse focus” (prioritar) și pe „Tot magazinul”, fiecare cu numărul de produse.** *(ZoZo, 23.11.2026: „Produse focus – analiza 80/100 – x produse, separat analiza întreg magazin 70/100 – y produse … să afișăm focus prioritar”)*
   De ce: într-un catalog mare, produsele mărunte și irelevante (șaibe, benzi) trag scorul în jos, iar un scor dintr-un singur produs ales la întâmplare sărea între 83 și 88.
   Cum:
   - Setul focus, din date reale, pentru orice magazin (`src/core/focus.ts`, calculat în worker): produsele alese de magazin, cele mai vândute (când platforma ne dă topul), cele numite deja de AI-uri și cele din categoriile de focus (propuse automat, alese în Setări, opțional filtrate pe mărci).
   - Orice cifră spune pe ce set e socotită. Verificările pe produse (descrieri) se fac pe tot catalogul în SQL, nu pe o pagină aleasă la întâmplare.
   - Înainte de feed: doar ce vedem pe site (meniu, prima pagină, sitemap), spus exact („~9.700 de pagini în sitemap”, nu „produse”); fără sitemap spunem asta, fără cifre ghicite.

### A1. Mod de lucru și publicare

1. **Nimic nu rămâne nepublicat.** *(ZoZo, 20.11.2026)*
   De ce: ZoZo testează doar pe site-ul live; o modificare uitată pe o ramură nu există pentru el.
   Cum: orice modificare terminată se unește în `main` și se publică (ZoZo a aprobat dinainte). La finalul fiecărei sarcini verificăm că nu a rămas niciun PR deschis sau ramură neunită și că deploy-ul e live.

2. **Nu publicăm cât timp ZoZo testează live.** *(ZoZo, 20.11.2026: „sper să nu întrerupi cu update”)*
   De ce: fiecare deploy repornește serverul și workerul, deci întrerupe analiza și pagina pe care o privește.
   Cum: dacă ZoZo a spus că testează, lucrul terminat stă în PR, neunit, și îl unim când spune că a terminat. Spunem asta în răspuns. Strângem corecturile și publicăm o dată, nu de zece ori.

3. **Fiecare funcție e o funcție reală din panou, pe care magazinul o folosește singur.** *(ZoZo, 20.11.2026: „ar trebui să facă feedul panoul Echo, nu tu”)*
   De ce: vrem să testăm produsul, nu ce face Claude de mână.
   Cum: nu generăm nimic manual pentru ZoZo (feed, raport, link). Construim butonul în panou și îi dăm pașii de test ca unui magazin.

4. **Construim acum, corectăm după test.** *(ZoZo, 19.11.2026: „De ce zici 3 luni? Hai să creăm totul acum”)*
   De ce: ZoZo vrea un produs pe care să-l încerce pe magazinele lui cât mai repede.
   Cum: facem pași mici, dar compleți și publicați; corecturile vin din testele reale pe ShopExpert.

5. **O regulă spusă de ZoZo se scrie imediat în regulile de lucru.** *(ZoZo, 20.11.2026: „am rugat să notăm aceste lucruri în modul de lucru, să nu mai pățim”)*
   Cum: în aceeași tură o trecem în acest document și, dacă e tehnică, și în `CLAUDE.md`.

6. **Linkul live, nu capturi, când ZoZo testează.** *(ZoZo, 20.11.2026: „nu am nevoie de capturi, vreau să văd live”)*
   Cum: îi dăm linkul public și pașii. Capturile rămân obligatorii doar în PR, pentru schimbările de interfață (regula din `CLAUDE.md`).

7. **Răspunsuri scurte și directe, în română simplă.** ZoZo cere des „dă-mi doar URL-ul”, „cum fac”. Întâi răspunsul sau pasul, apoi detaliile.

8. **Înainte de orice cheltuială nouă cu AI, facem o estimare de cost.** *(ZoZo, 20.11.2026: „să faci înainte un calcul aprox. de cost”)*
   Cum: arătăm costul pe analiză și pe lună și cerem acordul pentru orice cheltuială mai mare (mai multe AI-uri sau mai multe întrebări).

### A2. Date reale și cifre corecte

9. **Doar date reale în panou.** *(ZoZo, 20.11.2026: „vad doar rezultate reale acum? nu sunt date inventate?”, „să golim datele ireale”)*
   De ce: cifrele inventate fac produsul inutil.
   Cum: fără produse de test și fără răspunsuri AI simulate (`ALLOW_DEMO_AI=1` doar pentru demo, niciodată pe contul real). Seed-ul de producție e profilul real ShopExpert (`SEED_MODE=real`).

10. **Identitatea magazinului se potrivește strict: piață, domeniu, alias-uri, limbă.** *(ZoZo, 20.11.2026: „mi-a dat rezultat Trustpilot pentru shopexpert.dk… altfel nu e util nimic”)*
    Cum: o mențiune contează pentru magazin doar dacă duce la un domeniu sau alias al lui, pe piața lui. Omonimele (shopexpert.dk) se exclud. Onboarding-ul are un pas „Identitate” confirmat de client.

11. **Când un AI nu a putut fi întrebat, spunem motivul, nu „nu ești prezent”.** *(ZoZo, 20.11.2026)*
    Cum: rulările cu eroare sau peste limită apar ca „nu am putut întreba” cu motivul, nu intră în scor și nu se numără ca absență.

12. **Aceleași cifre se leagă între pagini.** Scorul, „Apari în răspunsuri” și cota față de concurenți vin din aceeași rulare și arată același număr peste tot (corectat pe 20.11.2026). Fiecare cifră spune perioada și sursa.

13. **Produse cu același titlu la prețuri diferite nu sunt o eroare la ShopExpert.** *(ZoZo, 20.11.2026)* Sunt coduri diferite, cu termene de livrare diferite. Nu le raportăm ca problemă.

13b. **Orice cifră despre un produs vine cu identificarea lui și cu dovada.** *(ZoZo, 23.11.2026: „nu apare și cod de produs… după ce criteriu zice că ChatGPT zice 385 lei sau Claude 326… trebuie să îmi arăți ceva să găsesc mai întâi dacă chiar așa apare, apoi să rezolv problemele”)*
    De ce: clientul verifică întâi că problema e reală, abia apoi o repară.
    Cum: pe fiecare produs arătăm codul din catalog, EAN-ul și linkul spre pagina lui. Pentru fiecare apariție în AI păstrăm și arătăm AI-ul, data și ora, întrebarea, rândul exact cu prețul și criteriul după care am recunoscut produsul (cod, link sau numele complet), plus tot răspunsul. Un produs se recunoaște doar după aceste criterii sigure, niciodată după câteva cuvinte comune (PR #43).

13c. **Magazinul alege singur ce produse întrebăm AI-urile.** *(ZoZo, 23.11.2026: „să pot numi eu alte produse dacă vreau, să șterg și să adaug altele din catalog… fiecare magazin știe mai bine ce produse să verifice”)*
    Cum: pagina „Produse urmărite” (`/panou/produse-urmarite`): caută după cod, EAN, cod producător sau nume, sau lipește o listă de coduri; „Scoate” oprește întrebarea și lista automată nu o mai pune la loc; cele propuse automat (cele mai vândute, din fiecare categorie) umplu locurile libere. Aceeași limită pe plan ca întrebările alese de mână, același buget lunar, nicio întrebare plătită de două ori. „Urmărește în AI” din fișa produsului intră în aceeași listă.

### A3. Întrebările urmărite (ce întrebăm AI-urile)

14. **Întrebările vin din catalogul real și seamănă cu ce caută un om.** *(ZoZo, 20.11.2026)*
    Cum: nume de produs (marcă + model), cod de producător, EAN, „model + preț”, „model cel mai ieftin”, tip de produs (opțional + marcă), doar din produse în stoc.

15. **Produsele populare și importante au prioritate, pentru orice client, nu doar ShopExpert.** *(ZoZo, 20.11.2026)*
    Cum: `popularity_rank` din feed (vânzări, bestseller), sortarea de popularitate a platformei; butonul „Urmărește în AI” pe Produse fixează un produs.

16. **Întrebările sunt punctuale, despre produse reale din feed: model, nume, cod. Fără întrebări generale.** *(ZoZo, 24.11.2026, înlocuiește regula din 20.11: „ajung 30 de întrebări, dar trebuie să fie corecte, punctuale, mai ales la prima rulare … să scoatem și întrebările prea generale, șurubelniță cu acumulator preț … când analizăm un feed vorbim de ce este în feed, pe model, pe nume, pe cod”)*
    De ce: o întrebare generală pe tip de produs măsoară piața, nu magazinul, și dă cifre pe care clientul nu le poate lega de produsele lui.
    Cum: 30 de întrebări pe magazin, fiecare despre un produs anume din feed (marcă + model, nume complet, cod producător cu marca, „model + preț”, „de unde cumpăr model”). Nu mai punem întrebări pe tip de produs („șurubelniță cu acumulator preț”, „cele mai bune ferăstraie circulare”). Cele 2 întrebări despre magazin rămân. Prima rulare e deja pe produsele propuse corect, ca să nu fie nevoie de mai multe analize.

17. **Căutările reale din Google (Search Console) sunt următorul pas, încă neimplementat.**

### A4. Concurenți și recomandări

18. **Concurenții care apar mai bine decât magazinul se adaugă automat.** *(ZoZo, 20.11.2026)*
    Cum: din răspunsurile AI deja salvate, fără cost nou; intră cine e recomandat în locul magazinului de cel puțin 2 ori (maximum 8). Marketplace-urile (eMAG, Altex, Flanco) contează, marcate „marketplace”. Clientul poate scrie și el concurenți, iar noi îi spunem că mai adăugăm ce găsim după rulare.

19. **Ne măsurăm cu Peec și cu realitatea.** *(ZoZo, 20.11.2026: „aici imediat a găsit competitori importanți: Dedeman, AtelierulTău”)* Rezultatele trebuie să găsească repede concurenții reali. Magazinele și mărcile producătorilor stau separat.

20. **Recomandările sunt doar lucruri pe care magazinul le poate face.** *(ZoZo, 20.11.2026)* Recenzii, comparatoare, forumuri, presă, propriul site. La site-urile producătorilor, cel mult „intră în lista de distribuitori”.

21. **Fiecare magazin se analizează singur; alte magazine ale aceluiași proprietar sunt magazine distincte.** *(ZoZo, 24.11.2026, înlocuiește regula din 20.11: „să nu fie magazinele mele aici, calculăm ca magazine distincte în analize … e ceva personalizat, să gândim general panoul, să fie folositor pentru orice magazin”)*
    Cum: „tu” înseamnă doar domeniul magazinului analizat (pentru ShopExpert RO: shopexpert.com/ro). shopexpert.ro și hardlineconstruct.ro se socotesc ca orice alt magazin. Nicio regulă făcută pe măsura unui singur client. Excepție (28.11.2026, B65): aceeași marcă pe alt domeniu (shopexpert.ro) nu e niciodată concurent și nu se afișează cu numele magazinului, ci după domeniu. Confirmat de ZoZo pe 28.11.2026: hardlineconstruct.ro rămâne magazin distinct, inclusiv la „În locul tău” („lăsăm, că aia e corect”). **Schimbat pe 28.11.2026, 22:18 (B67):** shopexpert.ro e același magazin cu shopexpert.com (domeniul vechi, în migrare) și contează ca „tu”; fiecare magazin își declară adresele în Setări.

### A5. Viteză (prioritate de top)

22. **Fiecare pagină a panoului răspunde sub 1 secundă în producție.** *(ZoZo, 20.11.2026: „viteza este foarte importantă”)*
    De ce: pe Render gratuit (0,1 procesor) panoul părea înghețat.
    Cum: regulile „Viteză” din `CLAUDE.md`: nimic pe tot catalogul la deschiderea paginii, calcule grele în worker și salvate, paginare, `count`/`group by` în SQL, `Map`/`Set` în loc de bucle în bucle, index pe filtrele noi, partea grea în `<Suspense>`, `prefetch={false}` în panou. Înainte de merge: `PERF_SEED=15000 pnpm perf`; după publicare verificăm `responseTimeMS` în logurile Render.

23. **Clicul din meniu arată imediat că se încarcă** (spinner, schelet `loading.tsx`).

### A6. Lucrări în fundal

24. **Butonul care pornește o lucrare dispare cât timp lucrarea e la coadă sau în lucru.** *(ZoZo, 20.11.2026: „să nu mă lase să apăs butonul pornește analiza acum… în așteptare la fel ar trebui să dispară”)*
    Cum: `busyKinds()` / `syncingConnections()`; serverul refuză oricum dublurile în `enqueue()`. Joburile mai vechi de 30 de minute sunt considerate blocate.

25. **Starea se actualizează singură, fără refresh.** *(ZoZo, 20.11.2026: „așa nu știi când se termină și tot dai refresh”)*
    Cum: `JobWatcher` în layout-ul panoului arată „În lucru: …”, apoi „gata la HH:MM” sau eroarea, și reîncarcă datele paginii. Orice lucrare nouă primește un nume în `JOB_LABELS`.

### A7. Preluarea datelor de la magazine

26. **Preluarea e ușoară pentru magazine.** *(ZoZo, 20.11.2026: „să ții cont cum iei datele, să nu fie greoi pentru magazine… să luăm balansat când e nevoie”)*
    Cum: totul trece prin `politeFetch` (o cerere pe host, pauze, `Retry-After`), cereri condiționate (ETag/Last-Modified), sincronizare la 12 h + decalaj per magazin, cel mult 5 sincronizări pornite odată, scriem în bază doar ce s-a schimbat, refolosim cache-ul (audit 24 h, date firmă 90 de zile, politici 30 de zile). Detalii: `docs/adr/0002-preluare-usoara.md`.

27. **Nu citim produsele pagină cu pagină de pe site.** Produsele vin dintr-o singură sursă de date (feed, API, catalogul public al platformei); din site citim cel mult 15–20 de pagini.

28. **Condițiile magazinului se citesc automat, fără câmpuri manuale.** *(ZoZo, 20.11.2026: „nu are rost, scoate”)*
    Cum: livrarea și stocul vin pe fiecare produs din catalog; returul, plata și întrebările frecvente se citesc de pe site de jobul `policies`. Nu readucem câmpuri de completat; îmbunătățim extractorul.

29. **Un singur feed de intrare pe magazin; Echo face din el toate ieșirile** (ChatGPT, Google Merchant etc.). Acceptăm XML, CSV, YAML/OpenAPI și API-uri cu cheie *(ZoZo, 19.11.2026: „să accepte și YAML”)*.

30. **Un audit gratuit salvează magazinul în registrul nostru**, chiar nerevendicat, ca să nu refacem verificările *(ZoZo, 20.11.2026)*. Consimțământul de marketing e separat.

### A8. Costuri AI

31. **Cât mai puțini tokeni, cost cât mai mic.** *(ZoZo, 20.11.2026: „optimizat rentabil, să nu forțăm unde nu trebuie”)*
    Cum: modele ieftine implicit (gpt-5-mini low, claude-haiku-5-5, Gemini Flash, Perplexity sonar), răspuns plafonat, întrebarea pleacă exact cum e scrisă, aceeași întrebare pe același AI o singură dată pe zi, rulare automată o dată la 7 zile, buget lunar per magazin (5 $ implicit), AI-urile fără cheie nu sunt întrebate. Detalii: secțiunea „Costuri AI” din `CLAUDE.md`.

32. **Testul gratuit folosește doar AI-urile ieftine, dar le numește pe toate.** *(ZoZo, 20.11.2026)* Gratuit: ChatGPT și Gemini. După alegerea unui plan pornește singură analiza completă, cu Claude, Perplexity, Google și ce mai adăugăm.

### A9. Design și interfață

33. **Un singur fișier de design, respectat strict peste tot.** *(ZoZo, 20.11.2026, după modelul proiectului „chonsilio”)*
    Cum: `docs/DESIGN.md`: același buton pentru aceeași funcție (un singur verde pe card, ștergerea roșie), carduri, chenare și spații din scară, formulare aliniate sus, insigne pe un rând, fără scroll orizontal la 360/768/1366 px, luminos și întunecat. Verificăm cu `pnpm test` (`tests/design-rules.test.ts`) și `pnpm ui:check`.

34. **Fișierul de design are un exemplu desenat pentru fiecare regulă, Corect lângă Greșit.** *(ZoZo, 20.11.2026: „perfect așa”)* E `docs/design/ghid-vizual.html`. Orice regulă nouă primește și ilustrația ei.

35. **Culorile rămân cum sunt** (luminos și întunecat, verde-teal ca principală). *(ZoZo, 20.11.2026: „retrag ce am zis de culori… doar să lucrăm la detalii”)* Nu schimbăm paleta fără să întrebăm. Tema implicită în onboarding e cea luminoasă.

36. **Meniul are grupuri clare** (Vizibilitate, Vânzări, Reparații, Cont…), ca antete de secțiune, nu ca butoane la fel cu paginile. *(ZoZo, 20.11.2026; făcut în PR #23)*

37. **Titlurile cardurilor spun problema și nu contrazic conținutul.** („Pagina principală se încarcă greu”, nu „Pagina principală răspunde rapid”.)

38. **Textele din câmpuri sunt generale și clare pentru orice magazin**, de exemplu „Scrie numele concurentului sau adresa site-ului lui”. *(ZoZo, 20.11.2026)*

38b. **Fiecare card din panou are sub titlu o explicație pentru începători: ce face și la ce te ajută.** *(ZoZo, 23.11.2026, despre cardul „Reguli” din Feed: „la ce ajută? … ar trebui să aibă sub titlu o descriere pentru a înțelege la ce se folosește… că așa nimeni n-o să știe”)*
    De ce: clientul e proprietar de magazin, nu specialist în feed-uri sau AI; un card pe care nu-l înțelege nu e folosit.
    Cum: `description={<CardHelp id="…" />}` pe orice `<Card title>`, cu textul în `src/lib/card-help.ts` (RO + HU). Testul din `tests/design-rules.test.ts` pică dacă lipsește. Regula e și în `docs/DESIGN.md` §6.3.

38c. **O unealtă arată întâi datele reale și spune singură dacă ai nevoie de ea.** *(ZoZo, 23.11.2026: „de ce nu arătăm acum cum arată feed-ul, clientul să vadă produsele cum apar, să știe dacă trebuie introdusă regula sau nu”)*
    Cum: pe pagina Feed, „Cum arată feed-ul acum” arată produsele exact cum pleacă spre fiecare canal (ChatGPT, Google, Meta…) și câte n-au stoc, descriere, marcă sau EAN; „Reguli” propune doar regulile care ar schimba ceva pe produsele lui, cu exemple „înainte → după” și buton „Adaugă regula”, iar când nu e nevoie spune „Nu trebuie să adaugi nicio regulă”. Exemplele gata făcute completează formularul.

### A10. Onboarding și planuri

39. **Onboarding-ul e un test gratuit în stilul Peec, interactiv și „catchy”.** *(ZoZo, 20.11.2026)* Clientul dă site-ul, vede o scanare animată (cu sigla magazinului, cerută și apreciată de ZoZo), completează categorii, mărci, produse, piețe și concurenți (precompletate din site), apoi vede o primă rulare live. Fără feed, API sau catalog în această fază.

40. **Prima rulare dă doar o „gustare”.** *(ZoZo, 20.11.2026)* Vizibilitate %, locul, top 5 magazine. Analiza detaliată rămâne blocată până la alegerea unui plan, iar datele blocate nu se trimit în browser înainte de plată.

### A11. Feed, MCP și AI-uri

41. **Feed-ul ChatGPT se pornește din panou** (Reparații → Feed și canale), cu adresă `/feed/<token>.csv` pusă în ChatGPT ca „hosted URL”. OpenAI a acceptat 27.818 din 27.828 de produse ShopExpert (20.11.2026).
41b. **ChatGPT Ads Manager folosește același feed** (ads.openai.com → Tools → Feeds, adresă găzduită): aceeași schemă de produse OpenAI ca ChatGPT Merchants, deci nu facem un al doilea canal. Pașii apar pe cardul ChatGPT (PR #85, 23.11.2026). ZoZo l-a importat pe 23.11.2026; previzualizarea reclamei nu a putut deschide shopexpert.com (Cloudflare).
42. **MCP-ul nu e un feed.** E conectorul prin care un AI întreabă magazinul live. Ajunge la public doar după listarea în directoarele Claude și ChatGPT; un conector adăugat în contul tău îl vede doar contul tău.
43. **Pentru listarea MCP mai trebuie:** domeniu propriu, Render plătit, datele firmei, logo pătrat; Cloudflare de pe shopexpert.com trebuie să lase roboții AI verificați. Recomandat: un singur conector Echo pentru toate magazinele.
44. **Cheile AI sunt puse** (OpenAI, Anthropic, Gemini cu facturare). Nu le mai cerem. Google AI Overviews merge prin SerpApi (`SERPAPI_API_KEY`, 100 de căutări gratuite pe lună). Din 22.11.2026: Google AI Mode și Copilot tot prin SerpApi (aceleași credite, pornite implicit), Grok prin `XAI_API_KEY` (console.x.ai), Meta AI prin `META_API_KEY` (Meta Model API, doar din SUA în 2026, fără căutare web). Un AI fără cheie apare „Fără cheie” în Setări și nu e întrebat.

### A12. Securitate și infrastructură

45. **Regulile „Securitate: niciodată” din `CLAUDE.md` sunt absolute:** fără secrete în cod, mesaje sau loguri (cheia ShopExpert stă doar în variabila de mediu), fără date personale în prompturi, fiecare interogare filtrează după `org_id`.
46. **Nu atingem serviciile Render `ai-widget-*`** (alt proiect al lui ZoZo). Baza de date gratuită expiră pe 20.12.2026; trebuie trecută pe plan plătit (~6 $/lună) înainte.
47. **Pe Render, planul „Pro” e al workspace-ului; serverul echo-ai are tipul lui, „Free”.** Free adoarme după 15 minute și are 0,1 procesor. Starter (7 $/lună) nu adoarme.
48. **Nu modificăm migrările deja aplicate.** Migrările noi sunt aditive.

### A13. Direcție și ce urmează

49. **Valoarea plătită a Echo e monitorizarea vizibilității în AI față de concurenți + diagnostic și reparații**, vândută mult prin agenții. Conectarea (feed, MCP) o dau platformele și gratuit. *(analiză 19.11.2026, după întrebarea lui ZoZo despre riscuri)*
50. **În lucru din 22.11.2026 (toate cerute de ZoZo, de testat pe ShopExpert săptămâna următoare):** reparații de produs cu aprobare, vizibilitatea AI pe fiecare produs, sentimentul AI față de magazin, Grok/Copilot/AI Mode/Meta, pagina de prezentare refăcută. Sursa: `fundatie/gap-ranketta.md`.
51. **Pe listă, neînceput:** Google Merchant Center / Google Ads în Echo, cu etichete personalizate (hero, „bad business” etc.) după reguli alese de fiecare magazin: comenzi, ROAS, valoare. *(ZoZo, 20.11.2026)*

52. **Panoul are 4 secțiuni, în ordinea în care lucrezi: Acasă (ce faci săptămâna asta) → Cum te recomandă AI-urile → Repară → Rezultate, plus Setări.** *(ZoZo, 24.11.2026: „aprob cele 4 secțiuni”)* Propunerea: https://claude.ai/artifact/9XzD8ziKUtvTZEKmj46CiT
    Cum: Acasă e o listă de 3–5 lucruri de făcut, ordonate după câte răspunsuri AI schimbă fiecare, cu dovada. O singură cifră principală, aceeași pe toate paginile. Paginile goale sau fără rost în RO se ascund.

53. **Panoul e util fără factori externi: doar feed-ul și răspunsurile AI.** *(ZoZo, 24.11.2026: „nici magazinele nu o să ofere din prima SerpApi sau măsurare, trebuie să ajungem întâi cu cât mai puțini factori influențatori la un panou util”)*
    Cum: nicio funcție de bază nu cere cheie SerpApi, cod de măsurare pe site sau Cloudflare. Acestea rămân opționale, mai târziu.

54. **Echo verifică feed-urile trimise către AI-uri și dă un scor, cu fiecare problemă vizibilă și pe categorii.** *(ZoZo, 24.11.2026: „feed-ul cu 28.000 de produse este prelucrat și 100% corect, sau dacă sunt probleme să apară care sunt pentru fiecare în parte, vizibil, ușor de înțeles, categorisit”)*
    Cum: scor pe feed, problemele grupate pe tip (preț, stoc, marcă, EAN, imagine, descriere, link), numărul de produse la fiecare, lista produselor afectate cu paginare, și „100% corect” doar când chiar nu e nicio problemă.

55. **Produsele urmărite schimbă imediat analiza.** *(ZoZo, 24.11.2026: „când se adaugă în listă 20 de produse, să se reanalizeze conform produselor noi și peste tot datele să fie corecte referitoare la acestea, nu altele vechi”)*
    Cum: la schimbarea listei pornește o analiză doar pentru produsele noi; toate paginile arată cifrele listei curente, nu răspunsuri vechi despre produse scoase. La prima logare, Echo propune singur produsele din feed, ca prima analiză să fie deja cea bună.

56. **Agent Gate e ascuns pentru magazine, dar rămâne pe contul demo**, ca să nu-l uităm. *(ZoZo, 24.11.2026)*
57. **Gemini fără căutare se socotește, cu etichetă.** *(28.11.2026, 21:50)* Când cheia Gemini nu are cotă de căutare, Echo întreabă un model fără căutare. ZoZo a ales: răspunsurile intră în procente, dar cardul Gemini spune clar câte sunt „fără căutare pe Google, din memoria modelului”. Folosim: `NO_SEARCH_SUFFIX` / `answeredWithoutSearch` (`src/core/ai/types.ts`), `noSearch` pe cardul AI.
58. **Pagina Feed arată sus starea feed-ului la fiecare AI care ia produse dintr-un feed (ChatGPT; Gemini și Google prin Merchant Center).** *(ZoZo, 13.12.2026: „feedurile să apară în panou de la AI-uri, dacă se updatează sau nu, dacă sunt probleme cu ele sau ce se poate îmbunătăți, să se poată face îmbunătățirile rapid și corect”)*
    Cum: din jurnalul descărcărilor (`feed_fetches`): ultima descărcare completă, bandă pe 14 zile, „nu se mai actualizează” după 48 de ore fără descărcare, dacă AI-ul are ultima versiune; scorul de calitate și cel mult 3 lucruri de făcut acum (produse respinse, reguli gata făcute, reparații de aprobat), fiecare cu butonul spre locul unde se rezolvă. Ce face platforma cu produsele după descărcare nu vedem și spunem asta. Cod: `src/core/ai-feed-status.ts`.

---

## B. Greșeli din care învățăm / ce NU facem

Fiecare punct e o corectură reală de la ZoZo (sau prinsă de noi și confirmată), cu data.

**B1. Design scris doar în text** *(19.11.2026 și 20.11.2026)*
- Nu: un fișier de design doar cu reguli scrise și coduri de culoare.
- În schimb: fiecare regulă cu exemplu desenat, Corect lângă Greșit (ghidul vizual).
- De ce: ZoZo nu „vede” regulile din text („nu îmi spune nimic așa fișierul”).

**B2. Interfață care nu respectă fișa de design** *(20.11.2026, 09:00 și 12:46)*
- Nu: decalaje, butoane diferite pentru aceeași funcție, insigne rupte („acele 3 avertizări nu sunt deloc aranjate bine”).
- În schimb: înainte de a livra orice ecran rulăm `tests/design-rules.test.ts` și `pnpm ui:check` și ne uităm la capturi pe telefon, luminos și întunecat.
- De ce: ZoZo vede imediat lipsa de aliniere și pierde încrederea în produs.

**B3. Previzualizare cu elemente care se ating sau se suprapun** *(20.11.2026, 13:56)*
- Nu: căsuțe nealiniate, fundal suprapus peste text, elemente lipite unele de altele.
- În schimb: verificăm spațiile și alinierea în previzualizare la fel de strict ca în aplicație.
- De ce: „nu arată profesional”.

**B4. Onboarding banal** *(20.11.2026, 13:32)*
- Nu: un flux static, cu o hartă desenată simplist.
- În schimb: dinamic și atrăgător: răspunsuri AI care se scriu live, scanare animată, hartă reală, cifre animate. ZoZo a confirmat versiunea refăcută („arată mult mai bine”).
- De ce: primul contact decide dacă un client își face cont.

**B5. Onboarding care cere prea mult** *(20.11.2026, 13:28)*
- Nu: feed, API sau catalog în testul gratuit.
- În schimb: doar site-ul și ce completează clientul, ca la Peec.
- De ce: vizitatorul vrea doar să vadă ce știe Echo; restul vine după plan.

**B6. Exemple legate de alt magazin** *(20.11.2026, 14:31 și 14:34)*
- Nu: exemple ca „shopexpert.dk” sau „atelierultau” în câmpurile pe care le vede orice client.
- În schimb: texte generale („Scrie numele concurentului sau adresa site-ului lui”) sau exemple construite din domeniul clientului însuși.
- De ce: pentru alt magazin exemplul nu spune nimic și textul devine neclar.

**B7. Scanare care ia date greșite de pe site** *(20.11.2026, 14:30)*
- Nu: numele magazinului luat din titlul unei categorii („Scule electrice DEWALT”), mărci negăsite pe prima pagină.
- În schimb: numele din site (og:site_name, siglă, domeniu), mărcile căutate și în titlu, meniu și sigle; testăm scanarea pe toate magazinele noastre, nu doar pe unul.
- De ce: profilul greșit strică tot ce urmează.

**B8. Întrebări urmărite generice** *(20.11.2026, 09:09; 13:01; 13:57)*
- Nu: „merită brandul Y”, „recomandă-mi”, „care e cel mai bun X” fără legătură cu catalogul, sau produse inventate.
- În schimb: căutări ca ale unui om, din catalogul real, pe produse populare (punctele 14–16 din partea A).
- De ce: rostul Echo e să arate situații reale: când clientul caută X, apare magazinul sau nu?

**B9. Date inventate sau „mod demo” pe contul real** *(20.11.2026, 08:56; 09:12; 10:07)*
- Nu: produse de test, răspunsuri AI simulate, „30 din 30” care par reale.
- În schimb: doar date reale; dacă un AI nu are cheie, nu e întrebat.
- De ce: o cifră falsă distruge încrederea în toate celelalte.

**B10. Butoane care se pot apăsa de mai multe ori** *(20.11.2026, 09:05 și 10:06)*
- Nu: „Sincronizează” sau „Pornește analiza acum” vizibile cât lucrarea e la coadă sau în lucru.
- În schimb: butonul dispare sau devine „… e în lucru”, iar serverul refuză dublurile.
- De ce: se umple coada cu lucrări inutile și costuri duble.

**B11. Să-i spui lui ZoZo „reîncarcă pagina”** *(20.11.2026, 12:52; prins din nou de noi la 14:11)*
- Nu: stări care se schimbă doar după refresh, sau instrucțiuni „reîncarcă pagina”.
- În schimb: `JobWatcher` actualizează singur starea; în pașii de test scriem că se actualizează singur.
- De ce: altfel nu știi când s-a terminat.

**B12. Viteza nescrisă în reguli și „instant” spus prea devreme** *(20.11.2026, 11:51 și 12:11)*
- Nu: să tratăm viteza abia când ZoZo se plânge; să spunem „se deschide instant” pe baza măsurătorii locale.
- În schimb: regula „Viteză” din prima zi; după publicare verificăm timpii reali în logurile Render (0,1 procesor poate fi de zeci de ori mai lent decât local).
- De ce: „merge extrem de încet, dau clic pe meniu și nu face nimic”.

**B13. Funcții făcute de mână de Claude** *(20.11.2026, 12:17)*
- Nu: să generăm noi feed-ul sau linkul și să i-l dăm lui ZoZo.
- În schimb: construim funcția în panou și o testează ca un magazin.
- De ce: „ar trebui să facă feedul panoul Echo, nu tu”.

**B14. Câmpuri manuale pentru date care se pot citi automat** *(20.11.2026, 12:21)*
- Nu: câmpuri de completat pentru livrare, retur, plată, FAQ.
- În schimb: livrarea din catalog pe fiecare produs, restul citit de pe site.
- De ce: un text general e mai prost decât datele reale pe produs, iar magazinul nu trebuie să facă nimic.

**B15. Lucru rămas nepublicat** *(20.11.2026, 12:18)*
- Nu: să încheiem o sarcină cu PR-uri deschise sau ramuri neunite.
- În schimb: la final verificăm explicit că totul e unit și live.
- De ce: „să verificăm asta mereu, să nu uităm să publicăm ceva”.

**B16. AI cu eroare prezentat ca „nu ești recomandat”** *(20.11.2026, 12:53)*
- Nu: scor 0 sau „lipsești” când de fapt AI-ul a dat eroare (Claude refuza căutarea pentru țara RO; cheile aveau spații).
- În schimb: arătăm motivul („nu am putut întreba”), excludem din scor și reparăm cauza.
- De ce: „este total altceva”.

**B17. Mențiuni ale altui magazin cu același nume** *(20.11.2026, 13:14)*
- Nu: Trustpilot pentru shopexpert.dk socotit ca ShopExpert RO; shopexpert.ro nerecunoscut ca magazinul propriu.
- În schimb: potrivire strictă pe piață, domeniu și alias-uri (punctul 10).
- De ce: statisticile devin false.

**B18. Recomandări imposibile** *(20.11.2026, 14:56)*
- Nu: „apari pe Bosch Professional / makitatools.com”.
- În schimb: doar acțiuni la îndemâna magazinului (punctul 20).
- De ce: „nu sunt recomandări utile, logice”.

**B19. Magazinele proprii ca rivali sau surse** *(20.11.2026, 14:57)*
- Nu: hardlineconstruct.ro propus ca loc unde ShopExpert „să se facă prezent”.
- În schimb: toate magazinele aceluiași client sunt excluse din concurenți și surse.
- De ce: „e foarte aiurea partea asta”.

**B20. Tonul greșit al afirmațiilor** *(20.11.2026, 14:58)*
- Nu: afirmații pozitive („livrările au venit fără probleme”) etichetate „Negativ”.
- În schimb: clasificare care ține cont de negație, cu sursa lângă fiecare afirmație.
- De ce: tonul AI-ului față de magazin iese mai rău decât e.

**B21. Deploy în timpul testului** *(20.11.2026, 14:40)*
- Nu: să publicăm cât ZoZo analizează în panou.
- În schimb: ținem PR-ul gata și publicăm când spune că a terminat (punctul 2).
- De ce: deploy-ul repornește analiza și pagina.

**B22. Instrucțiuni bazate pe informații vechi** *(20.11.2026, 12:56)*
- Nu: să-i cerem lui ZoZo să schimbe din nou cheile, deși le schimbase deja.
- În schimb: verificăm starea actuală (loguri, memorie) înainte să cerem ceva; nu mai cerem chei.
- De ce: îl punem să muncească degeaba și pare că nu ascultăm.

**B23. Linkuri care nu merg la ZoZo** *(19.11.2026, 21:29; 20.11.2026, 08:13)*
- Nu: adrese locale (localhost) sau din containerul nostru („this site can't be reached”).
- În schimb: doar linkul public de pe Render.
- De ce: ZoZo testează din browserul lui.

**B24. Plan fără analiza riscurilor** *(19.11.2026, 18:37–18:39)*
- Nu: să propunem un produs fără să întrebăm dacă îl dau gratuit platformele (Shopify, GoMag, WooCommerce).
- În schimb: analizăm riscurile pentru toate platformele și mutăm valoarea unde nu e comoditizată (punctul 49).
- De ce: „de ce nu analizezi toate riscurile?”.

**B25. Prea multe propuneri noi în timpul testului** *(20.11.2026, 14:21)*
- Nu: o listă lungă de lucruri noi de încercat când ZoZo vrea să verifice ce avem.
- În schimb: corectăm și legăm ce există, apoi testăm rezultatele în panou.
- De ce: „sunt prea multe de fapt… să corectăm, corelăm ce avem și să testăm”.

**B26. Produs recunoscut după câteva cuvinte comune, fără dovadă** *(23.11.2026, 11:41)*
- Nu: să legăm „BOSCH Kit de accesorii” de orice rând cu „Bosch” și „accesorii”, apoi să arătăm „Claude: 326,39 lei” fără să spunem de unde.
- În schimb: recunoaștere doar după cod, link sau numele complet, iar lângă fiecare preț spus de AI, dovada (AI, dată și oră, întrebare, rândul exact, criteriul).
- De ce: ZoZo nu putea verifica dacă prețul chiar apare așa.

**B27. Pagina de vizibilitate ca o listă lungă de tabele, fără răspuns pe fiecare AI** *(23.11.2026, 11:57)*
- Nu: o singură pagină cu concurenți, ton, mărci, grafic și toate întrebările una după alta, din care nu reiese cum te prezintă ChatGPT, Claude sau Google și cum te ajută Echo.
- În schimb: „Cum te văd AI-urile” începe cu câte un card pe fiecare AI, unul lângă altul (apari în X din Y răspunsuri, locul mediu, cine apare în locul tău, produse numite, prețuri greșite, ton), fiecare cifră cu link spre răspunsurile exacte; apoi „Ce s-a schimbat de când folosești Echo” și „Ce repari acum”. Concurenții, tonul și răspunsurile întregi stau în file separate.
- De ce: „e puțin haotic pentru mine… cum ar trebui să verific cum mă ajută”.

**B28. Laude și critici fără sursă, puse uneori pe seama magazinului greșit** *(23.11.2026, 11:59)*
- Nu: să arătăm „Ce laudă / Ce critică AI-urile la tine” doar cu fraza și AI-ul, și să lipim de magazin o frază despre alt vânzător („chei fixe indisponibile la CROMWELL Romania”).
- În schimb: lângă fiecare laudă și critică, sursa (întrebarea, AI-ul, ziua, linkurile citate, răspunsul întreg cu fraza evidențiată); o frază care numește alt vânzător nu e a magazinului de deasupra.
- De ce: ZoZo: „aici ar trebui să afișezi și sursele… să ne putem asigura că sunt corecte și despre noi este”.

**B29. „Adaugă schema.org” și „nu ai sitemap” la un magazin care le are de ani de zile** *(23.11.2026, 12:05)*
- Nu: să citim doar JSON-LD, doar `/sitemap.xml` din rădăcină și doar paginile de produs cu „/produs/” în adresă, apoi să spunem „lipsesc datele structurate” sau „nu am găsit un sitemap” când de fapt nu am găsit noi locul. La ShopExpert RO produsele au JSON-LD Product complet (preț, monedă, stoc, brand, GTIN, MPN), iar sitemap-ul e la `/ro/sitemap.xml` (9.711 adrese); `/sitemap.xml` răspunde cu o pagină HTML și robots.txt nu are linia „Sitemap:”.
- În schimb: citim JSON-LD, Microdata și RDFa; luăm pagina de produs din catalog, din pagina principală sau din sitemap; căutăm sitemap-ul în robots.txt, sub prefixul de limbă (`/ro/sitemap.xml`), în rădăcină și în variantele index/.gz; dacă firewall-ul ne refuză, încercăm o dată ca browser. Recomandăm doar ce lipsește cu adevărat, numind câmpurile (ex. „lipsește doar blocul Organization”, „Sitemap-ul nu e declarat în robots.txt”, „lipsesc brand, GTIN”), iar sub fiecare verificare arătăm „Ce am găsit și unde” (adresele verificate și ce era acolo). Recomandările vechi a căror verificare trece acum se închid singure. Sitemap-urile generate la cerere pot răspunde greu (ShopExpert: ~11 s, 1,5 MB), deci le așteptăm până la 45 s și verificăm pe producție, nu doar în teste (PR #48).
- De ce: ZoZo: „de ce zice să corectez să am schema.org, că avem făcut de 12 ani… la fel și sitemap scrie că nu avem deși este”. O recomandare greșită face clientul să nu mai creadă restul auditului.

**B30. Unealtă fără explicație și fără datele pe care lucrează** *(23.11.2026, 12:21–12:22)*
- Nu: un card intitulat doar „Reguli”, cu un formular „Dacă / Condiție / Atunci” și exemplul „Marcă este bosch”, fără să spunem la ce folosește și fără să arătăm feed-ul pe care îl schimbă.
- În schimb: sub titlu, ce face și la ce te ajută; lângă el, feed-ul așa cum îl primește fiecare canal; regulile propuse doar când ajută, cu „înainte → după” pe produse reale.
- De ce: ZoZo: „la ce ajută? optimizare sau ce? nu înțeleg… așa nimeni n-o să știe” și „clientul să vadă produsele cum apar, să știe dacă trebuie introdusă regula sau nu”.

**B31. „Claude: 3.700 lei” luat de la alt magazin din aceeași listă** *(23.11.2026, 12:29)*
- Nu: să socotim drept „preț spus de AI” orice preț de lângă produs (alt magazin, un comparator) sau dintr-un răspuns mai vechi, în timp ce dovada arată „Nu spune prețul”, iar „Vezi unde a spus-o” duce la alt răspuns.
- În schimb: prețul spus de AI e doar cel de pe rândul care numește magazinul (sau are linkul lui), în partea de răspuns despre acel produs; se salvează rularea care l-a spus, iar linkul duce exact la dovada ei, cu rândul evidențiat. Lista și dovezile arată același preț.
- De ce: ZoZo: „aici spune că Claude a zis greșit prețul, deși dacă dau pe vezi unde, apare corect” (BOSCH GBH 4-32 DFR, ShopExpert 2.635 lei în răspuns).

**B32. Panou cu afirmații false la ShopExpert RO, prinse abia de client** *(23.11.2026, 12:31)*
- Nu: să arătăm ca fapte lucruri neverificate: „nu ai sitemap” când sitemap-ul doar a răspuns greu; „nicio descriere de produs” când descrierea stă în tab-uri; „CUI 0/15” când CUI-ul e în Termeni; „Niciun produs nu e recomandat pe nume” lângă „38 produse numite”; „Fă-te prezent pe makitatools.com / bosch-professional.com / hardlineconstruct.ro” (producători și propriul magazin); „contactează evostore.ro pentru o recenzie” (alt magazin); orice site necunoscut etichetat „editorial / blog”; Bosch Professional și platform.openai.com drept concurenți; alerte de preț din potrivirea veche după titlu; „clienții apreciază…” etichetat Negativ și „să se evite magazinul” Pozitiv; „Livrare în toată țara, plată cu cardul sau ramburs” și `logo.png` inventate în codul propus; „47 / 20000 produse” când catalogul are 28.192.
- În schimb: regula A0: doar date reale, „nu am putut verifica” când nu știm sigur, dovada lângă fiecare afirmație, aceleași cifre din aceeași sursă pe toate paginile, verificare automată pe magazinul etalon după fiecare publicare și verificare manuală pe producție înainte de „gata”.
- De ce: ZoZo: „dar așa tot ce facem e inutil dacă nu oferim informații corecte”.

**B33. „57 / 28192” la Produse în AI, citit ca „doar 57 apar în AI” sau „analizăm 28.000 de produse”** *(23.11.2026, 12:40–12:42)*
- Nu: să punem numărul de produse numite peste tot catalogul, ca o fracție, când am citit doar răspunsurile la câteva zeci de întrebări urmărite.
- În schimb: arătăm doar câte produse sunt numite și din câte răspunsuri; o notă spune că restul catalogului nu a fost verificat („nu știm încă, nu înseamnă că lipsesc”) și duce la „Produse urmărite”, unde magazinul alege ce produse întrebăm.
- De ce: ZoZo: „acum începe analiza la 28000 produse?”, „e derutant, așa cred că doar 57 de produse apar în AI din 28000”.

**B34. „Reparații” de titlu pentru produse care au deja titlul bun pe site și în feed** *(23.11.2026, 12:45)*
- Nu: să comparăm cu o bucată din date. API-ul ShopExpert dă numele în două câmpuri (`title` = „BOSCH GCM 305-216 S”, `short_description` = „Ferăstrău circular staționar cu sanie de glisare 1300 W, Ø216”), iar site-ul (H1) și feed-ul magazinului le arată împreună. Echo păstra doar `title` (și folosea subtitlul drept descriere, deși 15.856 produse au descriere lungă), apoi propunea 3.261 de titluri care „adăugau” un tip pe care produsul îl avea deja (ex. „…, acumulator”, „Ferăstrău circular…”), plus categoria la plural lipită în titlu („Bosch GTA 50 W, ferăstraie staționare”).
- În schimb: la preluare, numele produsului e cel de pe site (titlu + subtitlu când sursa le dă separat; descrierea lungă rămâne descriere); propunerile se fac doar față de ce trimite Echo efectiv în feed, iar la fiecare propunere arătăm sursa valorii „Acum” (câmpul, sursa sincronizată, „Vezi produsul în feed”, „pe site”). Reguli fără AI nu mai lipesc categoria în titlu. Înainte să spunem „lipsește X” verificăm o pagină reală de produs. La GTIN: în API, câmpul `ean` are la 1.004 produse un cod de producător (ex. „197280-8”, „0601372201 + 1600A002U5”), la 58 o cifră de control greșită, iar 4.516 produse nu au EAN. Feed-ul Echo lasă deja gol un cod care nu e GTIN, deci propunem doar un EAN real găsit în datele magazinului sau scoaterea unui cod pe care feed-ul chiar l-ar trimite; titlurile scrise numai cu majuscule devin „ca în propoziție”, fără propuneri doar pentru majusculele mărcii. Descrierea: la ShopExpert, multe produse (ex. CROMWELL 17mm IMPACT SOCKET, MAKITA BL4080F) nu au descriere nici în API, nici pe site; „Detalii tehnice” are doar atribute, unele de ambalaj („Lungime ambalaj (mm): 2.60”). Dimensiunile ambalajului și valorile zero nu intră în descriere, iar o descriere AI care le pomenește nu se propune (ZoZo, 23.11, 17:49: „de ce îmi apare la Cromwell lungime și dimensiuni în feed”).
- De ce: ZoZo: „în feed shopexpert ro apare acumulator… din start ar fi trebuit să intre corect fără reparație, cum verificăm”. O reparație inutilă îl face pe client să nu mai creadă și reparațiile bune.

**B35. Preț „greșit” comparat cu un catalog care nu are prețul de pe site** *(23.11.2026, 12:56)*
- Nu: să marcăm prețul spus de AI ca greșit doar față de prețul din API-ul de catalog, care la ShopExpert poate fi mai mare decât cel de pe site (2.848 în catalog, 2.635 pe site).
- În schimb: pentru produsele cu preț spus de AI citim pagina produsului (schema.org, o cerere pe produs, cel mult o dată pe zi, maxim 40 după fiecare calcul) și comparăm cu prețul de pe site; afișăm „pe site X, în catalog Y, citit la HH:MM”. Până o citim, comparăm cu catalogul (actualizat la fiecare preluare, apoi recalculăm) și spunem asta.
- De ce: ZoZo: „în catalog apare mai scump, în catalog nu actualizăm prețurile”, „altfel oricând pot fi diferențe de preț”.

**B36. Codul intern al magazinului ca prim cod al produsului în panou** *(23.11.2026, 17:54)*
- Nu: „Cod 1221852” (id-ul intern din catalog) în fața fiecărui produs, ca și cum ar fi codul după care îl caută cineva.
- În schimb: codul producătorului și EAN-ul (`productCodes()` din `src/lib/product-codes.ts`); codul intern apare doar când produsul nu are niciunul, marcat „Cod intern”. Căutarea după codul intern merge în continuare.
- De ce: ZoZo: „codurile interne de unde sunt? nu ne ajută, cod producător și EAN să apară în panou”.

**B37. Un scor de calitate care pare un scor de apariție** *(23.11.2026, 18:00)*
- Nu: în fișa produsului „ChatGPT (feed) 95”, iar în listă coloana „AI-uri: Claude 1”, fără să spunem că primul e calitatea datelor, iar al doilea cine a numit produsul.
- În schimb: fiecare cifră spune ce măsoară („Date trimise la ChatGPT: calitatea feed-ului, din 100, nu de câte ori apari”, „Numit de”).
- De ce: ZoZo: „afară apare doar că are Claude, deși dacă intru pe el apar toate scorurile, ChatGPT și Gemini la fel scor 95”.

**B38. Feed-ul cu subtitlul în loc de descriere, deși magazinul are descriere** *(23.11.2026, 17:54)*
- Nu: să ne bazăm doar pe lista de produse a unui API. La ShopExpert, `/search?details=1` nu trimite descrierea la ~12.000 de produse care o au, iar `/product?id=` o trimite (ex. BOSCH GSR 12V-32, 1221852: „Prima mașină de găurit și înșurubat de 12 V de la Bosch Professional…”). Feed-ul ChatGPT/Google primea subtitlul („Masina de gaurit si insurubat brushless…”), adică tot titlul. Și entitățile HTML („&icirc;”) ajungeau ca atare în feed.
- În schimb: când lista nu dă descrierea, o citim din pagina de detaliu a API-ului, încet (500 pe tranșă, o cerere odată, cu pauză), o păstrăm (tabelul `product_details`) și o reverificăm după 30 de zile; feed-ul și reparațiile se refac după. Decodăm entitățile HTML. Înainte să spunem că un produs „nu are descriere” sau „nu are imagine”, verificăm pagina de detaliu și pagina de pe site (imaginea lipsește chiar la 228 de produse din 28.129).
- De ce: ZoZo: „la descriere pare că feed e greșit, arată din nou titlul… deci feed către ChatGPT și AI-uri sunt greșite”.

**B39. Căutarea din „Produse urmărite” tăia variantele unui model** *(23.11.2026, 19:31)*
- Nu: să arătăm doar primele 10 produse găsite. La „gsr 18v-65” sunt peste 10 variante (kit, cu acumulatori, solo), iar „BOSCH GSR 18V-65 (SOLO)” (06019N3200) nu apărea deloc, fără să spunem că lista e tăiată.
- În schimb: arătăm până la 50 de produse, spunem câte am găsit și, când sunt mai multe, cum să restrângi căutarea (cod producător, „solo”). O parte din codul producătorului („N3200”) găsește și codurile care o conțin.
- De ce: ZoZo: „aici în listă nu apare varianta solo cu cod N3200”.

**B40. Costurile noastre de AI arătate în panoul magazinului** *(23.11.2026, 19:38)*
- Nu: „Cost estimat pe lună $3.31” în Produse urmărite, „Cost estimat / Buget lunar / Tokeni” în Setări, alerta „Am atins bugetul lunar pentru AI (5 USD)”. Sunt costurile noastre la furnizorii de AI, nu ale clientului.
- În schimb: magazinul vede doar ce AI-uri întrebăm, câte întrebări pe rulare și câte luna asta; costurile, tokenii și plafonul pe fiecare magazin sunt doar în pagina internă `/admin/costuri`.
- De ce: ZoZo: „asta este un panou al clientului, el nu trebuie să vadă aceste costuri, eventual doar noi… nu este corect să pui aici în magazin aceste date”.

**B41. Un buton din panou care recalculează tot catalogul în timp ce aștepți** *(23.11.2026, 19:42)*
- Nu: „Adaugă” în Produse urmărite (și „Urmărește în AI”, „Adaugă căutare”) refăcea lista automată de întrebări citind toate cele ~28.000 de produse în cererea din panou: 10–16 s pe Render, iar ZoZo a apăsat de două ori. Produsul adăugat apărea apoi la întâmplare în listă.
- În schimb: cererea doar salvează alegerea (câteva rânduri) și pune la coadă lucrarea „Actualizarea listei de întrebări” (job `prompts`), pe care o face workerul; pagina se actualizează singură când e gata. Produsele alese de tine apar primele, cele adăugate ultimele sus.
- De ce: ZoZo: „merge extrem de încet panoul… de 2 ori am dat adaugă”, „le-a adăugat doar că aiurea în ordine și nu mi-am dat seama”. Și: „în regulă trebuia să fie scrisă și asta… cum lucrăm și construim așa”.
- Regula (scrisă și în CLAUDE.md, „Viteză”): nicio acțiune din panou nu face lucru pe tot catalogul în timpul cererii. Salvează doar alegerea și pune restul la coadă. La fiecare acțiune nouă verificăm, înainte de PR, ce citește și cât durează pe 15.000 de produse.

**B42. Asistentul care răspunde greu și nu arată că lucrează** *(23.11.2026, 19:49)*
- Nu: la fiecare clic (și pe întrebările gata făcute) pagina „Întreabă asistentul” chema Claude Opus cu gândire, până la 4.000 de tokeni, în cererea paginii, fără niciun semn că lucrează. Clientul crede că butonul nu merge. Și era modelul cel mai scump, contrar regulii de costuri.
- În schimb: întrebările gata făcute au răspuns pe loc, din reguli, fără AI. Întrebarea scrisă de client merge la modelul ieftin (Haiku / gpt-5-mini, gândire „low”, cel mult 600 de tokeni), cu costul salvat pe magazin și răspunsul păstrat pe zi. La clic apare imediat „Caut răspunsul…”, iar butoanele se blochează până vine răspunsul.
- De ce: ZoZo: „aștept foarte mult până primesc răspuns și nici măcar nu am feedback că rulează ceva… nu e interactiv cu clientul”.

**B43. Panoul lent peste tot cât lucrează workerul, și clicuri fără niciun semn** *(23.11.2026, 19:44)*
- Nu: workerul (sincronizare, citirea descrierilor, feed refăcut, reparații) rula cu aceeași prioritate ca panoul, pe același server de 0,15 procesor, deci paginile ajungeau la 7–15 s, iar „Adaugă” părea că nu merge. Pagina Feed recalcula tot feed-ul (28.000 de produse) la fiecare deschidere, pentru că descrierile citite schimbau catalogul la câteva secunde. Căutările din panou citeau tot catalogul. Un clic pe un link, filtru sau căutare nu arăta nimic până venea pagina.
- În schimb: workerul pornește cu `nice -n 19` (procesorul merge întâi la panou); feed-ul și reparațiile se refac la a opta tranșă de descrieri, nu la a patra; pagina Feed citește un rezumat calculat în worker (`feed_summaries`); căutările folosesc indexuri trigram; orice clic care schimbă pagina arată imediat „Se încarcă…” (`NavProgress`), căutările merg fără reîncărcarea paginii (`Form` din next/form), iar un test (`tests/button-feedback.test.ts`) pică dacă un buton sau formular nu arată starea.
- De ce: ZoZo: „merge extrem de încet panoul iar… de 2 ori am dat adaugă, așa încet merge încât nici nu le-a adăugat”, „merge f f greu interfața peste tot”, „nici măcar nu am feedback că rulează ceva în fundal sau ce se întâmplă, nu merge butonul”.

**B44. Răspunsuri AI care dispar din panou când se schimbă lista de întrebări** *(23.11.2026, prinsă de noi la GA5030R)*
- Nu: lista automată de întrebări ștergea întrebările propuse care nu mai erau în listă, iar odată cu ele (prin `prompt_runs`, cascade) și legăturile spre răspunsurile deja primite și plătite. Fișa MAKITA GA5030R a trecut în aceeași seară de la 4 apariții la „Încă nu avem răspunsuri”.
- În schimb: o întrebare propusă care iese din listă și are răspunsuri se **retrage** (`prompts.retired_at`, nu mai e întrebată, nu se vede în Setări), iar răspunsurile ei rămân în toate cifrele din ultimele 30 de zile. Se șterg doar întrebările fără niciun răspuns. Dacă revine în listă, se repornește aceeași (fără dublură).
- De ce: regula A0, doar date reale: un răspuns primit nu dispare din dovezi doar pentru că am schimbat ce întrebăm de acum încolo.

**B45. Testul „în ChatGPT apar” făcut cu conectorul Echo pornit** *(23.11.2026, 18:13)*
- Nu: să comparăm panoul cu ChatGPT-ul din contul nostru, unde conectorul Echo (MCP) și memoria știu de ShopExpert: acolo ShopExpert apare mereu, cu stocul exact („peste 10 bucăți”), care nu e nici pe site, nici în feed.
- În schimb: testul de cumpărător se face în fereastră privată, fără cont sau cu alt cont, fără conectori și fără memorie. Panoul măsoară ce vede un cumpărător obișnuit (API cu căutare pe web, din România).
- De ce: ZoZo: „însă dacă eu întreb în ChatGPT îmi dă shopexpert direct”; răspunsul venea din conectorul nostru, nu din ce vede publicul.

**B46. Lipsa de pe un comparator prezentată ca motivul sau soluția** *(23.11.2026, 18:14)*
- Nu: „ShopExpert nu e pe compari.ro” spus ca explicația pentru care AI-urile nu-l recomandă, sau listarea acolo ca soluția.
- În schimb: arătăm sursele pe care le-au citit efectiv AI-urile pentru produs (site-ul magazinului, comparatoare, articole, marketplace-uri, recenzii) și unde apare sau nu magazinul în ele. Fiecare sursă e una dintre cele citite, nu singura; ce faci e o opțiune a magazinului, cu costul și limita ei, nu o garanție.
- De ce: ZoZo: „shopexpert nu e pe compari, asta nu înseamnă că nu este prezent pe piață”.

**B47. „ChatGPT nu numește produsul” spus fără întrebarea din spate** *(23.11.2026, 18:17)*
- Nu: rândul „Niciodată” la GA5030R lăsa să se înțeleagă că ChatGPT nu arată ShopExpert pentru produs. De fapt Echo nu întrebase ChatGPT direct despre GA5030R. Îl întrebase doar „polizoare unghiulare mici cel mai bun preț”. În aplicație, la „GA5030R” + „cumpărare”, ChatGPT arată ShopExpert pe locul 2 (261 lei + 20 lei livrare, preț luat de pe Discount.ro; pe site sunt 269 lei).
- În schimb: fiecare „nu te numește” spune la ce întrebări și pe ce cale (ChatGPT prin API, căutare pe web din România), iar pentru ChatGPT spunem că aplicația poate arăta altceva (carduri de produs, oferte din comparatoare, feed). Ca să vedem ce vede un cumpărător care caută produsul, îl urmărim în AI (întrebare directă pe nume și cod).
- De ce: ZoZo: „deci la noi analiza nu e bună? … acolo arată că nu e shopexpert la acest produs”.

---

**B48. Acasă, Produse, Surse și Reputație recalculau toate răspunsurile la fiecare deschidere** *(23.11.2026, 20:15)*
- Nu: la fiecare deschidere, pagina citea toate rulările din 30 de zile (mii de răspunsuri cu mențiuni și surse) și făcea calculele în cerere. Pagina Produse număra în plus tot catalogul și sorta 28.000 de produse ca să arate 100. Pe Render gratuit, Acasă avea 0,4–1,4 s, Produse 1,4 s, iar căutarea din Produse în AI 1,7 s, peste regula de 1 s.
- În schimb: workerul calculează cifrele acestor pagini (job `panel`, `src/core/panel-snapshot.ts`) după fiecare rulare AI, audit, calcul pe produs, feed și sincronizare, plus o dată pe zi. Le salvează în `panel_snapshots`, iar pagina citește un singur rând. Un `stamp` mic (rulări, concurenți, audit, produse numite de AI, ziua) arată dacă au apărut date noi. Atunci pagina arată cifrele salvate, cu ora calculului, și cere un calcul nou, iar `JobWatcher` o reîncarcă la final. Lista din Produse citește primele 100 de rânduri direct din index (`products_project_stock_rank_idx`). O pagină nouă care calculează pe toate rulările primește o cheie în `panel_snapshots`, nu un calcul în cerere.
- De ce: ZoZo a cerut ca fiecare pagină să răspundă sub 1 s (regula „Viteză”). Local, cu procesorul limitat ca pe Render: Acasă a scăzut de la 2 s la 0,2 s, Produse de la 1,3 s la 0,3 s, iar Surse și Reputație au ajuns la 0,1 s.

**B49. Eroarea OpenAI la feed atribuită formatului, fără dovadă** *(23.11.2026, 20:36)*
- Nu: la „The feed service could not complete this request” (OpenAI, „Update products with hosted URL”) am schimbat feed-ul ChatGPT din CSV în TSV pe baza unui singur raport de pe forum. Am mai spus că OpenAI nu ceruse niciodată feed-ul, deși pe 20.11 importase 27.818 rânduri CSV de la aceeași adresă (feed ID bpfeed_e9874da5…). Logurile Render pe care le-am citit acopereau doar câteva ore.
- În schimb: formatul care a mers (CSV) nu se schimbă fără dovadă. Întâi verificăm adresa din afară (status, timp, headers, primele rânduri) și spunem doar ce am verificat, cu intervalul de loguri citit. Am revenit la CSV: adresa `.csv` funcționează, iar `.tsv` servește același fișier.
- De ce: corectura coordonatorului, cu datele importului OpenAI din 20.11. O afirmație despre logurile noastre trebuie să spună ce interval acoperă (A0, doar date verificate).

**B50. Marca nevalidă trimisă goală în feed-ul ChatGPT** *(23.11.2026, 20:55)*
- Nu: PR #36 golea mărcile nevalide („N/A”, simboluri, doar cifre) și trimitea rândul fără marcă, presupunând că OpenAI acceptă o marcă goală. OpenAI a respins aceleași 10 produse și la importul din Ads Manager, motivul fiind „fără brand”.
- În schimb: marca e obligatorie pentru OpenAI. Un produs fără marcă validă nu intră în feed-ul ChatGPT (motiv „fără marcă”). Cardul ChatGPT îl listează (cod, produs, marca din magazin), iar fișa produsului spune ce trebuie reparat. Marca nu se ghicește din titlu sau din adresă. Produsul intră singur după ce magazinul o completează.
- De ce: ZoZo: „acelasi 10 produse au eroare in feed … fara brand”. O regulă despre ce acceptă OpenAI se verifică pe motivul respingerii, nu pe presupuneri (A0).

**B51. Butoanele secundare albe pe card alb, fără contrast** *(23.11.2026, 21:06)*
- Nu: butoanele `secondary` și `danger` („Regenerează acum”, „Adaugă regula”…) aveau fundal alb și chenarul cel mai deschis (`--border`, #E1E8E6) pe un card alb, deci nu se vedeau pe pagină.
- În schimb: aceste butoane au chenarul `--border-strong` (#7F918C luminos, #5C736D întunecat) și text `fg`, cu contrast de cel puțin 3:1 față de card. Chenarele cardurilor și ale câmpurilor rămân deschise. Regula e în `docs/DESIGN.md` (tokenuri și §6.1), iar componenta e una singură (`btn` din `src/components/ui.tsx`), deci se aplică pe tot panoul.
- De ce: ZoZo: „butoanele … cu fundal alb nu sunt vizibile în pagină”.

**B52. Etichete de feed din lipsa datelor („Fără vânzări / fără AI”)** *(23.11.2026, 21:06)*
- Nu: eticheta automată `zombie` („Fără vânzări / fără AI”) se punea pe orice produs fără clicuri în căutarea Echo și nenumit de AI. Așa a ajuns pe 28.146 de produse ShopExpert, deși nu avem date de vânzări de la platformă, iar AI-urile au fost întrebate direct doar despre câteva zeci de produse. Eticheta pleca în feed ca custom_label, deci campaniile s-ar fi făcut pe o etichetă falsă. Lângă ea, „Recomandat de AI: 45” părea tot ce analizăm.
- În schimb: o etichetă de feed vine doar din date verificate. `recomandat_ai` = numit de AI în răspunsuri; `ai_nu_apare` = întrebat direct (răspuns valid în 30 de zile) și nu apare; un produs neîntrebat nu primește etichetă AI („nu știm”). Fără vânzări reale de la platformă nu există etichetă de vânzări. Cardul „Etichete automate” spune pe câte produse se sprijină fiecare cifră („X din Y încă neîntrebate”) și că nu avem date de vânzări.
- De ce: ZoZo: „de ce apar 28 mii de produse fără AI și doar 45 recomandat de AI … nu este corect cum afișează”. Lipsa datelor nu e o performanță slabă (A0).

**B53. Căutări pe produs fără intenție de cumpărare și „a cerut clarificare” numărat ca „nu te numește”** *(23.11.2026, 21:10)*
- Nu: căutările automate pe un produs (și cele din „Urmărește în AI”) erau uneori doar numele („Makita GA5030R Polizor unghiular”) sau doar codul. La ele ChatGPT răspunde cu specificații sau cu o întrebare („Vrei specificații sau prețuri?”), fără niciun magazin, iar panoul număra răspunsul ca „AI-ul nu te numește”.
- În schimb: regulă de sistem, pentru toate magazinele: orice căutare generată pentru un produs urmărit sau focus are intenție de cumpărare, ca un cumpărător real („<produs> preț”, „<cod> preț”, „vreau să cumpăr…”, „de unde cumpăr…”, „…cel mai ieftin”). Căutările vechi alese de magazin, scrise doar cu numele, primesc singure „preț” (cele cu răspunsuri se retrag, istoricul rămâne). Un răspuns care nu numește niciun magazin și doar întreabă ceva înapoi e „A cerut clarificare”, separat de „nu te numește”, și nu intră la „nu numește produsul”.
- De ce: ZoZo a arătat că în aplicația ChatGPT, după „GA5030R” urmat de „cumpărare”, apare ShopExpert. Numele singur nu măsoară dacă ești recomandat, iar o întrebare înapoi nu e o recomandare a altui magazin (A0).

**B54. „Rulează acum” fără progres, luată de la capăt la fiecare publicare** *(23.11.2026, 21:13)*
- Nu: între 20:53 și 21:13 am publicat de 5 ori. Fiecare publicare a repornit workerul, iar analiza pornită de ZoZo a fost pusă la coadă după citirile programate (`run_at` = acum). Bara de stare arăta doar „În lucru: Analiza AI”, fără să spună cât s-a făcut sau cât mai durează. Gemini, fără cotă pe zi, era încercat cu 16 variante de model la fiecare întrebare.
- În schimb: workerul scrie progresul real (`jobs.progress`, de exemplu întrebarea 12 din 30), iar JobWatcher arată „Analiza AI: întrebarea 12 din 30, ~3 min rămase” sau „la coadă, după N lucrări”. O lucrare întreruptă se reia prima și trece repede peste întrebările deja puse azi (nu se plătesc din nou). Gemini fără cotă e sărit până la resetarea Google (08:00 UTC). Nu publicăm cât rulează o analiză cerută de magazin: întâi verificăm în panou că nu apare „Analiza AI”.
- De ce: ZoZo: „am dat analizează din nou, rulează încă și acum…”.

**B55. Acțiuni fără propuneri mari: aceeași sursă de trei ori, marketplace-uri străine, comparatorul principal numit „concurent”** *(24.11.2026, 19:00)*
- Nu: pagina Acțiuni arăta compari.ro de trei ori (pe subdomenii: polizor-unghiular.compari.ro, fierastrau-circular-de-masa.compari.ro …) și „Listează produsele pe ebay.com” unui magazin din România. Toate erau „Impact mediu”, fiindcă impactul rămânea cel de la prima creare (pricy.ro a crescut de la 2 la 10 răspunsuri, dar a rămas „mediu”). discount.ro, citit de ChatGPT în 28 de răspunsuri, era clasat „concurent”, deci nu primea nicio recomandare. Lipseau cele mai mari pârghii, deși datele existau: 38 de produse recomandate de AI la alt magazin și 14 prețuri greșite.
- În schimb: regulă de sistem, pentru toate magazinele. Comparatoarele (inclusiv discount.ro, pretarena.ro, skroutz.ro) nu sunt concurenți. Subdomeniile se adună sub un singur nume. Un marketplace din altă țară nu se recomandă. Impactul se recalculează la fiecare generare. Fiecare sursă spune ce AI a citit-o și la ce întrebări. Acțiuni are acum, cu impact mare și cu linkul spre dovezi: „N produse ale tale sunt recomandate de AI, dar la alt magazin” și „AI-urile spun alt preț la N produse”.
- De ce: ZoZo: „din panou din păcate tot nu îmi reies propuneri majore să ne ajute … clienții nu o să vadă utilitate”. Valoarea panoului e să spună ce faci întâi, din date reale.

**B56. Recomandări pe care magazinul nu le poate face și o cifră din pagină citită greșit** *(24.11.2026, 19:50)*
- Nu: (1) planul îi spunea magazinului să corecteze stocul pe discount.ro, iar Acțiuni scria „Listează-ți produsele pe acest comparator, cu prețuri și stoc corecte”. Discount.ro e un site separat, ShopExpert nu le trimite feed, deci nu are ce corecta acolo. (2) Fișa GA5030R arăta „Descriere în pagină: 5 cuvinte”. Cifra venea din descrierea scurtă din JSON-LD, pentru că cititorul paginii nu recunoștea tab-urile „Descriere” / „Detalii tehnice”, pe care auditul le citea deja. Așa am prezentat ca problemă a site-ului o limită a cititorului nostru.
- În schimb: o recomandare spune doar ce poate face magazinul: la un comparator, să ceară listarea sau corectarea prin formularul lor, nu să „corecteze”. Pagina produsului numără descrierea din aceleași locuri ca auditul (câmpul standard plus tab-uri) și ia cea mai lungă dintre aceasta și JSON-LD. O cifră spusă clientului precizează din ce câmp vine.
- De ce: ZoZo: „Nu eu corectez discountul, e o pagină total distinctă de noi … Unde avem descriere 5 cuvinte?” (A0: doar ce e verificat; o acțiune trebuie să poată fi făcută).

**B57. ChatGPT Merchants recomandat unui magazin din România** *(24.11.2026, 20:14)*
- Nu: panoul îi spunea magazinului să verifice „în ChatGPT Merchants (Business Hub) că ai ales România și RON” și să lipească adresa feed-ului în ChatGPT Merchants. La 24.11.2026, Merchants (listările gratuite în aplicația ChatGPT) e deschis doar în SUA. Formatul feed-ului mai cunoaște Canada și Mexic, iar România și Ungaria nu sunt acceptate.
- În schimb: regulă de sistem, după țara magazinului (`src/core/feed-channels/chatgpt-markets.ts`, `MERCHANTS_COUNTRIES`). Unde Merchants nu e deschis, panoul nu-l recomandă. Spune că feed-ul se folosește acum pentru reclamele din ChatGPT Ads Manager, disponibile în UE, și că ChatGPT recomandă din paginile găsite pe web (site, comparatoare, articole). Când OpenAI deschide o țară nouă, se adaugă în listă.
- De ce: ZoZo: „dar în România nu pot face merchant”. O recomandare trebuie să poată fi urmată acolo unde e magazinul (A0, B56).

**B58. Variația pe AI calculată pe alte întrebări, întrebări fără sens și „e la OpenAI” spus fără dovadă** *(24.11.2026, 20:20–20:30)*
- Nu: cardul ChatGPT arăta „23%, ▼ −27 pp” comparând 23.11 cu 20.11, deși în cele două zile s-au pus alte întrebări (lista s-a schimbat cu intenția de cumpărare, B53): fiecare întrebare ChatGPT avea un singur răspuns în 30 de zile. La fel „Ce s-a schimbat de când folosești Echo” și coloana de pe Acasă. Printre întrebări erau unele care nu măsoară nimic: „diverse cel mai bun preț”, „accesorii cel mai bun preț” (categorii-sac) și „P-70378” (cod fără marcă: ChatGPT a găsit o proteină pe UniProt). La feed-ul ChatGPT am spus că eroarea e la OpenAI fără să arătăm de ce, iar magazinul nu avea cum să vadă singur dacă OpenAI a cerut fișierul.
- În schimb: regulă de sistem, pentru toate magazinele. Variația se calculează doar pe întrebările puse în ambele zile, la același AI, și spune pe câte („pe aceleași 12 întrebări: 40% pe 20.11 → 33% pe 23.11”). Dacă nu sunt întrebări comune, scrie „nu se poate compara”, fără cifră (`compareSameQuestions`, `src/core/engine-view.ts`). Categoriile-sac („Diverse”, „Accesorii”, „Promoții”, „Altele”…) nu devin întrebări, iar codul producătorului se întreabă cu marca („Makita P-70378 preț”). Pe cardul ChatGPT din Feed apar ultimele descărcări ale feed-ului (cine, când, rezultat, mărime, durată; tabelul `feed_fetches`, fără IP), plus adresa .csv.gz, trimisă pe loc, cu buton de descărcare pentru încărcarea de mână.
- De ce: ZoZo: „mi se pare ciudat ca la noi asa apare ca chat gpt abia ne afiseaza … nu cred ca este corect” și, despre feed, „asa ai zis si ieri”. O variație din alte întrebări e falsă (A0). O afirmație despre un sistem extern se arată cu dovada noastră: ora cererii din jurnal (ex. 20.11, 16:27, OpenAI a descărcat și a mers; 24.11, 2:00, nicio cerere la noi, serverul dormea).

**B59. Un alt site cu nume asemănător arătat ca un simplu „concurent”** *(24.11.2026, 20:49)*
- Nu: la „ShopExpert livrare și retur”, dovezile arătau „Primele: ShopExpert RO, shexpert.ro”, fără nicio explicație. ZoZo: „shexpert de unde e? nu suntem noi … greșeală mare”. Am verificat răspunsul salvat: ChatGPT a scris chiar el „shexpert.ro”. A citat www.shexpert.ro/refund_returns, contact@shexpert.ro și o adresă de retur din Oradea (Str. Gheorghe Pițut nr. 1) ca fiind ale ShopExpert. Echo a extras corect domeniul, dar nu a spus că AI-ul confundă magazinul cu alt site.
- În schimb: regulă de sistem, pentru toate magazinele. Un domeniu citat care diferă de marca magazinului prin cel mult 2 litere (ex. shexpert ↔ shopexpert; `isLookalike`, `src/core/ai/lookalike.ts`) se marchează „(alt site)” în dovezi, cu avertismentul că AI-ul poate prezenta datele acelui site (retur, contact, adresă) ca fiind ale magazinului. Variantele cu aceeași marcă (shopexpert.ro, shop-expert.ro) rămân recunoscute ca „tu”.
- De ce: un AI care dă clienților emailul și adresa de retur ale altui site e o problemă reală, pe care magazinul trebuie s-o vadă (A0: spunem exact ce a scris AI-ul, cu dovada).

**B60. Alte site-uri socotite „ale magazinului” și o întrebare despre date pe care le aveam** *(24.11.2026, 20:52)*
- Nu: Echo socotea „tu” orice domeniu cu aceeași marcă fără cratimă (shop-expert.ro pentru shopexpert.com), iar etalonul (`golden.ts`) avea shop-expert.ro ca site propriu. Apoi l-am întrebat pe ZoZo dacă shop-expert.ro și adresa din Str. Gheorghe Pițut sunt ale lor, deși adresa reală (Calea Aradului 99, Oradea) era pe site și în profilul OpenAI. ZoZo: „cum întrebi aceste lucruri când ai toate datele … doar shopexpert.ro și shopexpert.com/ro este al nostru. tot restu cum să fie al nostru”.
- În schimb: regulă de sistem. „Tu” înseamnă doar domeniul magazinului, aceeași marcă scrisă exact pe alt TLD (shopexpert.ro) și adresele declarate în setări; cratima contează (`brandLabel`). Orice nume apropiat (shop-expert.ro, shexpert.ro) e alt site, marcat „(alt site)” (B59). Adresele, emailurile și telefoanele din răspunsurile AI se compară cu datele magazinului citite de pe site, nu se întreabă clientul.
- De ce: o întrebare despre ceva ce putem verifica singuri pierde timpul clientului, iar un site străin socotit „al tău” umflă vizibilitatea (A0).
- Schimbat pe 24.11.2026, 21:20 (ZoZo): nici aceeași marcă pe alt TLD nu mai e „tu”. shopexpert.ro și hardlineconstruct.ro sunt magazine distincte în analiză (A21); „tu” e doar domeniul magazinului analizat.

**B61. Un panou plin de funcții, în care proprietarul nu știe ce să facă** *(24.11.2026, 21:04)*
- Nu: 20 de pagini în meniu, 4 scoruri (vizibilitate 42, tehnic 87, încredere 55, ton), cifre diferite pentru același lucru pe pagini diferite (ChatGPT 11 din 60 pe Acasă, 16 din 71 pe Vizibilitate), „-9 pp” dintr-un singur răspuns, toate acțiunile „impact mediu”, sfaturi ca „listează pe eBay”, 6 pagini goale și întrebări generale pe tip de produs. ZoZo: „mă simt pierdut și nu văd punctele forte … datele nu par relevante … nu știu ce să îmbunătățesc cu adevărat”.
- În schimb: 4 secțiuni (A52), o singură cifră principală calculată o dată, întrebări punctuale pe produse din feed (A16), magazine distincte (A21), sarcini ordonate după răspunsurile AI pe care le schimbă, verificarea feed-ului cu scor și probleme pe categorii (A54), fără factori externi obligatorii (A53).
- De ce: un panou e util doar dacă răspunde repede la „unde stau, ce fac, a mers?”, cu date corelate și corecte, pentru orice magazin.

**B62. Am spus „OpenAI a descărcat feed-ul” fără să verific că l-a și procesat** *(26.11.2026, 15:30)*
- Nu: pe 25.11 am raportat ca reușită descărcarea de la 01:10 (OAI-SearchBot, 200, 10,7 MB), dar în OpenAI, la Upload history, nu apărea nimic din noaptea aceea. ZoZo: „in open ai nu asa arata”. Descărcarea dura 71–86 s (pe 20.11, când a fost procesată, dura 8 s), pentru că Next recomprima pe 0,1 procesor cele ~30 MB decomprimate.
- În schimb: un feed e „preluat” doar când canalul o arată (Upload history „Processed”), nu când logul nostru arată 200. Varianta `.csv` are `Cache-Control: no-transform`, ca Next să n-o mai recomprime; pentru OpenAI se recomandă adresa `.csv.gz` (fișierul salvat, trimis așa cum e).
- De ce: un 200 în logul nostru nu spune ce a făcut canalul cu fișierul; un raport „a mers” neverificat costă încrederea clientului (A0).

**B63. Trezirea de noapte prin GitHub a venit cu ore întârziere** *(26.11.2026, 15:45)*
- Nu: am bazat trezirea serverului (01:00–03:00 RO) doar pe programările GitHub Actions; pe 25.11 au rulat abia la 07:12 și 07:47 RO. ZoZo: „să nu fie adormit serverul când încearcă el”.
- În schimb: workerul se cheamă singur pe adresa publică (`/api/health`) la 5 minute între 15:00 și 02:30 ora României (`src/core/keep-awake.ts`), deci odată trezit după-amiaza (de un client, de un job sau de GitHub, oricât ar întârzia) rămâne treaz până după descărcarea de noapte. Cele 750 de ore gratuite Render sunt pe tot contul ZoZo (și ai-widget-test-dashboard le folosește), deci fereastra rămâne ~11,5 h/zi; depășirea ar suspenda toate serviciile gratuite. Pe 26.11 s-a verificat în loguri că pingurile proprii țin serverul treaz (fereastra de doar 20:00–02:30 n-a mers: GitHub n-a trezit serverul seara).
- De ce: o programare „la cel mai bun efort” nu e o garanție; ce trebuie să meargă la oră fixă stă în procesul nostru, nu într-un serviciu care poate întârzia.

**B64. Am încurcat cele două feed-uri OpenAI** *(28.11.2026, 21:00)*
- Nu: am spus că „Feed Echo” e în Merchants și „ShopExpert RO” în Ads Manager. ZoZo: „NU. Feed Echo ads manager - a mers. ShopExpert RO business hub open ai - nu merge”.
- În schimb: **Feed Echo = OpenAI Ads Manager**, merge (descărcarea de noapte OAI-SearchBot ~01:09 RO, 200). **ShopExpert RO (bpfeed_e9874…) = OpenAI Business hub (Merchants)**, nu trimite nicio cerere spre noi la Run now/Validate (verificat 28.11 18:35 și 18:50 UTC, server treaz); cauza probabilă: Merchants nu e deschis în România. Înainte să numesc un feed sau o interfață, o verific în capturile/datele lui ZoZo.
- De ce: o etichetă greșită trimite clientul să caute în locul greșit și îi strică încrederea (A0).

**B65. „În locul tău: ShopExpert” chiar la ShopExpert** *(28.11.2026, 21:04)*
- Nu: pe cardul Claude din „Pe fiecare AI”, ShopExpert RO vedea „În locul tău: ShopExpert (5×)” și „Cel mai vizibil magazin: ShopExpert · 53%”. Era shopexpert.ro (12× în Concurenți: 6 în locul tău, 6 înaintea ta), afișat cu numele mărcii, ca un concurent. ZoZo: „la claude apare shopexpert in locul tau, cum ? cand shopexpert e contul .... omg”.
- În schimb: regulă de sistem, pentru toate magazinele. Un domeniu cu exact aceeași marcă pe alt TLD (`isSisterSite`, `src/core/ai/lookalike.ts`) nu e niciodată concurent: nu apare la „În locul tău”, „Cel mai vizibil magazin”, în Concurenți sau la concurenții adăugați automat. Se arată separat, doar după domeniu („shopexpert.ro apare în N răspunsuri; are aceeași marcă, nu îl socotim concurent”), iar în dovezi tot după domeniu, nu cu numele magazinului. Cifra „te recomandă” rămâne doar a domeniului analizat (A21). Alte magazine ale proprietarului, cu altă marcă (hardlineconstruct.ro), rămân magazine distincte.
- De ce: un nume identic cu al clientului pus la „în locul tău” arată ca o greșeală grosolană și strică încrederea în toate cifrele (A0).

**B66. „ChatGPT te recomandă în 5%” fără să spunem ce măsurăm și cu greșeli de numărare** *(28.11.2026, 21:12)*
- Nu: ZoZo: „mi se pare date aiurea, la chat gpt a schimbat deja la 5% … nu poate fi real … nu aduce corecte reale analize”. Auditul pe răspunsurile salvate (24.11) a găsit: (1) noaptea, lista de întrebări se schimba singură (7–12 întrebări pe noapte, din 25.11), iar cele noi așteptau rularea săptămânală, deci cardurile arătau 19 din 30 de întrebări, cu date de 4 zile; (2) la Claude, orice rezultat al căutării, chiar necitat și nenumit în răspuns, conta ca „te recomandă”; (3) „Shopexpert: 449 lei” fără adresă era dat lui shopexpert.com și când AI-ul citise doar shopexpert.ro; (4) singura „apariție” la ChatGPT era întrebarea „ShopExpert păreri clienți”, unde numele e chiar în întrebare și răspunsul doar întreba ce vrei. Și nu spuneam clar că măsurăm ChatGPT prin API (gpt-5-mini cu căutare web), nu aplicația: în aplicație, „Makita GA5030R … preț” a arătat o fișă de produs Shopexpert.ro la 269 lei și ShopExpert în tabelul de prețuri, dar cu link spre shopexpert.ro.
- În schimb: lista de întrebări rămâne fixă între rulările programate (se reface doar la rulare, care o și întreabă, sau când magazinul își schimbă produsele); doar sursele citate pot face o recomandare (Claude: citările din text, restul rezultatelor marcate `cited: false`; rulările vechi recitite așa); numele mărcii fără adresă merge la site-ul pe care AI-ul l-a citit; întrebările despre magazin nu intră în „te recomandă în X din N” (doar la ton); cardul fiecărui AI arată separat „Marca ta, pe alt site: shopexpert.ro · N răspunsuri”. Teste: `tests/ai-answer-audit.test.ts`.
- De ce: o cifră e utilă doar dacă știi exact din ce vine; un număr care scade din cauza noastră (întrebări schimbate, surse necitate) distruge încrederea în tot panoul (A0).

**B67. shopexpert.ro socotit „alt site”, nu magazinul tău** *(28.11.2026, 22:18)*
- Nu: după B65/B66, cardul ChatGPT arăta „0 din 28” cu „Marca ta, pe alt site: shopexpert.ro · 3”. ZoZo: „shopexpert com sau ro e aceeasi am discutat deja !!! e in curs sa eleminam cel vechi pe cel nou.” Regula din 24.11 („tu” = doar domeniul analizat, A21) fusese aplicată și domeniului vechi al aceluiași magazin, deși ZoZo spusese deja că ShopExpert = shopexpert.com + shopexpert.ro.
- În schimb: fiecare magazin are în Setări „Adresele magazinului tău” (`projects.own_domains`, plus adresele din testul gratuit). O mențiune pe oricare dintre ele e o recomandare a magazinului, în toate cifrele (carduri, Acasă, concurenți, produse, variație): la citire, mențiunile se unesc pe domeniul principal, la cel mai bun loc (`src/core/own-mentions.ts`, aplicat în `projectRuns` și `engineRuns`). Pentru ShopExpert RO: shopexpert.ro e adăugat acolo. Un domeniu cu aceeași marcă, nedeclarat, rămâne arătat separat, cu linkul „E tot magazinul tău? Adaug-o”. Alte magazine ale proprietarului, cu altă marcă (hardlineconstruct.ro), rămân distincte (A21). Teste: `tests/own-domains.test.ts`.
- De ce: domeniul vechi e același magazin, în migrare; a-l număra separat arată 0% unde AI-ul chiar recomandă magazinul. Ce a spus deja ZoZo nu se mai întreabă și nu se mai pierde între reguli.

**B68. Gemini −24 pp din cauza modelului, nu a magazinului** *(28.11.2026, 22:17)*
- Nu: ZoZo a activat plata, dar cheia era tot pe planul gratuit (429 „FreeTier limit: 20” pe 28.11, 22:02). La reîntrebare, Echo a înlocuit răspunsurile gemini-3-flash-preview fără căutare cu unele de la gemini-3.5-flash-lite, tot fără căutare, iar cardul a arătat 0% (−24 pp față de 24.11, când răspunsurile veneau de la alt model).
- În schimb: un răspuns nou tot fără căutare (sau cu eroare) nu înlocuiește răspunsul zilei; doar unul care a căutat pe web îl înlocuiește (`runQuery`). Variația compară o întrebare doar între răspunsuri de la același model (`compareSameQuestions`): alt model sau căutare pornită/oprită = fără variație.
- De ce: o scădere care vine din schimbarea modelului spune ceva fals despre magazin (A0).

**B69. „ChatGPT 0% → 11%” într-o seară: cifre care se mișcă din cauza măsurării, nu a magazinului** *(28.11.2026, 23:30)*
- Nu: ZoZo: „tot nu mi se pare ca e corect chat gpt cu 11%..de la zero acum 11% … analizeaza tot codul”. Auditul complet pe răspunsurile din 28.11 (ShopExpert RO, ChatGPT/Gemini/Claude, citite de mână) a găsit: (1) „shopExpert” scris cu s mic nu era recunoscut (ChatGPT, „de unde cumpăr Bosch GWS 750 S”: te numea, dar era socotit „lipsești”); (2) magazinele din întrebările AI-ului către cumpărător („Dacă vrei, pot verifica la eMAG, Dedeman…”, „Ai vreo preferință de magazin (ex: eMAG, Dedeman)?”) erau numărate ca recomandări: de aici o parte din „Dedeman în locul tău 13×” la ChatGPT; (3) ChatGPT prin API putea să nu caute deloc și să răspundă doar cu o întrebare („Vrei varianta solo sau kit?”): 3 din 28 de răspunsuri, socotite „lipsești”; (4) locul tău se număra și după comparatoare și producători (discount.ro, Bosch Professional), deci „#4” când erai al 3-lea magazin; (5) nu spuneam cât de sigură e o cifră: fiecare întrebare e pusă o dată, deci 3 sau 4 din 28 înseamnă, realist, „undeva între 5% și 30%”, iar un salt 0 → 11% intră în această incertitudine.
- În schimb: numele mărcii contează scris cu orice majusculă („ShopExpert”, „Shopexpert”, „shopExpert”), dar un cuvânt obișnuit („scule”) tot nu; mențiunile din propozițiile-întrebare și din ofertele de ajutor ale AI-ului nu se numără (`askSpans`, `src/core/ai/extract.ts`), un rând cu link nu e niciodată întrebare; ChatGPT prin API caută obligatoriu (`tool_choice: required`, ca aplicația la o întrebare de cumpărare), iar un răspuns fără căutare (ChatGPT sau Claude) e marcat „fără căutare” și se reîntreabă; locul tău e printre magazine; fiecare card arată intervalul în care e, foarte probabil, cifra reală (Wilson 95%) și „Cum am măsurat” (calea, modelul, căutarea, locația și ce nu vede API-ul față de aplicație: cardurile de produs din feed la ChatGPT). Răspunsurile din ultimele 30 de zile se recitesc cu regulile noi (fără tokeni). Teste pe răspunsurile reale: `tests/measurement-golden.test.ts`.
- De ce: o cifră care sare din cauza felului în care numărăm sau întrebăm spune ceva fals despre magazin; arătând cât de sigură e și cum am măsurat-o, clientul poate judeca singur o schimbare (A0).

**B70. „Cum te văd AI-urile” plin de cifre, dar fără „unde pierd și ce fac”** *(13.12.2026, 21:07)*
- Nu: pagina avea pe fiecare card AI opt rânduri de cifre și patru note, fără niciun grafic; „Ce repari acum” punea acțiuni generale din audit („Impact mediu”); fila Concurenți amesteca trei definiții (grafic zi cu zi pe alte întrebări, clasament pe toate răspunsurile, cotă din recomandări), deci cifre diferite pentru același magazin. ZoZo: „dacă nu reușim să-l facem util urgent, nu merită să țin” și „vreau să văd corect, cu informații relevante, cât de bine arată magazinul fiecare AI … unde se poate îmbunătăți exact punctual … user friendly, grafice relevante … să văd competiția care are apariția mai bună … să nu apară recomandări inutile care nu sunt reale”.
- În schimb: regulă de sistem, pentru toate magazinele. Fila „Pe fiecare AI” și fila „Concurenți” folosesc aceleași răspunsuri (ultimul răspuns al fiecărui AI la fiecare întrebare de produs, B61), calculate în worker (cheia `engines` din `panel_snapshots`). Sus: un grafic „tu față de cel mai vizibil magazin” pe fiecare AI, cu titlul care spune concluzia. Cardurile AI păstrează cifra, „X din N” și cine te întrece; intervalul și „cum am măsurat” stau într-un „Cum am măsurat” deschis la cerere. „Ce poți face, punctual” (`src/core/ai-gaps.ts`) grupează răspunsurile pierdute după ce a folosit AI-ul în locul tău, citit din sursele lui: pagina ta găsită dar nefolosită, un comparator, pagina unui concurent, nicio pagină de-a ta. Fiecare întrebare are pagina citată, răspunsul întreg și fișa produsului. Un răspuns fără căutare sau fără surse salvate nu primește motiv („nu am putut verifica”). Concurenți: graficul pe fiecare AI (tu și cei doi care te întrec cel mai des), clasamentul și „Unde te întrec, întrebare cu întrebare”, cu pagina lui citată.
- De ce: un proprietar de magazin vrea să afle în câteva secunde la ce AI stă prost, cine îl întrece și ce să schimbe la ce produs. O recomandare fără dovadă din răspunsul AI e zgomot (A0, A20).

**B71. „ChatGPT ne arată foarte puțin”, deși ChatGPT aduce mai mult trafic decât Google** *(15.12.2026, 17:15)*
- Nu: ZoZo: „ce spune [Echo] e ireal, că ne arată foarte puțin față de restul AI-urilor, deși noi din ChatGPT avem trafic mai mult din Google”. Logurile Render au arătat că OpenAI a oprit `gpt-5-mini` pe 11.12.2026: la rularea din 12.12 toate cele 30 de întrebări ChatGPT au dat eroare („model deprecated”), iar cardul a rămas pe răspunsurile vechi. Și înainte, cardul nu spunea vizibil că cifra vine din 30 de întrebări de preț puse prin API, cu un model mic, iar aplicația arată și carduri de produs (GA5030R, 28.11).
- În schimb: modelul OpenAI se alege din `src/core/ai/openai-model.ts`. Ordinea e `OPENAI_MODEL`, apoi lista (înlocuitorul oficial `gpt-6.1-terra`). Un model retras trece singur la următorul, iar logul spune ce modele vede cheia. Cardul ChatGPT spune vizibil că cifra nu e traficul din ChatGPT și din ce întrebări vine. O eroare pe toate întrebările unui AI se vede în loguri în aceeași zi.
- De ce: o cifră care contrazice ce vede proprietarul în trafic, fără explicație, îl face să nu mai creadă nimic din panou (A0). O dependență externă care se retrage (un model) nu trebuie să oprească măsurarea în tăcere.

**B72. Cifrele vechi ale unui AI arătate ca actuale după o rulare eșuată** *(15.12.2026, 17:40)*
- Nu: după ce OpenAI a oprit `gpt-5-mini` (B71), rularea ChatGPT din 12.12 a eșuat la toate cele 30 de întrebări, dar cardul ChatGPT, „Pe scurt”, graficul și Acasă au arătat mai departe procentul din răspunsurile din 5.12, cu doar o notă mică jos („Ultima încercare nu a mers”). ZoZo: „dacă a oprit și nu a mers, nu trebuia să afișeze rezultatele acelea, ci să spună problema mai întâi, să rezolvăm”.
- În schimb: regulă de sistem, pentru toate AI-urile și magazinele. Când ultima rulare a unui AI a eșuat la cel puțin jumătate din întrebări (`staleProviders`, `src/core/engine-view.ts`), răspunsurile lui vechi nu mai intră ca actuale nicăieri: cardul, „Pe scurt”, graficul, „Ce poți face”, Concurenți, cifra de pe Acasă. Cardul lui vine primul, cu ziua, câte întrebări au eșuat și motivul pe înțeles (ex. „furnizorul a retras modelul AI”). „Pe scurt” începe cu „Întâi de rezolvat: …”. Cifrele revin după prima rulare reușită. Un eșec la câteva întrebări din multe nu ascunde cifrele. Istoricul zi cu zi rămâne neschimbat.
- De ce: o cifră veche arătată ca actuală ascunde problema și îl face pe client să judece pe date care nu mai sunt adevărate (A0).

---

## C. Regula de întreținere (permanentă)

1. **De fiecare dată când ZoZo spune că ceva e greșit**, punctul se adaugă imediat, în aceeași tură, în **partea B**, în forma „Nu / În schimb / De ce”, cu data.
2. **De fiecare dată când ZoZo spune că ceva e bun** sau confirmă o alegere, punctul se adaugă imediat în **partea A**, cu motivul și felul în care îl aplicăm („folosim”).
3. Se scrie exact ce s-a spus, fără să inventăm. Dacă nu e clar ce a vrut, întrebăm și abia apoi scriem.
4. Se actualizează **ambele copii**: `docs/KNOWLEDGE.md` în repo (prin PR, unit și publicat) și `agentready/fundatie/KNOWLEDGE.md` în fișierele proiectului.
5. Dacă un punct nou contrazice unul vechi, îl înlocuim pe cel vechi și notăm data schimbării. Nu păstrăm reguli moarte.
6. Regulile tehnice noi intră și în `CLAUDE.md`; cele de interfață și în `docs/DESIGN.md` și în ghidul vizual.
7. Orice lucru nou la Echo începe cu citirea acestui fișier.

---

## Surse

- Memoria proiectului (`MEMORY.md` și fișierele legate de ea).
- `fundatie/`: `CLAUDE.md`, `DESIGN.md`, `PLAN-TEHNIC.md`, `FUNCTII.md`, `DECIZII.md`, `gap-ranketta.md`.
- Repo: `CLAUDE.md`, `docs/DESIGN.md`, `docs/adr/`.
- Discuțiile cu ZoZo din chatul proiectului și din toate firele, 19–22.11.2026.
