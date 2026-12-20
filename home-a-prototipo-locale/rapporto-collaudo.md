# Home A → Colorspaces → Home — consegna tecnica

**17 dicembre 2026 · Prototipo locale, non sito.** Apri [`index.html`](index.html) nella preview HTML (oppure scegli “Apri nel browser” sul file locale). È un unico documento da 1.148.760 byte: Poppins nei quattro pesi, immagini, CSS e JavaScript sono incorporati. Nessun server, lettore video, endpoint, upload o servizio esterno. SHA-256: `f220e87e3c4aadf345a7802303c2f6b1d7461b12f2ed000b89fa78142ca06bb7`.

## Percorso da provare

1. In Home, trova **Sviluppo web** sopra **Lavori selezionati**. «Vedi i lavori» porta a `#lavori` senza preselezionare. Scorri fino a **03 Colorspaces**. Interno B&B, Lokhen e Maggico sono esposti come lavori fuori perimetro, senza link finti.
2. Apri **Colorspaces** con un clic, un tocco oppure Tab e Invio. L’URL diventa `index.html#colorspaces`. Titolo e «Indietro ai lavori» sono subito nella nuova vista; il fermo `n=372` passa dal ritaglio alla testata larga in 280 ms. Il raccordo non intercetta l’input. È l’unica transizione di navigazione; il rientro è netto.
3. Prova **Indietro del browser** mentre il raccordo è ancora in corso, poi riapri e prova **Indietro ai lavori**. Si torna alla precedente voce di cronologia (anche `#lavori` se era l’origine), allo stesso scroll e con focus sul link Colorspaces. Le sei bande alternate da 340 ms di Marta partono alla prima comparsa della fascia, quando gli still sono pronti, e non si ripetono al ritorno. Da un URL aperto direttamente sulla scheda, il comando porta alla voce in Home anziché uscire dal prototipo.
4. Con movimento ridotto o API del moto non disponibili: quattro immagini intere e cambio netto. Se la preview disattiva JavaScript, i link a frammenti restano utilizzabili e le immagini sono intere; in quel ramo non è promesso il ripristino esatto di posizione e focus.

UI `#101010` su `#f8f8f8` con CTA bianco su nero e focus nero. I colori sono solo nei visual; il fermo Colorspaces e il pannello Maggico sono incorporati senza perdita, le altre due anteprime sono WebP da originali locali. L’impaginato riprende firma, ruolo, servizio, fascia a giunte diagonali, didascalie e accessi secondari della tavola. A 390 px i quattro lavori hanno pari spazio in due righe. Le facce Poppins sono convertite in WOFF2 senza cambiare peso o nome; attribuzione e licenza sono nel CSS incorporato e in [`poppins-ofl.txt`](poppins-ofl.txt).

## Risultati osservati

Brave 159.1.101.66 (Chromium `159.0.8154.107`) su macOS 27.3, headless con profilo nuovo, DevTools su pipe e rete della pagina in modalità offline. Quote CSS misurate a scroll iniziale; posizione di rientro misurata sul percorso iniziato con il visual centrato nella viewport.

| Prova | Desktop 1440 × 1000 | 390 × 844 con touch emulato |
| --- | --- | --- |
| «Sviluppo web» / inizio fascia | y 412–456 / 514 px | y 273–317 / 397 px |
| Larghezza effettiva documento | 1440 px, nessun overflow | 390 px, nessun overflow |
| Font, fascia, palette | 4 facce Poppins caricate, 4 still, 1 link di progetto; CTA nera e colori UI neutri | Stessi controlli superati |
| Primo gesto | Clic sul visual: route, titolo e scroll a 0 nella scheda subito, stesso still | Primo tap CDP sul visual: stesso esito |
| Indietro subito / Avanti / ritorno esplicito | Raccordo in corso prima di Indietro; rientro a y=376 e focus sul 03, anche dopo Avanti | Raccordo in corso prima di Indietro; rientro a y=429 e focus sul 03, anche dopo Avanti |
| Invio sul link | Apre al primo Invio; ritorno con focus e y=376 | Apre al primo Invio emulato; ritorno con focus e y=429 |
| Bande al rientro | 4 avvii (uno per still) → 4, nessun replay | 4 → 4, nessun replay |

