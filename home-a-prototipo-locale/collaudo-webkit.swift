// Smoke supplementare con il WebKit di macOS, nessun accesso di lettura oltre index.html.
import AppKit
import WebKit

@MainActor final class Osservatore: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  var errori: [String] = []
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    errori.append(String(describing: message.body))
  }
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
               decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    let locale = action.request.url?.isFileURL == true
    if !locale { errori.append("Navigazione non file") }
    decisionHandler(locale ? .allow : .cancel)
  }
}

@main @MainActor struct Collaudo {
  struct Fallimento: Error { let prova: String }
  static func js(_ web: WKWebView, _ code: String) async throws -> Any? {
    try await web.evaluateJavaScript(code)
  }
  static func check(_ web: WKWebView, _ condition: String, _ name: String) async throws {
    for _ in 0..<90 {
      if (try? await js(web, condition)) as? Bool == true { print("OK \(name)"); return }
      try await Task.sleep(for:.milliseconds(25))
    }
    throw Fallimento(prova:name)
  }
  static func main() {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    Task { @MainActor in
      do {
        let local = URL(fileURLWithPath:CommandLine.arguments[1]).standardizedFileURL
        for width in [1280,390] { try await run(app, local, width) }
      } catch { fputs("ERRORE \(error)\n",stderr); exit(1) }
      exit(0)
    }
    app.run()
  }
  static func run(_ app: NSApplication, _ local: URL, _ width: Int) async throws {
    let cfg = WKWebViewConfiguration()
    cfg.websiteDataStore = .nonPersistent()
    let cc = cfg.userContentController
    let observer = Osservatore()
    cc.add(observer,name:"collaudo")
    cc.addUserScript(WKUserScript(source:"""
      window.addEventListener('error', event => webkit.messageHandlers.collaudo.postMessage(event.message || 'risorsa'));
      window.addEventListener('unhandledrejection', () => webkit.messageHandlers.collaudo.postMessage('promise'));
      window.addEventListener('securitypolicyviolation', event => webkit.messageHandlers.collaudo.postMessage(event.violatedDirective));
      const logError=console.error;
      console.error=(...args)=>{webkit.messageHandlers.collaudo.postMessage('console.error'); logError.apply(console,args)};
      window.testIntro=0;
      const play=Animation.prototype.play;
      Animation.prototype.play=function(...args){if(this.effect?.target?.matches('img[data-bande-visual]')) testIntro++; return play.apply(this,args)};
      """,injectionTime:.atDocumentStart,forMainFrameOnly:true))
    let bounds = NSRect(x:0,y:0,width:width,height:844)
    let web = WKWebView(frame:bounds,configuration:cfg)
    web.navigationDelegate = observer
    let window = NSWindow(contentRect:bounds,styleMask:[.borderless],backing:.buffered,defer:false)
    window.contentView = web
    window.makeKeyAndOrderFront(nil)
    app.activate()
    defer { window.orderOut(nil) }
    web.loadFileURL(local,allowingReadAccessTo:local)
    try await check(web,"document.readyState==='complete' && document.fonts.check('700 36px Poppins') && document.querySelectorAll('.fascia img').length===4", "WebKit \(width) file:// HTML e font pronti")
    try await check(web,"""
      (()=>{const s=document.querySelector('.sviluppo').getBoundingClientRect(), l=document.querySelector('.fascia').getBoundingClientRect();
      return innerWidth===\(width)&&document.documentElement.scrollWidth===\(width)&&s.top>=0&&s.bottom<=innerHeight&&s.bottom<l.top&&[...document.querySelectorAll('.fascia img')].every(i=>i.naturalWidth>0)})()
      ""","Sviluppo web prima della fascia in viewport, no overflow")
    guard let y = try await js(web,"document.querySelector('#apri-colorspaces').scrollIntoView({block:'center'}); scrollY") as? NSNumber, y.doubleValue > 0 else { throw Fallimento(prova:"scroll operativo") }
    try await Task.sleep(for:.milliseconds(420))
    let play = try await js(web,"window.testIntro") as? NSNumber
    let compat = try await js(web,"""
      JSON.stringify({moto:document.documentElement.hasAttribute('data-motion'),ridotto:matchMedia('(prefers-reduced-motion: reduce)').matches,
      clip:CSS.supports('clip-path','polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%)'),hidden:document.hidden,
      storage:(()=>{try{return typeof sessionStorage.length==='number'}catch{return false}})()})
      """) as? String
    print("WebKit capacità: \(compat ?? "non rilevate")")
    _ = try await js(web,"document.querySelector('#apri-colorspaces').click()")
    let caseNow = "location.hash==='#colorspaces' && document.activeElement.id==='titolo-colorspaces' && document.querySelector('#home').getClientRects().length===0"
    let homeAgain = "location.hash==='' && document.activeElement.id==='apri-colorspaces' && scrollY===\(y)"
    try await check(web,caseNow,"attivazione DOM apre la voce e porta focus al titolo")
    guard web.canGoBack, web.goBack() != nil else { throw Fallimento(prova:"goBack WKWebView") }
    try await check(web,homeAgain,"goBack ripristina il focus e y=\(y)")
    _ = try await js(web,"document.querySelector('#apri-colorspaces').click(); document.querySelector('#indietro').click()")
    try await check(web,homeAgain,"Indietro esplicito immediato ripristina la Home")
    let replay = try await js(web,"window.testIntro") as? NSNumber
    guard play == replay, observer.errori.isEmpty else { throw Fallimento(prova:"replay o console \(observer.errori)") }
    print("OK WebKit \(width): ingressi \(play?.intValue ?? -1) → \(replay?.intValue ?? -1), console senza errori")
  }
}
