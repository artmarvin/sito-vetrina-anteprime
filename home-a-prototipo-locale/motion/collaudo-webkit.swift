// Banco locale, non una pagina del prototipo. Eseguire con swift dal workspace.
import AppKit
import WebKit

@main @MainActor struct Banco {
  static let cwd = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
  static let motion = cwd.appendingPathComponent("04_render/home-a-prototipo-locale/motion")
  static let assets = cwd.appendingPathComponent("04_render/home-direzione-statica/a-poppins-portfolio/.lavorazione")
  static let magick = "/opt/homebrew/bin/magick"
  enum Failure: Error { case check(String) }
  static func must(_ pass: Bool, _ message: String) throws { if !pass { throw Failure.check(message) }; print("OK \(message)") }
  static func inline(_ name: String, _ extra: [String] = []) throws -> String {
    let p = Process(), pipe = Pipe()
    p.executableURL = URL(fileURLWithPath: magick)
    p.arguments = [assets.appendingPathComponent(name).path] + extra + ["-resize", "850x850>", "-colorspace", "sRGB", "-strip", "png:-"]
    p.standardOutput = pipe
    try p.run()
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit()
    guard p.terminationStatus == 0, !data.isEmpty else { throw Failure.check(name) }
    return "data:image/png;base64,\(data.base64EncodedString())"
  }
  static func ready(_ web: WKWebView) async throws {
    for _ in 0..<120 {
      try await Task.sleep(for: .milliseconds(50))
      if (try? await web.evaluateJavaScript("document.readyState === 'complete' && typeof fixture === 'function'")) as? Bool == true { return }
    }
    throw Failure.check("documento pronto")
  }
  static func js(_ web: WKWebView, _ source: String) async throws -> Any? { try await web.evaluateJavaScript(source) }
  static func bool(_ web: WKWebView, _ source: String) async throws -> Bool { try await js(web, source) as? Bool == true }
  static func shot(_ web: WKWebView) async throws -> NSImage {
    let opts = WKSnapshotConfiguration()
    opts.rect = NSRect(x: 0, y: 0, width: 720, height: 224)
    opts.snapshotWidth = 720
    opts.afterScreenUpdates = true
    return try await web.takeSnapshot(configuration: opts)
  }
  static func png(_ image: NSImage) throws -> Data {
    guard let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data:tiff), let data = rep.representation(using: .png, properties: [:]) else { throw Failure.check("PNG") }
    return data
  }
  static func rgb(_ img: NSImage, _ x: Int, _ y: Int) throws -> [Int] {
    guard let tiff = img.tiffRepresentation, let bmp = NSBitmapImageRep(data:tiff), let c = bmp.colorAt(x:x*bmp.pixelsWide/720,y:y*bmp.pixelsHigh/224)?.usingColorSpace(.sRGB) else { throw Failure.check("pixel") }
    return [c.redComponent,c.greenComponent,c.blueComponent].map { Int(($0*255).rounded()) }
  }
  static func main() {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    Task { @MainActor in
      do { try await run() } catch { fputs("ERRORE \(error)\n", stderr); exit(1) }
      exit(0)
    }
    app.run()
  }
  @MainActor static func run() async throws {
    let app = NSApplication.shared
    let size = CGRect(x: 0, y: 0, width: 720, height: 480)
    let cfg = WKWebViewConfiguration()
    cfg.websiteDataStore = .nonPersistent()
    let web = WKWebView(frame:size,configuration:cfg)
    let win = NSWindow(contentRect:size, styleMask:[.borderless], backing:.buffered, defer:false)
    win.contentView = web
    win.makeKeyAndOrderFront(nil)
    app.activate()
    let css = try String(contentsOf:motion.appendingPathComponent("bande.css"), encoding:.utf8)
    let script = try String(contentsOf:motion.appendingPathComponent("bande.js"), encoding:.utf8)
    let src = try [inline("B&B interior 02.jpg"),inline("lokhen_ad.png"),inline("colorspaces-frame372.png"),inline("maggico-page5.png",["-crop","489x545+1530+391","+repage"])]
    let labels = ["01 Interno B&B","02 Lokhen","03 Colorspaces","04 Maggico"]
    let positions = ["36% 43%","49% 40%","78% 51%","53% 50%"]
    let cards = zip(src.indices,src).map { i,s in "<a href='#caso\(i)' style='--pos:\(positions[i])'><img src='\(s)' data-bande-visual alt=''><span>\(labels[i])</span></a>" }.joined()
    let style = "body{margin:0;color:#111;background:#f7f7f7;font:14px system-ui} [data-fascia]{display:grid;grid-template-columns:repeat(4,1fr);margin:0} a{color:inherit;text-decoration:none;min-width:0} a:focus-visible{outline:2px solid #111;outline-offset:-2px} img{display:block;width:100%;height:184px;object-fit:cover;object-position:var(--pos)} span{display:block;padding:11px 8px}"
    let html = """
      <!doctype html><meta charset=utf-8>
      <meta http-equiv=Content-Security-Policy content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
      <style>\(style)</style>
      <style>\(css)</style><script>\(script)</script>
      <template id='tpl'><section data-fascia>\(cards)</section></template>
      <script>
      const test = {};
      addEventListener('error', e => test.err = String(e.message || e.target?.tagName), true);
      async function fixture(key, how) {
        const root = document.importNode(tpl.content.firstElementChild, true);
        const imgs = [...root.querySelectorAll('img')];
        await Promise.all(imgs.map(img => img.decode()));
        document.querySelector('[data-fascia]')?.remove();
        if(how==='offscreen') root.style.marginTop='700px';
        if(how==='late' || how==='offscreen') document.body.append(root);
        const dispose = how==='off' ? ()=>{} : HomeABande.mount(root,{key});
        if(!root.isConnected) document.body.append(root);
        Object.assign(test,{root,imgs,dispose,link:root.children[2]});
        return imgs[0].getAnimations().length;
      }
      </script><body></body>
      """
    let request = URLRequest(url:URL(string:"http://127.0.0.1:39741/banco")!) // risposta simulata, nessun socket
    web.loadSimulatedRequest(request, responseHTML:html)
    try await ready(web)
    let base = try await web.callAsyncJavaScript("return await fixture('base','off')", arguments:[:], in:nil, contentWorld:.page)
    try must(base as? Int == 0, "fallback: nessuna animazione senza mount")
    try await Task.sleep(for:.milliseconds(140))
    let reference = try await shot(web)
    let nativeReduce = try await bool(web,"matchMedia('(prefers-reduced-motion: reduce)').matches")
    try must(!nativeReduce,"impostazione WebKit normale per la prova di moto")
    let mounted = try await web.callAsyncJavaScript("return await fixture('normale','detach')", arguments:[:], in:nil, contentWorld:.page)
    try must(try await bool(web,"!document.hidden"),"finestra WebKit visibile")
    try must(mounted as? Int == 1,"maschera armata prima di inserire la fascia")
    try must(try await bool(web,"test.imgs.length===4 && test.link.getAttribute('href')==='#caso2' && test.link.textContent.includes('Colorspaces')"),"link e testo presenti durante l’ingresso")
    try must(try await bool(web,"test.link.focus(); document.activeElement===test.link && document.elementFromPoint(440,50).closest('a')===test.link && document.elementFromPoint(440,205).closest('a')===test.link"),"focus e hit test immagine/didascalia durante l’ingresso")
    try await Task.sleep(for:.milliseconds(30))
    try must(try await bool(web,"sessionStorage.getItem('marta:bande:normale')==='1'"),"IntersectionObserver avvia e consuma il passaggio")
    try await Task.sleep(for:.milliseconds(460))
    try must(try await bool(web,"test.imgs.every(i=>i.getAnimations().length===0 && getComputedStyle(i).clipPath==='none')"),"dopo l’ingresso nessuna maschera residua")
    _ = try await js(web,"history.pushState(null,'','#caso2'); history.back(); void 0")
    try await Task.sleep(for:.milliseconds(100))
    try must(try await bool(web,"location.hash===''"),"back nella fixture")
    let returned = try await web.callAsyncJavaScript("return await fixture('normale','detach')", arguments:[:], in:nil, contentWorld:.page)
    try must(returned as? Int == 0,"nessun replay al rimontaggio dopo back")
    web.loadSimulatedRequest(request, responseHTML:html)
    try await ready(web)
    let revisited = try await web.callAsyncJavaScript("return await fixture('normale','detach')", arguments:[:], in:nil, contentWorld:.page)
    try must(revisited as? Int == 0,"nessun replay in nuovo documento nella stessa scheda")
    let late = try await web.callAsyncJavaScript("return await fixture('in-vista','late')", arguments:[:], in:nil, contentWorld:.page)
    try must(late as? Int == 0,"aggancio tardivo a fascia già visibile: statico senza ritorno a maschera")
    let reduced = try await web.callAsyncJavaScript("const mm=window.matchMedia; window.matchMedia=()=>({matches:true}); try { return await fixture('ridotto','detach'); } finally { window.matchMedia=mm; }",arguments:[:],in:nil,contentWorld:.page)
    try must(reduced as? Int == 0,"ramo JS prefers-reduced-motion (matchMedia simulato)")
    let unsupported = try await web.callAsyncJavaScript("const io=window.IntersectionObserver; window.IntersectionObserver=undefined; try { return await fixture('incompatibile','detach'); } finally { window.IntersectionObserver=io; }",arguments:[:],in:nil,contentWorld:.page)
    try must(unsupported as? Int == 0,"fallback statico senza IntersectionObserver")
    let off = try await web.callAsyncJavaScript("return await fixture('offscreen','offscreen')",arguments:[:],in:nil,contentWorld:.page)
    try must(off as? Int == 1,"fascia sotto piega: armata ma in attesa")
    try must(try await bool(web,"sessionStorage.getItem('marta:bande:offscreen')===null && test.imgs[0].getAnimations()[0].currentTime===0"),"non parte prima della comparsa")
    _ = try await js(web,"scrollTo(0,700); void 0")
    try await Task.sleep(for:.milliseconds(130))
    try must(try await bool(web,"sessionStorage.getItem('marta:bande:offscreen')==='1' && test.imgs[0].getAnimations()[0].currentTime>0"),"parte entrando nel viewport senza listener di scroll")
    _ = try await js(web,"test.dispose(); scrollTo(0,0); void 0")
    try must(try await bool(web,"test.imgs.every(i=>getComputedStyle(i).clipPath==='none')"),"cleanup interrompe e restituisce il visual intero")
    // Cattura gli stessi keyframe WAAPI, messi in pausa e cercati in modo deterministico.
    let samples = [0,55,120,240,340]
    let _ = try await web.callAsyncJavaScript("await fixture('fotogrammi','detach'); const keyframes=test.imgs.map(i=>i.getAnimations()[0].effect.getKeyframes()); test.dispose(); window.take=test.imgs.map((i,n)=>{const a=i.animate(keyframes[n],{duration:340,fill:'both'}); a.pause(); a.currentTime=0; return a;}); return take.length",arguments:[:],in:nil,contentWorld:.page)
    var images: [NSImage] = []
    for time in samples {
      _ = try await js(web,"take.forEach(a=>a.currentTime=\(time)); void 0")
      try await Task.sleep(for:.milliseconds(60))
      images.append(try await shot(web))
    }
    let l = try rgb(images[0],14,13), r = try rgb(images[0],162,13)
    let l2 = try rgb(images[0],14,47), r2 = try rgb(images[0],162,47)
    let q = try rgb(reference,14,13), q2 = try rgb(reference,162,47), bg = try rgb(reference,710,220)
    print("Pixel (sx/dx) L1 \(l) / \(r); L2 \(l2) / \(r2); attesi \(q) / \(bg); \(bg) / \(q2)")
    try must(l == q && r == bg && l2 == bg && r2 == q2,"pixel: alternanza sinistra/destra nei primi due livelli")
    try must(try png(images.last!) == png(reference),"ultimo fotogramma identico al fallback statico (PNG)")
    try must(try await bool(web,"!test.err && performance.getEntriesByType('resource').every(e=>e.name.startsWith('data:'))"),"nessun errore JavaScript e solo risorse inline locali")
    let noJS = "<!doctype html><meta charset=utf-8><meta http-equiv=Content-Security-Policy content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'\"><style>\(style)\n\(css)</style><section data-fascia>\(cards)</section>"
    web.loadSimulatedRequest(URLRequest(url:request.url!.appendingPathComponent("statico")), responseHTML:noJS)
    var staticReady = false
    for _ in 0..<120 {
      try await Task.sleep(for:.milliseconds(50))
      if (try? await bool(web,"location.pathname.endsWith('/statico') && typeof HomeABande==='undefined' && document.images.length===4 && [...document.images].every(i=>i.complete&&i.naturalWidth&&getComputedStyle(i).clipPath==='none')")) == true { staticReady = true; break }
    }
    try must(staticReady,"documento HTML/CSS senza script: quattro immagini intere")
    let staticShot = try await shot(web)
    try must(try png(staticShot) == png(reference), "anche il documento senza script restituisce gli stessi pixel")
    let captions = ["000 ms   /   Presa", "055 ms   /   Apertura", "120 ms   /   Incrocio", "240 ms   /   Chiusura bande", "340 ms   /   Immagine intera", "STATICO   /   Senza JavaScript"]
    let sheet = NSImage(size:NSSize(width:1472,height:798),flipped:false) { rect in
      NSColor(white:0.97,alpha:1).setFill(); rect.fill()
      let style: [NSAttributedString.Key:Any] = [.font:NSFont.monospacedSystemFont(ofSize:16,weight:.medium),.foregroundColor:NSColor(white:0.07,alpha:1)]
      for (i,image) in (images+[reference]).enumerated() {
        let x = CGFloat(10+(i%2)*732), y = CGFloat(10+(2-i/2)*262)
        (captions[i] as NSString).draw(at:NSPoint(x:x,y:y+230),withAttributes:style)
        image.draw(in:NSRect(x:x,y:y,width:720,height:224))
      }
      return true
    }
    try png(sheet).write(to:motion.appendingPathComponent("strip-bande.png"), options:.atomic)
    print("OK strip-bande.png — 1472×798 pt, 5 fotogrammi + statico")
  }
}
