# TODO: ce e încă mock sau neterminat

Lista lucrurilor care arată funcțional, dar folosesc date de test, stau doar în memorie sau nu fac nimic încă.
Actualizează lista când rezolvi ceva sau adaugi un mock nou.

## Date mock (de înlocuit cu Firestore / date reale)

- [x] ~~Chat: grupurile mock~~: Chat arată grupulețele reale (`useMyGroups`).
- [x] ~~Mesajele din chat (mock)~~: conversațiile grupurilor sunt acum în Firestore (`chatService`, `events/{e}/groups/{g}/messages`). Fără `.env.local` rămân în memorie, cu 3 mesaje demo în grupurile mock formate.
- [ ] **Conversații inventate în grupurile de test** (`scripts/seed-groups.mjs`: `messages/demo-1` … `demo-4` și pozele membrilor demo de pe Unsplash): de șters înainte de lansare, împreună cu grupurile demo.
- [ ] **Chat-ul de grup** n-are încă notificări pentru mesaje noi, număr de necitite, poze sau ștergerea mesajelor. Moderarea automată cu AI vine mai târziu (pe backend).
- [ ] **Membrii din Detaliile grupului** nu deschid încă profilul persoanei (vine cu profilul public, odată cu prietenii pe Firestore).
- [x] ~~Grupuri pe gustul tău (mock)~~: înlocuite de grupulețele reale (`EventGroupsSection`, `groupsService`).
- [ ] **Blocarea după raportări** la grupulețe folosește reputația mock (`ratingsService`, `ME_ID`); se verifică doar în aplicație, nu în regulile Firestore.
- [ ] **Anunțul „grupulețul nu s-a format”**: grupulețele expirate doar dispar din listă; nu există încă un mesaj/notificare pentru membri.
- [ ] **Prietenii**: `FRIENDS` (Hartă, statisticile din Profil, „merg și ei”). Pozițiile sunt decalaje față de locația dispozitivului. Harta îi citește prin `src/services/friendsMapService.ts` (statusul și „Vezi evenimentul” vin din `friendsGoing`); acolo se leagă datele reale.
- [x] ~~Prietenii și cererile de prietenie~~: pentru conturile reale sunt în Firestore (`friendships/`, `blocks/`, profil public în `profiles/`). Persoanele de test (`PEOPLE`) rămân doar în memorie.
- [ ] **Notificarea de cerere de prietenie** (Cami, `FriendRequestPopup`): apare în colțul din dreapta sus. DEMO: Tudor îți trimite o cerere la 8 secunde după pornire (`scheduleDemoFriendRequest` în `friendsService`); de scos când cererile vin din Firestore (onSnapshot).
- [ ] **Prietenii altor persoane și cei comuni** (Cami): `MOCK_FRIENDSHIPS` (`src/data/mockFriendships.ts`). Cu Firebase: o colecție de prietenii vizibile.
- [ ] **„Vă potriviți”** (Cami): cine ți-a dat „Aș mai ieși” e mock (`THEY_WOULD_GO_AGAIN` în `mockRatings.ts`); notificarea apare doar pe telefonul tău. Cu Firebase: se verifică pe server și primesc amândoi notificarea.
- [x] ~~Mesaje directe~~: între prieteni, în Firestore (`dms/{a_b}/messages`), moderate automat. Fără `.env.local` rămân în memorie.
- [x] ~~Reamintire cu o oră înainte de evenimentele la care ești înscris~~ (Cami, `remindersService`, `expo-notifications`): notificări locale, merg și în Expo Go.
- [ ] **Codul QR și linkul de invitație** (Cami + username-uri): linkul e `crewd://invite/<username>` (în Expo Go `exp://…/--/invite/<username>`). Persoanele de test (`PEOPLE`, username din nume: `maria`, `andrei`…) deschid profilul complet; conturile reale deschid fișa publică (poza mică, nume, @username), încă **fără „Adaugă prieten”** (vine cu prietenii pe Firestore). Un link `https://…/invite/<username>` cere un domeniu propriu. „Salvează codul QR” nu e făcut.
- [ ] **Username-uri**: fixe după alegere (schimbarea, cu redirecționare de la numele vechi, nu e făcută); username-urile obscene nu sunt moderate (doar o listă de nume rezervate); nu se poate căuta un om după username.
- [ ] **Poza de profil obligatorie**: nu se verifică dacă e chiar fața ta (verificare cu AI, mai târziu). Pozele sunt 400×400 (fără Firebase Storage), deci poza mărită (`PhotoViewer`, Cami) e mai puțin clară.
- [ ] **Raportarea din profilul cuiva** (meniul ⋯): se adună la totalul de rapoarte din `ratingsService`, doar în memorie.
- [ ] **Cine merge / câți caută companie** la un eveniment: generate stabil din id (`demoSocial` în `src/services/eventsService.ts`). Trebuie calculate din înscrierile reale.
- [x] ~~Evenimente trecute pentru istoric~~: `e16`–`e18` nu se mai amestecă în conturile reale (doar în modul fără `.env.local`).
- [ ] **Evaluări și reputație**: `src/data/mockRatings.ts` + `src/services/ratingsService.ts`, doar în memorie. `ME_ID` trebuie înlocuit cu uid-ul din Auth. Raportările nu blochează încă pe nimeni.
- [ ] **Badge-uri pe profil** (Stef): `src/services/badgesService.ts` + `src/data/mockBadges.ts`, doar în memorie. Voturile celorlalți și badge-urile automate ale altor persoane sunt mock; ale tale se calculează din istoric (`src/utils/badgeRules.ts`). Cu Firestore, numărarea celor 3 persoane diferite trebuie făcută pe server, cu reguli noi.
- [ ] **Amintiri** (Stef): `src/services/memoriesService.ts` + `src/data/mockMemories.ts`, doar în memorie (pozele tale dispar la repornire). Amintirile celorlalți sunt mock, cu poze de pe Unsplash (de scos înainte de prezentare, ca restul). Cu Firebase: pozele în Storage și reguli care lasă amintirile „doar prieteni” numai prietenilor.
- [ ] **Persoanele** (`PEOPLE`) din profilul altei persoane (`PersonProfileScreen`), folosite la evaluări și la grupulețele demo fără Firebase. (Descoperă a fost scos.)
- [ ] **Profil demo** fără Firebase (`DEMO_PROFILE` / `MY_PROFILE`): fallback doar când lipsește `.env.local`.
- [ ] **Evenimente mock** (`src/data/mockEvents.ts`): fallback doar când lipsește `.env.local`.

