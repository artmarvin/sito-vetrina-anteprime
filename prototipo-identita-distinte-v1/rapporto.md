# Sito vetrina · Prototipo identità distinte v1

**Esito parziale.** `index.html` si apre da solo via `file://` ed è navigabile. Il giro finale ha superato otto verifiche e si è fermato due volte nello stesso punto della nona. Come richiesto, stop: nessun terzo tentativo e nessuna nuova variante. La consegna non è un via libera editoriale o alla pubblicazione.

## Aprire la prova

Aprire `index.html` in un browser moderno, senza server. L’apertura senza frammento mostra **Giovanni Nuzzi**, raccordo locale, non un rifacimento della Home. Da lì si accede alle due aree; gli ingressi diretti sono `index.html#coding` e `index.html#galleria`. La scheda dimostrativa si può aprire anche con `index.html#demo`.

- **Coding Canvas** (`index.html:146–209`): mint su scuro, tipografia di sistema con mono per logotipo provvisorio, etichette e comandi. «Inizia qui» apre una prova guidata, non una lezione ufficiale. Lo slider cambia raggio, diametro e segmento raffigurato; gli esercizi autonomi hanno una destinazione distinta e nessun filtro falso.
- **Art Marvin** (`index.html:211–286`): carta, verde e serif, due sale con riproduzioni intere alternate. Il titolo apre la relativa scheda; il loop è dichiarato non assegnato, senza riproduzione. «Soglia di luce» è fuori catalogo anche in accesso diretto. La scheda mostra subito la statica; attivare e tornare all’anteprima sono stati dello stesso comando. La galleria si raggiunge con «Tutte le opere», non con il comando che ripristina la statica.
- **Orientamento**: nelle pagine di ingresso il gruppo «Aree» segue l’ordine del brief, Giovanni Nuzzi → Art Marvin → Coding Canvas, con l’area corrente dichiarata. La prova è dichiarata solo in italiano, senza un’azione EN finta. Le forme sono SVG di prova, con segnaposto espliciti. Nessuna tavola, fonte, font, logo o opera originale incorporata. Il segno `[ ]` non sostituisce il logo approvato. Le tre tavole sono state confermate con `sips` (960×1200, 960×1584, 960×1216) e usate come riferimento tramite la nota di Greta e i rilievi documentati in Cora R2 (P1–P5), Cora R1 e Carla R1. Qui non è stata ripetuta l’ispezione visiva delle tavole.

## Riprodurre il collaudo

Dalla cartella di questa prova, con Node 22 e Brave già installati:

```sh
node --check collaudo.mjs
node collaudo.mjs
# Catture in una nuova directory di prova, senza sovrascrivere quelle consegnate:
node collaudo.mjs tutto altre-catture
# Impronte dei blocchi inline, se si decide di modificare l’HTML:
node collaudo.mjs --impronte
```

Il runner usa un profilo effimero distinto in `.collaudo/`, Brave headless e CDP su pipe (nessuna porta di debug e nessun server avviato). La pagina è in modalità offline; i flag di lancio limitano la rete di fondo del browser, senza disattivare la sua sandbox interna. Il test di rete riguarda le richieste della pagina, non è un audit di sistema del processo Brave. La CSP autorizza solo i due blocchi inline con le rispettive impronte. Non è stato installato nulla.

### Evidenza del giro finale

Brave 159.1.101.66 (`Chrome/159.0.8154.107` su CDP), Node v22.13.0. Desktop 1440×1000 CSS px; 1440×680 per forzare lo scorrimento della scheda nel test di ritorno. Mobile **emulato** 390×844, DPR 1 con input touch; non è un telefono reale.

| Esito | Riscontro |
|---|---|
| PASS 1–2 | Da Giovanni al raggio con Tab/Invio: freccia 40 → 42, testo e disegno coerenti. Verificati anche destinazione Esercizi senza comandi finti, ritorno a Giovanni e ordine delle aree. |
| PASS 3–4 | Dalla seconda sala, scorrimento effettivo della scheda di 150 px. Sia il link in fondo sia Indietro via cronologia CDP hanno riportato la galleria a 817 px, con focus visibile sul titolo «Campo circolare» e tolleranza 1 px. Gli SVG inline non implicano asset lenti da scaricare. |
| PASS 5 | Ingresso diretto alla demo, Spazio per attivare, freccia per scegliere, Esc e comando esplicito per disattivare; ritorno diretto alla galleria senza origine. |
| PASS 6 | Tap CDP su CTA, slider, demo, attivazione, punto e ritorno. Ogni bersaglio toccato era almeno 44×44 CSS px. Lo swipe iniziato sul punto ha fatto scorrere la pagina. Con moto ridotto, disco alla nuova coordinata e durata CSS `0s`. |
| PASS 7 | Nessun overflow orizzontale nelle otto viste a 1440 e 390 CSS px (`scrollWidth === innerWidth`). |
| PASS 8 | Senza JavaScript: anteprima della demo, avviso e «Tutte le opere» disponibili; comando di attivazione nascosto. |
| STOP 9 | Entrambe le esecuzioni estese si sono fermate sulla verifica `#controllo-demo.contains(document.activeElement)` subito dopo l’Invio del secondo scenario desktop. Non sono arrivate all’iniezione dell’errore SVG: non è verificato il recupero del focus in caso di guasto a interazione avviata. La causa dell’arresto non è accertata. Exit 1. |
| Rete | Il giro base, prima del serraggio CSP, ha osservato **0 richieste esterne e 0 errori** della pagina (`2/2/1` caricamenti locali desktop/mobile/fallback). Nel giro finale l’asserzione sulle impronte CSP è passata all’avvio, ma l’asserzione CDP conclusiva sulle richieste non è stata raggiunta. |

### Catture e limiti

`catture/` contiene 11 PNG acquisiti dal browser prima dello stop: 5 desktop a 1440×1000 e 6 mobile emulato a 390×844. `magick identify` ha confermato formato leggibile e dimensioni; non è stata fatta una revisione visiva nativa. Serie `01` Coding Canvas, `02` esercizio, `03` galleria, `04` demo statica, `05` demo attiva; solo mobile `06` mostra il fallback con JavaScript disabilitato. Non provati telefono reale, Safari/iOS, tecnologie assistive o i contenuti originali. Nessun accesso al sito esistente in scrittura, nessuna pubblicazione o caricamento esterno.

Per la ripresa: Sidney decide se autorizzare la diagnosi mirata del secondo scenario desktop. Isolare quella prova in un target Chromium nuovo e osservare separatamente il comando, lo stato della demo e il focus prima di introdurre il guasto; riutilizzare i file esistenti, senza duplicare la scheda. Solo dopo il pass ripetere l’asserzione CDP finale sulle richieste.
