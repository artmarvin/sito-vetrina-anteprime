# Home A · Bande alternate

**Per Cora.** Componente visivo, non una seconda Home né il raccordo con la scheda. Due letture possibili: far scorrere i pixel darebbe un effetto di disturbo ma sposterebbe HAL e le giunte; qui scorrono **solo i bordi della maschera**, sei bande orizzontali da lati alterni in 340 ms. I quattro lavori partono insieme; il quadro inizia già parzialmente leggibile e non si richiude. Nessun filtro, RGB split, opacità, trasformazione o loop. Lo sfondo che affiora è quello della fascia: usa bianco o grigio neutro quasi bianco; mantieni UI, didascalie e focus neri nel prototipo.

## Integrazione

1. Carica `motion/bande.css` e `motion/bande.js` come file locali (script classico, anche `defer`, prima della chiamata). Il solo runtime pesa 4.421 byte non compressi in totale.
2. Metti `data-bande-visual` sui quattro `<img>` reali, **non** sui link. Le immagini devono avere ingombro, crop e posizione definiti dal layout; se usi un ritaglio diagonale, applicalo a un wrapper del media e non all’`img`. Mantieni link, testo, badge e outline fuori da quel wrapper e sempre fruibili. Non usare il PNG di prova come asset.
3. Monta la fascia una volta sola. Se statica e sotto la piega, passane il nodo già nel DOM; se la inserisce il router e può stare in vista al primo paint, monta il nodo **prima** dell’inserimento, nella stessa operazione. Non ritardare la Home o i link per attendere un `decode()`. Se il nodo è già visibile al montaggio o gli still non sono pronti alla prima intersezione, viene scelta la resa statica per evitare un salto da intero a ritagliato.

```js
// fascia: nodo contenitore, nel DOM sotto piega oppure appena creato dal router.
const terminaIngresso = window.HomeABande?.mount(fascia);
// Se fascia è scollegata, inseriscila ora, senza attese.
// Quando il router lascia Home, annulla eventuali maschere prima del raccordo:
terminaIngresso?.(); // solo in uscita, non subito dopo mount
```

La stessa chiave predefinita vale per i ritorni nella scheda: l’effetto è consumato alla prima comparsa della **fascia**, non un reveal separato per scheda. `sessionStorage` evita il replay per la sessione della scheda; se non è accessibile il componente non parte. Stato iniziale statico senza script, API non disponibili o moto ridotto. Nessun handler per tocco, click, tastiera o scroll. La navigazione, il ripristino di focus/posizione e la transizione verso la scheda restano a Cora. Se il raccordo parte mentre la maschera è attiva, chiamare il cleanup prima che il router catturi il visual: il link non deve aspettare.

## Riscontro locale

[`strip-bande.png`](strip-bande.png) (1472 × 798) campiona a **0, 55, 120, 240 e 340 ms** i keyframe effettivi nel motore WebKit, più lo stato statico. I quattro still locali di A sono Interno B&B, Lokhen, Colorspaces (`n=372`) e il pannello Maggico; il banco usa riquadri rettangolari e ritagli analoghi, non la geometria finale di Greta. Riaperta la striscia: il rosso di HAL dà già un riferimento al primo campione; didascalie ferme e senza interferenze; le aree scoperte aumentano senza spostare i soggetti. Il render finale e il documento senza script restituiscono lo stesso PNG del riferimento statico; sui primi due livelli sono stati verificati campioni visibili e coperti a lati opposti.

Il banco ha esercitato anche avvio al viewport da sotto la piega, rimozione della maschera al termine e cleanup esplicito, presenza di link/testo, hit test e focus programmatico, back/remount e nuovo documento (nessun replay), incompatibilità simulata e ramo JS moto ridotto (`matchMedia` simulato). Nessun errore JS rilevato o richiesta esterna nella fixture con CSP chiusa e risposta WebKit in memoria. Sorgente di collaudo facoltativo, non da includere nel sito:

```sh
m=04_render/home-a-prototipo-locale/motion
mkdir -p "$m/.collaudo"
swiftc -parse-as-library "$m/collaudo-webkit.swift" -o "$m/.collaudo/banco-webkit"
"$m/.collaudo/banco-webkit"
```

**Da verificare sul prototipo di Cora:** integrazione a 390 px con la giunta diagonale, preferenza nativa di sistema, `file://` e altri motori, primo tap/click/Invio e back reale con URL, focus e posizione. La striscia non è una misura del frame rate o della fluidità su telefono. `registro-kanban-t-d1908160.json` usa i quattro campi del registro operativo precedente; sintassi JSON verificata. `docs/registro-agenti.md` non è presente nel workspace, quindi nessuna validazione con il registro centrale né acquisizione.