## Erori cunoscute

- [x] ~~Centrul de rezervă e Chișinău~~: acum e Timișoara (Piața Victoriei), iar mesajele spun „centrul Timișoarei”.

## Stare care nu se salvează (se pierde la repornire)

- [x] ~~Înscrierile la evenimente și scorurile tag-urilor~~: salvate în `users/{uid}` la apăsarea butonului (`joinedEventIds`, `tagScores`).
- [ ] **Tag-uri învățate automat**: nu se adaugă încă nimic în `learnedTags` după înscrieri. Doar ștergerea funcționează.
- [ ] **Vizibilitatea locației pentru prieteni** (switch-ul din Hartă): se ține minte pe dispozitiv (AsyncStorage, `friendsMapService`), dar nu ajunge în Firestore și locația nu se partajează încă nimănui.

## Butoane fără acțiune

- [x] ~~Profil → Editează~~: făcut de Cami (poză, nume, oraș, bio, preferințe). Data nașterii și genul sunt blocate după onboarding.
- [x] ~~Hartă → **Vezi evenimentul**~~: deschide detaliile evenimentului la care merge prietenul (dezactivat dacă nu merge nicăieri).
- [ ] Hartă → **Scrie-i**: deschide doar lista de chat-uri; nu există încă mesaje private.
- [x] ~~Conversație → Pe hartă~~: deschide locul întâlnirii în Google Maps.

## Neimplementat

- [ ] **Login cu Google**: nu merge în Expo Go. Cere un development build (EAS în cloud sau local, după repararea `ninja` pe Windows).
- [ ] **Notificări push**: nu merg în Expo Go. Anunțurile (ex. grupuleț expirat) apar deocamdată doar în aplicație.
- [ ] **iPhone în Expo Go**: cere `npx expo login` pe laptop și același cont în Expo Go.
- [ ] **Build nativ pe Windows**: `ninja` din CMake 3.22.1 nu suportă căi lungi (vezi istoricul din conversație). Necesar pentru Google, push și release.

## Date și drepturi

- [ ] **ÎNAINTE DE PREZENTARE: șterge pozele de test de pe Unsplash**: `photoUrl` din `src/data/mockSocial.ts` (profilurile persoanelor de test) și `photo` din `scripts/seed-groups.mjs` (membrii grupurilor demo din Firestore). Se încarcă direct de pe images.unsplash.com. (Afișele evenimentelor de test vin acum din baza de date.)

- [ ] **Evenimentele din Firestore** (din `evenimente-timisoara-verificate.json`) sunt doar pentru **demo intern**. Înainte de o lansare publică trebuie acordul surselor (iaBilet, Zile și Nopți, OnEvent etc.) sau o sursă cu licență (ex. acord scris de la OMD Timișoara / Visit Timișoara).
- [ ] **Imaginile evenimentelor** sunt încărcate direct de pe site-urile organizatorilor (cu „Foto: …”). Pentru producție: acordul organizatorilor sau imagini proprii.