- Durante il raccordo titolo e Indietro stanno sopra il visual in transito; la prova di sovrapposizione è fallita prima della correzione e passata dopo. «Vedi i lavori» non preseleziona: prova desktop da `#lavori` con rientro su quel frammento, focus sul 03 e y=462.
- A 390 px la preferenza `prefers-reduced-motion: reduce` è stata impostata tramite emulazione media del browser, non simulando `matchMedia` via JS. Il ramo incompatibile è stato provato togliendo WAAPI. In entrambi: quattro immagini `contain`, zero avvii di bande/raccordo, apertura netta e ritorno con posizione e focus. Provati anche ingresso diretto sulla scheda e navigazione senza JS.
- **Sei sessioni Brave**: zero richieste della pagina a URL esterni e zero errori di console. Il browser ha caricato soltanto lo stesso file e risorse `data:`. CSP con hash di CSS e JS e senza autorizzazioni per rete o form.
- Smoke supplementare nel **WKWebView di macOS**, lettura limitata a `index.html`, a 1280 × 844 e 390 × 844: servizio visibile, larghezza senza overflow, ingresso in scheda tramite attivazione DOM, `goBack()` e comando esplicito, focus e scroll ripristinati (y=404 / y=430), nessun errore raccolto. Ultimo giro: bande 4→4 in entrambi. In un giro precedente WebKit non ha avviato le bande su alcune aperture iniziali; la fascia si è mostrata statica senza bloccare la navigazione. La mancata partenza non è un replay.
- Impronte SHA-256 della tavola Greta, della decisione, delle quattro fonti visive e di `motion/bande.css` e `motion/bande.js` invariate tra inizio e fine. Nessuna modifica al sito, alle bozze o agli originali; nessun commit, push o pubblicazione.

## Evidenze e riproduzione

- Desktop: [Home](home-desktop.png), [fascia](home-desktop-fascia.png), [scheda intera](colorspaces-desktop.png) (1440 × 1157, cattura dell’intera vista dal browser a 1440 × 1000).
- 390 px: [prima schermata](home-390-primo-schermo.png), [fascia](home-390-fascia.png), [scheda](colorspaces-390.png), tutte 390 × 844.
- [Gesto Home → Colorspaces → Home](fotogramma-si-apre.mp4): 2,40 s, H.264, 1120 × 778, senza audio, da 22 fotogrammi reali del compositore CDP. Codifica e decodifica verificate con FFmpeg. Il file documenta il gesto e non misura la fluidità o la latenza su telefono.

Dalla cartella del progetto, per il banco Brave:

```sh
d=04_render/home-a-prototipo-locale
node "$d/collaudo.mjs"             # flussi, assert e PNG
node "$d/collaudo.mjs" --cattura   # anche JPEG e tempi ffconcat in .collaudo/run-…/frames
```

Il banco termina Brave e non apre porte. `python3 -IB "$d/compila.py"` rigenera l’HTML a partire dai sorgenti UI (`home.sorgente.html`, `navigazione.js`), dal componente di Marta intatto, dalle immagini già locali e dai quattro TTF di sistema (sul Mac richiede Pillow, FontTools e Brotli). Non è necessario rigenerare per aprire il prototipo. Per lo smoke WebKit, compilare `collaudo-webkit.swift` con `swiftc -parse-as-library` in `.collaudo` e passare al binario il percorso assoluto di `index.html`. I profili, i binari e i grezzi sotto `.collaudo/` non servono alla preview.

## Da verificare da Sidney

Telefono fisico e preview effettiva del destinatario non provati; il touch è emulato in Brave, non esercitato tramite input fisico. Lo smoke WebKit è un contenitore locale con attivazione DOM, non Safari/iOS, e non replica l’hosting della preview. Non provati preferenza di sistema su dispositivo, Firefox, lettori di schermo o resa soggettiva del gesto su telefono. Gli altri casi, la riproduzione video e una valutazione editoriale o di pubblicabilità restano fuori perimetro.
