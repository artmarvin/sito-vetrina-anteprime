# Diagnosi del secondo scenario desktop · t_c8f0d5a8

**Esito: verificato sulla consegna originale, senza modifiche all’HTML.** Lo stop nasceva dal modo in cui `collaudo.mjs:97–102,247–250` emula Invio. Il focus arrivava al bottone, ma senza il carattere CR Brave non produceva il clic nativo necessario per attivarlo. La sonda corretta pilota lo stesso HTML, non forza il focus con JavaScript e non chiama `click()`.

## Evidenza sullo scenario isolato

Brave headless (CDP `Chrome/159.0.8154.107`), desktop 1440 × 1000 CSS px, Node v22.13.0. Profilo Brave nuovo per comando, `file://`, CDP su pipe senza porta, pagina offline e flag di limitazione della rete di fondo. Non è stato toccato il profilo personale. Ingresso locale → `#demo` nello stesso documento → due Tab.

| Prova | Prima di Invio | Comando e risultato |
|---|---|---|
| `desktop-isolato.ndjson`, exit 1 atteso | `stato-demo` focalizzato, vista statica, disco a 240 | CDP invia `keyDown` e `keyUp`, senza testo. Il bottone riceve i due eventi ma non `click`: focus su `stato-demo`, vista ancora statica. Nessun guasto iniettato. |
| `desktop-invio-cr.ndjson`, exit 0 | Stesso focus e stesso stato | CDP invia `keyDown` con `text:'\r'` e `unmodifiedText:'\r'`, poi `keyUp` senza testo. Il bottone riceve `keypress` e `click` nativo (`isTrusted`); demo attiva, focus visibile su `punto-centro`. |

Nella seconda prova, Freccia destra sposta disco e focus su `punto-destro` (`cx=360`). **Solo allora** la sonda sostituisce, in memoria nella singola pagina, il getter SVG `cx` con uno che lancia un errore. Freccia sinistra raggiunge il getter una volta. Il prototipo ripristina la vista statica (`cx=240`, disco visibile), nasconde i comandi e sposta il focus visibile su `avviso-demo`, nella viewport. Tab e Invio sul link in fondo raggiungono `#galleria` con focus su `h-galleria`; l’ingresso diretto in demo non aveva un link di origine. Il ripristino di titolo e posizione con un’origine nella galleria è la prova distinta già documentata nel rapporto v1. `desktop-invio-cr-recupero-statico.png` è la cattura CDP del recupero, verificata con `sips` (PNG 1440 × 1000).

Il `PASS 5` storico, da solo, **non** dimostra il secondo Invio sul bottone: controllava che la demo fosse statica dopo due pressioni, partendo da statica. Rimangono verificati Spazio per attivare ed Esc per disattivare nel giro precedente, oltre all’attivazione con Invio nella diagnosi. Non ho ripetuto l’intera suite né modificato il runner originario; un’eventuale integrazione della correzione nel runner spetta a Sidney.

## Rete: prova indipendente

`rete-indipendente.ndjson`, exit 0. Nelle otto viste a 1440 × 1000 e a 390 × 844, e su demo statica + galleria a 390 × 844 con JS disabilitato, CDP ha osservato un caricamento locale per ciascuna sessione di pagina (`1/1/1`; i cambi di frammento non ricaricano il documento). **Zero richieste esterne e zero errori di pagina** rilevati. Impronte dei blocchi inline CSP coincidenti con l’HTML consegnato. Il controllo riguarda il caricamento e la navigazione fra viste della pagina, non il traffico di sistema di Brave. Il mobile è emulato: nessun telefono reale o Safari/iOS provato.

## Riprodurre

Dalla sottocartella `diagnosi/`, con Node e Brave già installati:

```sh
node --check sonda.mjs
node sonda.mjs focus                 # exit 0, attivazione, guasto controllato e recupero
node sonda.mjs rete                  # exit 0, indipendente dal percorso tastiera
node sonda.mjs senza-testo           # exit 1 atteso, nessun click e nessun guasto indotto
node sonda.mjs focus altra-prova     # opzionale: nuovo NDJSON e nuova cattura, senza sovrascrivere
```

La prima consegna resta in `../consegna-locale.zip`: HTML autonomo, rapporto originale, runner e 11 catture desktop/mobile. `unzip -t` ha restituito exit 0; SHA-256 dei 15 file (HTML, runner, rapporto, ZIP e 11 PNG) uguali prima e dopo la diagnosi. Il rapporto qui presente integra e non riscrive l’esito storico. File soltanto sul Mac, nessun invio o pubblicazione. Esito tecnico locale, non un’accettazione editoriale.