## De întărit (scanare 15 nov 2026, neurgente)

- [ ] **Reguli: propunerea de grup fără listă fixă de câmpuri** (`firestore.rules`, regula de creare a grupului): adaugă `keys().hasOnly([...])` și `tags.size() <= 30`, ca un cont rău-intenționat să nu poată umple un grup (~1 MB) sau crea grupuri la nesfârșit.
- [ ] **Intrarea / propunerea eșuează dacă `groupByEvent` arată spre un grup din care ai ieșit** (`groupsService.ts`, join și propose): `removeMember(previous)` doar dacă `previous.memberUids` te mai conține (ca în `firestoreLeave`).
- [ ] **Ștergerea contului întreruptă la ultimul pas** (`AuthContext.tsx`, `deleteAccount`): dacă `deleteCurrentUser()` eșuează, username-ul e deja eliberat; prinde eroarea și cere reîncercarea imediată (sau rezervă din nou username-ul).
- [x] ~~DM fără `maxLength`~~: câmpul are acum limită.

## Din auditul lui Stef (rămase)

- [ ] Afișele mari (1200×1200) în listă: `expo-image` / miniaturi, `FlatList`.
- [ ] Poza de profil descărcată din nou la fiecare schimbare a profilului (poza în alt document).
- [ ] Un singur store pentru „grupurile mele” (acum 6 abonări).
- [ ] Buton „Raportează” în chatul de grup (colecție `reports/` doar de scris).
- [ ] Linkuri de invitație https verificate în loc de `crewd://`.
- [ ] Limită de viteză pentru scrieri (mesaje, grupuri).
- [ ] Decizii de echipă: genul (îl folosim sau nu), reputație publică vs. privată, check-in pentru badge-uri, chatul după eveniment.

## Din scanarea din 3 dec 2026 (rămase)

- [ ] **Previzualizarea DM-urilor fără moderare** (`firestore.rules`, `dms/{pair}` → `lastText`): textul din lista de conversații poate fi scris direct, fără mesaj. De mutat scrierea lui în Cloud Function (după moderare) sau verificat în reguli că există mesajul nou în același batch.
- [ ] **„…” 60 de secunde în lista de DM-uri**: previzualizarea nu știe că moderarea a aprobat mesajul (`checked` e doar pe mesaj). Funcția ar trebui să marcheze și `dms/{pair}` (cere schimbare în reguli, `validLast` are listă fixă de câmpuri).
- [ ] **Cererile de prietenie refuzate se pot retrimite la nesfârșit** (fiecare deschide un popup). Un marcaj `declined` sau o pauză între cereri.
- [ ] **Chatul de grup încarcă doar ultimele 50 de mesaje**, fără „vezi mai vechi” (`chatService.ts`).
- [ ] **Ștergerea contului lasă conversația DM a celuilalt orfană** (`deleteMyDms` șterge documentul comun). De șters toată conversația din `cleanupDeletedUser`.
- [ ] **Card de eveniment în DM** pentru un eveniment care nu mai e în listă (peste 60 de zile): apare doar ora; de pus „Eveniment indisponibil”.
- [ ] **Scorurile tag-urilor nu sortează nimic**: `tagScores` se salvează, dar `scoreEvent` nu e folosit (evenimentele sunt sortate doar după dată). Fie le folosim la ordonare, fie nu le mai colectăm (și scoatem din politica de confidențialitate).
- [ ] **Acceptarea termenilor nu se salvează** (`SignUpScreen`): de pus `termsAcceptedAt` și versiunea în `users/{uid}`.
- [ ] **Raportează pe profilurile reale**: meniul ⋯ are doar Blochează (împreună cu colecția `reports/` de mai sus).
- [ ] **Pluralul în română** (`trPlural`): lipsește forma cu „de” de la 20 în sus („20 de prieteni”).
- [ ] **Locația refuzată rămâne refuzată până la repornire** (`useUserLocation.ts`): rezultatul `denied` / `error` se ține minte toată sesiunea.
- [ ] **„Alege un grup” la un eveniment care începe în mai puțin de ~30 de minute**: toate grupurile sunt închise și propunerea eșuează; de ascuns butonul.
- [ ] **`groupByEvent` nu se curăță** pentru evenimentele trecute: un abonament pentru fiecare grup din istoric.
- [ ] **`EventGroupsScreen` / `ProposeGroupScreen`** fără eveniment găsit: spinner la nesfârșit în loc de „nu a fost găsit”.
- [ ] **Harta montează markerii evenimentelor și când tab-ul nu e vizibil** (modul Evenimente din `FriendsMapScreen`).
- [ ] **Cod rămas**: `ScreenGlow` (nu desenează nimic, importat în 7 ecrane), `@react-navigation/bottom-tabs` folosit doar pentru tipuri.
