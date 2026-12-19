import AVFoundation
import AudioToolbox
import Combine
import SwiftUI
import WebKit

struct Classic: UIViewRepresentable {
  let page: String
  @EnvironmentObject var session: Session
  func makeCoordinator() -> Bridge { Bridge(session) }
  func makeUIView(context: Context) -> WKWebView {
    let config = WKWebViewConfiguration()
    config.allowsInlineMediaPlayback = true
    let scripts = config.userContentController
    scripts.add(context.coordinator, name: "stage")
    scripts.addUserScript(
      WKUserScript(
        source: "window.stageClip=\(isClip)", injectionTime: .atDocumentStart,
        forMainFrameOnly: false))
    let view = WKWebView(frame: .zero, configuration: config)
    view.navigationDelegate = context.coordinator
    view.uiDelegate = context.coordinator
    view.scrollView.contentInsetAdjustmentBehavior = .never
    view.isOpaque = false
    view.backgroundColor = .black
    context.coordinator.attach(view)
    let root = Bridge.root
    view.loadFileURL(root.appendingPathComponent(page + ".html"), allowingReadAccessTo: root)
    return view
  }
  func updateUIView(_ view: WKWebView, context: Context) {}
  static func dismantleUIView(_ view: WKWebView, coordinator: Bridge) {
    view.configuration.userContentController.removeScriptMessageHandler(forName: "stage")
    view.stopLoading()
    coordinator.torch(false)
  }
}
@MainActor final class Bridge: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler
{
  static let root = Bundle.main.bundleURL.appendingPathComponent("Web", isDirectory: true)
  let session: Session
  weak var web: WKWebView?
  var tokens = Set<AnyCancellable>()
  init(_ session: Session) { self.session = session }
  func attach(_ view: WKWebView) {
    web = view
    session.events.sink { [weak self] in self?.emit("packet", $0) }.store(in: &tokens)
    session.$connected.sink { [weak self] in self?.emit("connected", $0) }.store(in: &tokens)
    session.$volumeDown.dropFirst().sink { [weak self] _ in self?.emit("volume", ["button": "down"])
    }.store(in: &tokens)
    session.$volumeUp.dropFirst().sink { [weak self] _ in self?.emit("volume", ["button": "up"]) }
      .store(in: &tokens)
  }
  func emit(_ event: String, _ data: Any) {
    web?.callAsyncJavaScript(
      "return await window.stageEvent?.(event,data)", arguments: ["event": event, "data": data],
      in: nil, in: .page, completionHandler: nil)
  }
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    emit("connected", session.connected)
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url else { return decisionHandler(.cancel) }
    if (url.isFileURL && url.standardizedFileURL.path.hasPrefix(Self.root.path + "/"))
      || url.absoluteString == "about:blank"
    {
      return decisionHandler(.allow)
    }
    decisionHandler(.cancel)
    if action.sourceFrame.isMainFrame && !isClip
      && !["javascript", "data", "file", "blob"].contains(url.scheme ?? "")
    {
      UIApplication.shared.open(url)
    }
  }
  func torch(_ on: Bool) {
    guard let camera = AVCaptureDevice.default(for: .video), camera.hasTorch else { return }
    do {
      try camera.lockForConfiguration()
      defer { camera.unlockForConfiguration() }
      camera.torchMode = on ? .on : .off
    } catch {}
  }
  func userContentController(
    _ controller: WKUserContentController, didReceive message: WKScriptMessage
  ) {
    guard let url = message.frameInfo.request.url, url.isFileURL,
      url.standardizedFileURL.path.hasPrefix(Self.root.path + "/"),
      let dict = message.body as? [String: Any], let command = dict["command"] as? String
    else { return }
    switch command {
    case "packet":
      if let packet = dict["value"] as? [String: Any] { session.send("classic", packet) }
    case "tap": UIImpactFeedbackGenerator(style: .light).impactOccurred()
    case "buzz": AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
    case "torch": torch(dict["value"] as? Bool ?? false)
    case "share":
      if let text = dict["value"] as? String {
        present(UIActivityViewController(activityItems: [text], applicationActivities: nil))
      }
    default: break
    }
  }
  func present(_ controller: UIViewController) {
    var top = web?.window?.rootViewController
    while let next = top?.presentedViewController { top = next }
    top?.present(controller, animated: true)
  }
  func webView(
    _ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void
  ) {
    let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
    alert.addAction(
      UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
    alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
    present(alert)
  }
  func webView(
    _ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void
  ) {
    let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
    alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
    present(alert)
  }
}
