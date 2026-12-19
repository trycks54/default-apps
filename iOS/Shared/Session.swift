import AVFoundation
import Combine
import CryptoKit
import SwiftUI

#if CLIP
  let isClip = true
#else
  let isClip = false
#endif

struct ClipLock: Codable, Equatable {
  let salt: String
  let digest: Data
  init(_ code: String) {
    let id = UUID().uuidString
    salt = id
    digest = Data(SHA256.hash(data: Data((id + code).utf8)))
  }
  func matches(_ code: String) -> Bool {
    Data(SHA256.hash(data: Data((salt + code).utf8))) == digest
  }
}

struct Plan: Codable, Equatable {
  var lock: ClipLock?
  var total = ""
  var useDate = false
  var format = "dMhmm"
  var offset = 60
  var volume = true
  var zodiac = 2
  var labels = Array(repeating: "", count: 10)
  var laps = ""
  var delay = 3
  var seconds = false
  var preset = ""
  var presets = [String: String]()
  var phone = ""
  var real = false
  var grid = false
}

@MainActor final class Session: ObservableObject {
  @Published var plan =
    (try? JSONDecoder().decode(
      Plan.self, from: UserDefaults.standard.data(forKey: "plan") ?? Data())) ?? Plan()
  {
    didSet {
      UserDefaults.standard.set(try? JSONEncoder().encode(plan), forKey: "plan")
      if !isClip { syncPlan() }
    }
  }
  @Published var sessionKey = isClip ? "" : UUID().uuidString
  @Published var connected = false
  @Published var sharing = false { didSet { if !sharing && isClip { send("live", "") } } }
  @Published var live = ""
  @Published var pauses = [String]()
  @Published var trigger = 0
  @Published var returnToLauncher = 0
  @Published var status = "Offline"
  @Published var history = UserDefaults.standard.stringArray(forKey: "history") ?? [] {
    didSet { UserDefaults.standard.set(history, forKey: "history") }
  }
  @Published var routines = UserDefaults.standard.stringArray(forKey: "routines") ?? [] {
    didSet { UserDefaults.standard.set(routines, forKey: "routines") }
  }
  @Published var volumeDown = 0
  @Published var volumeUp = 0
  private var observation: NSKeyValueObservation?
  private var socket: URLSessionWebSocketTask?
  private var key: SymmetricKey?
  private var pause: Task<Void, Never>?
  let events = PassthroughSubject<[String: Any], Never>()
  init() {
    let audio = AVAudioSession.sharedInstance()
    try? audio.setCategory(.ambient)
    try? audio.setActive(true)
    observation = audio.observe(\.outputVolume, options: [.old, .new]) { [weak self] _, change in
      guard let old = change.oldValue, let new = change.newValue, old != new else { return }
      Task { @MainActor in if new < old { self?.volumeDown += 1 } else { self?.volumeUp += 1 } }
    }
  }
  func record(_ text: String) {
    routines.insert(Date().formatted() + "\n" + text, at: 0)
    if isClip && sharing { send("routine", text) }
  }
  func report(_ text: String) { if sharing && isClip { send("live", text) } }
  func syncPlan() {
    guard !isClip, connected else { return }
    var copy = plan
    // Never transfer the operator's real phone destination.
    copy.phone = ""
    copy.real = false
    if let data = try? JSONEncoder().encode(copy) { send("plan", data.base64EncodedString()) }
  }
  func disconnect() {
    socket?.cancel(with: .normalClosure, reason: nil)
    socket = nil
    key = nil
    connected = false
    sharing = false
    status = "Offline"
    live = ""
    pauses = []
    pause?.cancel()
  }
  func join(_ endpoint: String, _ token: String) {
    disconnect()
    guard var url = URLComponents(string: endpoint), url.scheme == "wss", url.host != nil,
      url.user == nil, url.password == nil, let uuid = UUID(uuidString: token)
    else {
      status = "Enter a WSS URL and session key"
      return
    }
    let bytes = Data(uuid.uuidString.utf8)
    key = SymmetricKey(data: Data(SHA256.hash(data: bytes)))
    url.queryItems = [
      URLQueryItem(
        name: "room",
        value: SHA256.hash(data: Data("room".utf8) + bytes).map { String(format: "%02x", $0) }
          .joined()), URLQueryItem(name: "role", value: isClip ? "clip" : "host"),
    ]
    guard let address = url.url else { return }
    let task = URLSession.shared.webSocketTask(with: address)
    task.maximumMessageSize = 262144
    socket = task
    status = "Connecting…"
    task.resume()
    Task {
      do {
        while socket === task {
          let msg = try await task.receive()
          guard socket === task, let key else { return }
          switch msg {
          case .string("ready"): send("hello", "", handshake: true)
          case .string("waiting"):
            connected = false
            sharing = false
            status = "Waiting for peer"
            pause?.cancel()
            live = ""
          case .data(let data):
            let clear = try AES.GCM.open(AES.GCM.SealedBox(combined: data), using: key)
            if let event = try JSONSerialization.jsonObject(with: clear) as? [String: Any] {
              receive(event)
            }
          default: break
          }
        }
      } catch {
        if socket === task {
          disconnect()
          status = "Disconnected. Rejoin to retry."
        }
      }
    }
  }
  func send(_ type: String, _ value: Any, handshake: Bool = false) {
    guard connected || handshake, let socket, let key,
      let data = try? JSONSerialization.data(withJSONObject: [
        "type": type, "value": value, "clip": isClip,
      ]), let box = try? AES.GCM.seal(data, using: key).combined
    else { return }
    socket.send(.data(box)) { _ in }
  }
  func receive(_ event: [String: Any]) {
    guard let role = event["clip"] as? Bool, role != isClip, let type = event["type"] as? String
    else { return }
    let text = event["value"] as? String ?? ""
    if type == "hello" {
      connected = true
      status = "Connected"
      syncPlan()
      return
    }
    guard connected else { return }
    switch type {
    case "plan" where isClip:
      if let data = Data(base64Encoded: text),
        let p = try? JSONDecoder().decode(Plan.self, from: data), p.labels.count == 10
      {
        plan = p
      }
    case "live" where !isClip:
      live = text
      pause?.cancel()
      if text.hasPrefix("Notes\n"), text.count > 6 {
        pause = Task {
          try? await Task.sleep(for: .seconds(3))
          if !Task.isCancelled { pauses.insert(String(text.dropFirst(6)), at: 0) }
        }
      }
    case "routine" where !isClip: record(text)
    case "return" where isClip && sharing:
      sharing = false
      returnToLauncher += 1
    case "trigger" where isClip && sharing: trigger += 1
    case "ack" where !isClip: UINotificationFeedbackGenerator().notificationOccurred(.success)
    case "classic": if let packet = event["value"] as? [String: Any] { events.send(packet) }
    default: break
    }
  }
}
