"""Lezioni scritte dei 16 short «Cos'è?» di Coding Canvas.

Fonti: ID, data e durata da canali/coding-canvas/01_rilievo/trascrizioni-shorts/meta.tsv;
contenuto dalle trascrizioni dei short (vault, «Trascrizioni dei Reel cos'è X»); le
precisazioni riprendono le correzioni di «Reel pubblicati - verifica» (Vera, 8/12/2026).
Gli sketch in sketch/<slug>.js sono minimi e didattici, scritti per il prototipo:
non sono il codice mostrato nei video.
"""

LEZIONI = [
    dict(
        slug='perlin-noise', id='ND7KFz0HNhg', data='2026-01-28', durata=60,
        titolo="Cos'è il Perlin noise?", tema='Perlin noise',
        idea=[
            "Se muovi un oggetto con <code>random()</code>, a ogni fotogramma ricevi un numero che non sa niente del precedente: il movimento salta e sembra nervoso.",
            "Ken Perlin, negli anni Ottanta, ha proposto un rumore diverso: valori che cambiano poco alla volta. Ingressi vicini danno uscite vicine, e l'occhio legge il risultato come qualcosa di naturale: colline, nuvole, un tremolio morbido.",
        ],
        passi=[
            "Al posto di un numero casuale, chiedi a <code>noise(t)</code> il valore nel punto <code>t</code>.",
            "Fai avanzare <code>t</code> di poco a ogni passo: più il passo è piccolo, più la curva è liscia.",
            "Usa <code>map()</code> per portare il risultato, che sta fra 0 e 1, nell'intervallo che ti serve.",
        ],
        precisazione="Nel video dico che il random del computer «non esiste in natura». Il caso in natura esiste eccome: il punto è che i numeri casuali saltano senza continuità, mentre il Perlin noise ce l'ha.",
        prova="Cambia l'incremento di <code>t</code> da 0.02 a 0.2 e guarda la curva verde avvicinarsi a quella rosa. Poi usa <code>noise()</code> per muovere un cerchio sullo schermo.",
    ),
    dict(
        slug='game-of-life', id='z-02M7mqBIs', data='2026-02-06', durata=47,
        titolo="Cos'è il Game of Life?", tema='Game of Life',
        idea=[
            "Il Game of Life di John Conway non è un videogioco: non ha obiettivi né punteggi. È una griglia di celle accese o spente che si aggiorna da sola, una generazione dopo l'altra.",
            "Nessuno dice al sistema che cosa deve diventare. Eppure, da regole così piccole, emergono forme che stanno ferme, oscillano o attraversano la griglia.",
        ],
        passi=[
            "Per ogni cella conta quante delle 8 vicine sono accese.",
            "Una cella spenta si accende se ha esattamente 3 vicine accese.",
            "Una cella accesa resta accesa con 2 o 3 vicine; altrimenti si spegne.",
            "Calcola la generazione nuova su una copia della griglia, così tutte le celle cambiano nello stesso istante.",
        ],
        precisazione=None,
        prova="Al posto della partenza casuale, accendi a mano cinque celle a forma di «glider» e seguilo mentre attraversa la griglia.",
    ),
    dict(
        slug='boids', id='qMUJljeTQ3I', data='2026-02-13', durata=61,
        titolo='Cosa sono i boids?', tema='Boids',
        idea=[
            "Animare a mano migliaia di uccelli è impossibile. Nel 1986 Craig Reynolds ha rovesciato il problema: invece di animare lo stormo, ha programmato le regole del singolo individuo. «Boid» viene da <em>bird</em>.",
            "Ogni boid guarda solo i vicini e segue tre regole. Senza un capo né un percorso, il gruppo si muove come un organismo unico.",
        ],
        passi=[
            "<strong>Separazione</strong>: allontanati da chi ti sta troppo vicino.",
            "<strong>Allineamento</strong>: vai nella direzione media dei vicini.",
            "<strong>Coesione</strong>: spostati verso il centro dei vicini.",
            "Somma le tre spinte alla velocità, con un limite a ciascuna, poi muovi il boid.",
        ],
        precisazione="Nel video cito le armate del Signore degli Anelli: le folle di quei film sono state animate con Massive, un software diverso, non con l'algoritmo dei boids.",
        prova="Raddoppia la forza della coesione e dimezza la separazione: lo stormo si compatta. Poi fai il contrario.",
    ),
    dict(
        slug='voronoi', id='Xp_T48kcWMo', data='2026-02-26', durata=54,
        titolo="Cos'è il diagramma di Voronoi?", tema='Voronoi',
        idea=[
            "Spargi dei punti su un foglio e chiediti, per ogni posizione, quale punto è il più vicino. I confini fra le risposte dividono il foglio in celle irregolari: è il diagramma di Voronoi.",
            "Le celle ricordano molte trame naturali, e infatti il Voronoi è un buon modello per descriverne alcune. Si usa anche per le zone di consegna o per trovare l'ospedale più vicino, almeno in linea d'aria.",
        ],
        passi=[
            "Scegli alcuni semi a caso.",
            "Per ogni pixel, o per ogni quadratino, calcola la distanza da tutti i semi.",
            "Colora il pixel come il seme più vicino. Per confrontare basta il quadrato della distanza, senza radice.",
        ],
        precisazione="Nel video dico che bolle, crepe e cellule «si formano così». Non è la causa: si formano per tensione superficiale, sforzi meccanici e crescita. Il Voronoi è un modello che a volte le descrive bene. E libellula, fango e giraffa si somigliano, ma non hanno «lo stesso identico» schema.",
        prova="Clicca sul disegno per aggiungere semi. Poi prova a sostituire la distanza normale con <code>abs(dx) + abs(dy)</code> e guarda come cambiano le celle.",
    ),
    dict(
        slug='delaunay', id='7CVFViuKAlY', data='2026-03-03', durata=72,
        titolo="Cos'è la triangolazione di Delaunay?", tema='Delaunay',
        idea=[
            "Unire dei punti con dei triangoli sembra facile, ma senza una regola si ottengono triangoli lunghi e sottili, che nelle mesh danno errori e strappi.",
            "Boris Delaunay, nel 1934, ha dato la regola: un triangolo va bene se il cerchio che passa per i suoi tre vertici non contiene altri punti. Fra tutte le triangolazioni possibili, questa evita il più possibile gli angoli stretti.",
        ],
        passi=[
            "Prendi tre punti e calcola il centro e il raggio del loro cerchio circoscritto.",
            "Controlla che nessun altro punto cada dentro il cerchio.",
            "Se il cerchio è vuoto, il triangolo fa parte della triangolazione.",
            "Ripeti per tutte le terne. È lento ma chiaro; gli algoritmi veri, come Bowyer-Watson, sono molto più rapidi.",
        ],
        precisazione="Nel video dico che la triangolazione «è nata in cima a una montagna». Delaunay era davvero un alpinista, ma l'idea nasce dalla geometria dei cristalli.",
        prova="Disegna anche i cerchi dei triangoli trovati, con trasparenza: vedrai che nessuno contiene altri punti.",
    ),
    dict(
        slug='hilbert', id='3s4hihy7cKo', data='2026-03-06', durata=79,
        titolo="Cos'è la curva di Hilbert?", tema='Curva di Hilbert',
        idea=[
            "Una linea può passare da tutte le caselle di una griglia senza mai incrociarsi. La curva di Hilbert, descritta nel 1891, lo fa in un modo particolare: copia e ruota una forma a U a ogni livello.",
            "Passo dopo passo il disegno si avvicina a coprire tutto il quadrato. Due punti vicini lungo la curva sono sempre vicini anche nel piano: per questo serve a ordinare dati nello spazio, come fa la libreria S2 di Google per le mappe.",
        ],
        passi=[
            "Dividi il quadrato in quattro e unisci i centri con una U.",
            "Al livello successivo metti una copia della U in ogni quadrante e ruota le due in basso.",
            "Collega le copie e ripeti.",
            "Nel codice, la funzione <code>d2xy</code> converte il numero del passo nella casella corrispondente.",
        ],
        precisazione="Alcune frasi del video vanno corrette. Snake si può finire anche con un semplice zig-zag. La curva «finale» passa più volte da alcuni punti: solo i passi della costruzione non si incrociano. Le antenne a curva di Hilbert sono piccole, non più potenti. E lo schermo del telefono si disegna riga per riga, non lungo una curva.",
        prova="Porta <code>order</code> a 3 e a 6. Poi colora ogni segmento con il suo indice, usando <code>map(d, 0, n*n, 0, 255)</code>.",
    ),
    dict(
        slug='space-filling-curves', id='qTuFYde2lvk', data='2026-03-11', durata=82,
        titolo='Cosa sono le space filling curves?', tema='Space filling curves',
        idea=[
            "Nel 1877 Georg Cantor dimostrò che un segmento ha tanti punti quanti un quadrato. Poco dopo Peano (1890) e Hilbert (1891) trovarono curve che riempiono davvero una superficie.",
            "A che cosa servono? Trasformano una griglia in una lista ordinata. Ogni curva lo fa in modo diverso: la curva Z, o di Morton, è semplicissima da calcolare, ma ogni tanto salta lontano.",
        ],
        passi=[
            "Numera le caselle con un solo indice <code>d</code>.",
            "Per la curva Z, intreccia i bit: quelli pari di <code>d</code> danno <code>x</code>, quelli dispari <code>y</code>.",
            "Collega le caselle in ordine e cerca i salti, segnati in rosa.",
        ],
        precisazione="Nel video dico che «ciò che è vicino nello spazio resta vicino sulla curva». È il contrario: con Hilbert, due punti vicini sulla curva sono sempre vicini nello spazio, mentre due celle accanto possono finire lontane nella lista. Il DNA non ha «rubato» il trucco: nel 2009 si è notato che, a certe scale, il suo ripiegamento somiglia a una curva di questo tipo. E il «lo vedo, ma non ci credo» di Cantor è in una lettera a Dedekind, non ai colleghi.",
        prova="Conta i passi rosa per <code>order</code> uguale a 2, 3 e 4. Poi confronta con la curva di Hilbert della lezione precedente, che non ne ha.",
    ),
    dict(
        slug='poisson-disk', id='y12A0YI0kwc', data='2026-03-16', durata=71,
        titolo="Cos'è il Poisson disk sampling?", tema='Poisson disk',
        idea=[
            "Punti messi a caso formano grumi e vuoti: è il <em>white noise</em>. Spesso vogliamo una distribuzione che sembri casuale ma senza punti troppo vicini.",
            "Il Poisson disk sampling ha una sola regola: ogni nuovo punto deve stare almeno a una distanza minima da tutti gli altri. Il risultato, il <em>blue noise</em>, si usa per distribuire vegetazione nei videogiochi o peli sui modelli 3D.",
        ],
        passi=[
            "Proponi un punto candidato.",
            "Se è più vicino della distanza minima a un punto già accettato, scartalo.",
            "Altrimenti tienilo, e continua finché i tentativi non riescono più a entrare.",
            "La versione del video, di Robert Bridson (2007), genera i candidati intorno ai punti esistenti ed è molto più veloce.",
        ],
        precisazione="Il Poisson disk imita l'aspetto di un bosco, ma non spiega come crescono gli alberi. Lo stesso schema è stato misurato nei coni della retina; per le squame dei pesci non ho una fonte.",
        prova="Clicca per rigenerare. Poi porta <code>minDist</code> a 30 e conta quanti punti restano a destra.",
    ),
    dict(
        slug='growth-algorithms', id='_aelV7SecnQ', data='2026-03-20', durata=59,
        titolo="Cosa sono i growth algorithms e l'emergenza?", tema='Growth algorithms',
        idea=[
            "Molte forme che si ramificano non seguono un disegno prestabilito, ma poche regole di crescita ripetute molte volte. Quando da regole semplici nasce una struttura complessa, si parla di emergenza.",
            "Lo sketch usa la DLA, <em>diffusion-limited aggregation</em>: particelle che vagano a caso e si fermano appena toccano la struttura. Nessuna conosce la forma finale.",
        ],
        passi=[
            "Metti un seme al centro della griglia.",
            "Fai partire una particella da un punto a caso e muovila di un passo alla volta.",
            "Se tocca la struttura si ferma e ne diventa parte; altrimenti continua a vagare.",
        ],
        precisazione="Vene, rami e fulmini si ramificano tutti, ma per cause diverse: dire che «seguono gli stessi principi» è troppo.",
        prova="Fai partire le particelle solo dal bordo della griglia invece che da un punto qualsiasi: i rami diventano più lunghi.",
    ),
    dict(
        slug='l-system', id='6bRwDpq5G2I', data='2026-03-26', durata=111,
        titolo="Cos'è un L-system?", tema='L-system',
        idea=[
            "Nel 1968 il biologo Aristid Lindenmayer ha descritto la crescita delle piante con una grammatica: una stringa di simboli che, a ogni passaggio, si riscrive secondo delle regole.",
            "Poi si dà un significato ai simboli: <code>F</code> vuol dire «avanti disegnando», <code>+</code> e <code>-</code> girare, le parentesi quadre ricordare e ritrovare una posizione. Una regola corta produce un ramo; quattro riscritture, una pianta.",
        ],
        passi=[
            "Parti dall'assioma <code>F</code>.",
            "A ogni giro sostituisci ogni <code>F</code> con <code>F[+F]F[-F]F</code>.",
            "Leggi la stringa finale con una «tartaruga»: <code>push()</code> e <code>pop()</code> fanno da parentesi.",
        ],
        precisazione="Nel video dico che ogni punta del broccolo romano è «la copia esatta» dell'intero: in natura le parti somigliano all'insieme solo per pochi livelli. E gli L-system sono un modo per generare forme, non la prova che l'universo sia scritto in una grammatica.",
        prova="Cambia l'angolo da 25.7 a 20 gradi, oppure la regola in <code>FF+[+F-F-F]-[-F+F+F]</code>.",
    ),
    dict(
        slug='reaction-diffusion', id='DJe2HzPZqmM', data='2026-04-02', durata=84,
        titolo="Cos'è la reaction-diffusion?", tema='Reaction-diffusion',
        idea=[
            "Nel 1952 Alan Turing propose che macchie e strisce potessero nascere da due sostanze che reagiscono fra loro e si diffondono a velocità diverse.",
            "Lo sketch usa il modello di Gray-Scott: A si diffonde ed è alimentata; B consuma A e viene rimossa. Cambiando di poco i due parametri, <code>feed</code> e <code>kill</code>, si passa da macchie a labirinti.",
        ],
        passi=[
            "Riempi la griglia di A e metti un quadratino di B al centro.",
            "A ogni passo ciascuna sostanza si diffonde: il laplaciano confronta ogni cella con le vicine.",
            "Dove A incontra due unità di B, si trasforma in B; aggiungi A con <code>feed</code> e togli B con <code>kill</code>.",
        ],
        precisazione="Nel video dico che ripartendo da zero non si ottiene mai lo stesso risultato. Il modello invece è deterministico: lo sketch non usa numeri casuali e, se lo riavvii, disegna sempre lo stesso pattern. Cambia solo se cambi la partenza. Inoltre le prove sperimentali più forti riguardano i pesci, non zebre e leopardi.",
        prova="Prova <code>feed = 0.0367</code> e <code>kill = 0.0649</code>: compaiono macchie che si dividono.",
    ),
    dict(
        slug='flow-field', id='2IsxX-KXKT4', data='2026-04-07', durata=74,
        titolo="Cos'è un flow field?", tema='Flow field',
        idea=[
            "Un flow field assegna una direzione a ogni punto del piano, come una mappa di bussole. Le particelle non decidono dove andare: in ogni punto seguono la direzione che trovano.",
            "Se le direzioni cambiano con continuità, per esempio prendendole dal Perlin noise, le scie disegnano correnti morbide.",
        ],
        passi=[
            "Per ogni posizione calcola un angolo con <code>noise(x, y)</code>.",
            "Sposta la particella di un passo in quella direzione e disegna una linea sottile.",
            "Quando una particella esce dal riquadro, falla ripartire da un punto a caso.",
        ],
        precisazione="Nel video ci sono due paragoni da prendere con cautela. Van Gogh non ha disegnato «il primo flow field»: i vortici della <em>Notte stellata</em> somigliano alla turbolenza, ma non sono un calcolo. E la materia dopo il Big Bang si è aggregata per gravità.",
        prova="Moltiplica l'angolo per 4 invece che per 2, oppure cambia la scala del rumore da 0.005 a 0.02.",
    ),
    dict(
        slug='erosion', id='jv3jGta4fwI', data='2026-04-10', durata=87,
        titolo='Procedural terrain erosion', tema='Erosione',
        idea=[
            "Un terreno generato al computer sembra finto finché non porta i segni del tempo. L'erosione procedurale simula l'acqua che scorre e lascia la sua traccia.",
            "Ogni goccia scende dove il terreno è più basso. Dove è ripido corre e porta via materiale; dove rallenta lo deposita. La forma finale non viene scolpita: è una conseguenza delle regole.",
        ],
        passi=[
            "Fai cadere una goccia in un punto a caso del profilo.",
            "Spostala verso il vicino più basso e calcola quanto materiale può trasportare in base alla pendenza.",
            "Se ne trasporta meno di quanto potrebbe, scava; se ne trasporta di più, deposita.",
            "Quando si ferma in una buca, lascia lì tutto il materiale rimasto.",
        ],
        precisazione=None,
        prova="Raddoppia il numero di gocce per fotogramma, poi cambia il fattore della capacità da 0.5 a 1: le valli si fanno più profonde.",
    ),
    dict(
        slug='frattale', id='S5pZ0Z5PBU8', data='2026-04-18', durata=68,
        titolo="Cos'è un frattale?", tema='Frattali',
        idea=[
            "Coste, nuvole e montagne non sono cerchi o coni. Benoît Mandelbrot propose di descriverle con forme i cui dettagli somigliano all'insieme a scale diverse. La parola «frattale» la coniò nel 1975.",
            "La curva di Koch è uno dei frattali matematici più semplici: a ogni livello ogni segmento diventa quattro segmenti lunghi un terzo. Qui la copia è esatta, perché la regola è sempre la stessa.",
        ],
        passi=[
            "Dividi il segmento in tre parti uguali.",
            "Sul terzo centrale costruisci la punta di un triangolo equilatero.",
            "Ripeti la stessa regola su ciascuno dei quattro segmenti nuovi.",
        ],
        precisazione="Correggo alcune frasi. Nei frattali naturali i dettagli somigliano all'insieme solo per qualche livello: non sono «copie esatte». I frattali sono un linguaggio utile per descrivere forme irregolari, non «il codice sorgente dell'universo». Mandelbrot era all'IBM dal 1958 e negli anni Sessanta studiò il rumore delle linee telefoniche. La superficie interna dei polmoni è di circa 130 m²: circa due terzi di un campo da tennis da singolo.",
        prova="Parti da un triangolo e chiama <code>koch</code> sui tre lati: ottieni il fiocco di neve di Koch.",
    ),
    dict(
        slug='markov-chain', id='JX6_yw9QpCA', data='2026-06-30', durata=89,
        titolo="Cos'è una catena di Markov?", tema='Catene di Markov',
        idea=[
            "In una catena di Markov il passo successivo dipende solo dallo stato attuale, non da come ci si è arrivati. Andrej Markov la introdusse nel 1906.",
            "Lo sketch simula il tempo: da «sole», «nuvole» o «pioggia» si passa al giorno dopo con probabilità fisse. Dopo molti giorni le percentuali smettono di cambiare: con questa tabella si avvicinano al 46% di sole, al 31% di nuvole e al 23% di pioggia.",
        ],
        passi=[
            "Scrivi la tabella delle probabilità di passaggio: ogni riga somma a 1.",
            "Estrai un numero fra 0 e 1 e scorri la riga dello stato di oggi fino a superarlo.",
            "Lo stato trovato diventa il nuovo «oggi»; ripeti e conta.",
        ],
        precisazione="Lo studio di Markov sull'<em>Evgenij Onegin</em> di Puškin è del 1913, sette anni dopo le prime catene. La catena è un modello, non una regola di vita. E le «sette mescolate» valgono per il mescolamento all'americana, a ventaglio: con altri metodi ne servono molte di più.",
        prova="Cambia la riga della pioggia in <code>[0.1, 0.3, 0.6]</code> e guarda come si spostano le percentuali.",
    ),
    dict(
        slug='lorenz-attractor', id='3Fe_olBzfmM', data='2026-07-07', durata=99,
        titolo="Cos'è l'attrattore di Lorenz?", tema='Attrattore di Lorenz',
        idea=[
            "Nel 1961 il meteorologo Edward Lorenz ripeté una simulazione arrotondando un numero da sei a tre decimali, e il risultato cambiò completamente: una minima differenza iniziale cresce fino a cambiare tutto.",
            "Nel 1963 Lorenz pubblicò un modello con tre equazioni. Le sue traiettorie non si ripetono mai, ma restano dentro una forma a due ali: il sistema è imprevedibile nel dettaglio, ma non esce mai dai suoi confini.",
        ],
        passi=[
            "Parti da un punto (x, y, z) e calcola le tre derivate con σ = 10, ρ = 28, β = 8/3.",
            "Avanza di un passo piccolo <code>dt</code> (metodo di Eulero) e ripeti.",
            "Fai partire una seconda traiettoria a un decimillesimo di distanza e guarda quando si separa.",
        ],
        precisazione="Nel video dico che la teoria del caos «non serve a prevedere il meteo»: è falso, le previsioni a <em>ensemble</em> nascono proprio da qui. La forma a farfalla viene dal modello del 1963, non dal calcolo del 1961. E gli usi a Wall Street o per prevenire gli infarti non li ho trovati confermati.",
        prova="Disegna x contro y invece di x contro z, oppure riduci la differenza iniziale a 0.0000001.",
    ),
]

assert len(LEZIONI) == 16 and len({l['slug'] for l in LEZIONI}) == 16
