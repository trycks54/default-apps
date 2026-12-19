import AVFoundation
import CryptoKit
import PhotosUI
import SwiftUI

@main struct StageApp: App {
  @StateObject var session = Session()
  var body: some Scene {
    WindowGroup {
      Launcher().environmentObject(session).preferredColorScheme(.dark).onAppear {
        UIApplication.shared.isIdleTimerDisabled = true
      }
    }
  }
}
enum Tool: String, CaseIterable, Identifiable {
  case notes = "Notes"
  case calculator = "Calculator"
  case phone = "Phone"
  case camera = "Camera"
  case clock = "Clock"
  case sven = "Sven Camera"
  case classic = "Classic"
  case remote = "Black Screen"
  var id: String { rawValue }
  var icon: String {
    switch self {
    case .notes: "note.text"
    case .calculator: "plus.forwardslash.minus"
    case .phone: "phone.fill"
    case .camera: "camera.fill"
    case .clock: "clock.fill"
    case .sven: "camera.aperture"
    case .classic: "square.grid.2x2.fill"
    case .remote: "rectangle.inset.filled"
    }
  }
  var color: Color {
    switch self {
    case .notes: .yellow
    case .calculator: .orange
    case .phone: .green
    case .clock: .white
    case .camera: .gray
    case .sven: .purple
    default: .blue
    }
  }
}
struct Launcher: View {
  @EnvironmentObject var s: Session
  @State var selected: Tool?
  @AppStorage("ordering") var ordering = ""
  var tools: [Tool] {
    let saved = ordering.components(separatedBy: "|").compactMap(Tool.init(rawValue:))
    return (saved + Tool.allCases.filter { !saved.contains($0) }).filter {
      !isClip || $0 != .remote
    }
  }

  @State var setup = false
  @AppStorage("returning") var returning = false
  @State var initialized = false
  @State var flashlight = false
  @State var lit = false
  @State var prompt = false
  @State var pass = ""
  @State var invalid = false
  func unlock() {
    torch(false)
    flashlight = false
    UIImpactFeedbackGenerator().impactOccurred()
  }
  @Environment(\.scenePhase) var scene
  var body: some View {
    NavigationStack {
      if flashlight {
        ZStack(alignment: .bottomTrailing) {
          Color.black.ignoresSafeArea()
          Button {
            torch(!lit)
          } label: {
            Image(systemName: lit ? "flashlight.on.fill" : "flashlight.off.fill").font(
              .system(size: 88)
            ).frame(width: 168, height: 240).background(
              lit ? Color.white : Color.secondary.opacity(0.25), in: Capsule()
            ).foregroundStyle(lit ? .black : .white)
          }.frame(maxWidth: .infinity, maxHeight: .infinity)
          Color.clear.frame(width: 115, height: 115).contentShape(Rectangle()).onLongPressGesture(
            minimumDuration: 1
          ) {
            if s.plan.lock == nil { unlock() } else { prompt = true }
          }.accessibilityLabel("Hold for apps")
        }
      } else {
        List {
          Section {
            ForEach(tools, id: \.id) { t in
              Button {
                selected = t
              } label: {
                HStack(spacing: 14) {
                  Image(systemName: t.icon).font(.title2).foregroundStyle(t.color).frame(
                    width: 42, height: 42
                  ).background(.black, in: RoundedRectangle(cornerRadius: 11))
                  Text(t.rawValue).font(.headline)
                  Spacer()
                  Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                }
              }.tint(.white)
            }
            .onMove { from, to in
              var updated = tools
              updated.move(fromOffsets: from, toOffset: to)
              ordering = updated.map(\.rawValue).joined(separator: "|")
            }.moveDisabled(isClip)
          } footer: {
            Text(
              "Classic includes the original layouts, advanced settings and gestures. It keeps separate local data."
            )
          }
          Section {
            Button {
              setup = true
            } label: {
              Label(s.status, systemImage: "link").foregroundStyle(s.connected ? .green : .blue)
            }
            if isClip && s.connected {
              Toggle("Share entries and allow remote controls", isOn: $s.sharing)
              Text(
                "Shares calculator routines, new notes and dialed digits with the paired operator until stopped. They can trigger the calculator or return to the picker."
              ).font(.footnote)
            }
          }
        }.navigationTitle(isClip ? "Apps" : "Stage").toolbar {
          if !isClip { EditButton() }
          Button {
            setup = true
          } label: {
            Image(systemName: isClip ? "link" : "gearshape")
          }
        }
      }
    }.alert("Stage", isPresented: $prompt) {
      SecureField("App Clip passcode", text: $pass)
      Button("Cancel", role: .cancel) { pass = "" }
      Button("Unlock") {
        if let lock = s.plan.lock, lock.matches(pass) { unlock() } else { invalid = true }
        pass = ""
      }
    }.alert("Incorrect passcode", isPresented: $invalid) {
      Button("Retry") { prompt = true }
      Button("Cancel", role: .cancel) {}
    }
    .sheet(isPresented: $setup) { Settings() }
    .fullScreenCover(item: $selected) { t in
      ZStack(alignment: .topTrailing) {
        Group {
          switch t {
          case .notes: Notes()
          case .calculator: Calculator()
          case .phone: Phone()
          case .clock: Clock()
          case .camera: Camera()
          case .remote: Receiver()
          case .classic, .sven: Classic(page: t == .sven ? "camera-clip" : "index")
          }
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
        if s.sharing && t != .classic && t != .sven {
          Button("Live · Stop") { s.sharing = false }.font(.caption.bold()).buttonStyle(
            .borderedProminent
          ).tint(.red).frame(maxWidth: .infinity)
        }
        if t == .classic || t == .sven {
          Button {
            selected = nil
          } label: {
            Image(systemName: "xmark.circle.fill").font(.title2)
          }.padding(6).foregroundStyle(.white).background(.black.opacity(0.5), in: Circle())
            .padding(.trailing, 4).accessibilityLabel("Close Classic")
        }
      }
    }.onAppear {
      if isClip {
        guard !initialized else { return }
        initialized = true
        flashlight = returning
        returning = true
      }
    }
    .onChange(of: s.returnToLauncher) { selected = nil }
    .onChange(of: scene) { _, phase in
      if phase == .background {
        torch(false)
        s.disconnect()
        if isClip {
          selected = nil
          setup = false
          flashlight = true
        }
      }
    }
  }
  func torch(_ on: Bool) {
    guard let camera = AVCaptureDevice.default(for: .video), camera.hasTorch else { return }
    do {
      try camera.lockForConfiguration()
      defer { camera.unlockForConfiguration() }
      camera.torchMode = on ? .on : .off
      lit = on
    } catch { lit = false }
  }
}
struct Settings: View {
  @EnvironmentObject var s: Session
  @Environment(\.dismiss) var dismiss
  @AppStorage("relay") var relay = ""

  @State var name = ""
  @State var pass = ""
  var body: some View {
    NavigationStack {
      Form {
        Section("Pair devices") {
          TextField("wss://relay.example.com", text: $relay).textInputAutocapitalization(.never)
            .autocorrectionDisabled()
          TextField("Session key", text: $s.sessionKey, axis: .vertical).autocorrectionDisabled()
            .textInputAutocapitalization(.never)
          if !isClip {
            if !s.connected {
              Button("New key") {
                s.disconnect()
                s.sessionKey = UUID().uuidString
              }
            }
            ShareLink(item: s.sessionKey) {
              Label("Share session key", systemImage: "square.and.arrow.up")
            }
          }
          Button(s.connected ? "Disconnect" : "Connect") {
            if s.connected { s.disconnect() } else { s.join(relay, s.sessionKey) }
          }
          Text(s.status).foregroundStyle(.secondary)
        }
        if !isClip {
          Section("App Clip reactivation") {
            SecureField("New passcode", text: $pass)
            Button("Set passcode") {
              s.plan.lock = ClipLock(pass)
              pass = ""
            }.disabled(pass.isEmpty)
            if s.plan.lock != nil {
              Button("Remove passcode", role: .destructive) {
                s.plan.lock = nil
                pass = ""
              }
            }
            Text("Changes apply while paired. This protects the launcher only.")
          }
          Section("Calculator") {
            TextField("Force total", text: $s.plan.total).keyboardType(.decimalPad)
            Toggle("Date and time", isOn: $s.plan.useDate)
            TextField("dMhmm", text: $s.plan.format)
            Stepper(
              "Offset  \(s.plan.offset) seconds", value: $s.plan.offset, in: 0...3600, step: 10)
            Toggle("Volume down trigger", isOn: $s.plan.volume)
            Stepper("Zodiac field  \(s.plan.zodiac)", value: $s.plan.zodiac, in: 0...10)
            ForEach(0..<10, id: \.self) { i in TextField("Field \(i+1)", text: $s.plan.labels[i]) }
            NavigationLink("History") { Records(items: $s.history) }
            NavigationLink("Performances") { Records(items: $s.routines) }
          }
          Section("Stopwatch") {
            Toggle("Total seconds instead of centiseconds", isOn: $s.plan.seconds)
            TextField("Up to 10 laps, e.g. 55,30,01", text: $s.plan.laps)
            Stepper("Start after \(s.plan.delay) seconds", value: $s.plan.delay, in: 0...600)
            TextField("Preset name", text: $name)
            Button("Save preset") {
              s.plan.preset = name
              s.plan.presets[name] = "\(s.plan.delay)|\(s.plan.seconds)|\(s.plan.laps)"
            }.disabled(name.isEmpty)
            ForEach(s.plan.presets.keys.sorted(), id: \.self) { item in
              Button(item) { s.select(item) }
            }.onDelete { indexes in
              let keys = s.plan.presets.keys.sorted()
              for i in indexes { s.plan.presets[keys[i]] = nil }
            }
          }
          Section("Phone") {
            Toggle("Real call with confirmation", isOn: $s.plan.real)
            TextField("Performance number", text: $s.plan.phone).keyboardType(.phonePad)
          }
          Toggle("Camera grid", isOn: $s.plan.grid)
        }
      }.navigationTitle(isClip ? "Pair" : "Settings").toolbar { Button("Done") { dismiss() } }
    }
  }
}
extension Session {
  func select(_ name: String) {
    guard let p = plan.presets[name]?.components(separatedBy: "|"), p.count == 3 else { return }
    plan.delay = Int(p[0]) ?? 3
    plan.seconds = p[1] == "true"
    plan.laps = p[2]
    plan.preset = name
  }
}
struct Records: View {
  @Binding var items: [String]
  var body: some View {
    List {
      ForEach(items.indices, id: \.self) { Text(items[$0]) }.onDelete {
        items.remove(atOffsets: $0)
      }
      Button("Delete all", role: .destructive) { items = [] }
    }
  }
}
struct Receiver: View {
  @EnvironmentObject var s: Session
  @Environment(\.dismiss) var dismiss
  @AppStorage("font") var size = 20.0
  @AppStorage("opacity") var opacity = 0.85
  @AppStorage("position") var position = 0.0
  @AppStorage("hold") var hold = false
  @State var revealing = false
  @State var options = false
  @State var selection: PhotosPickerItem?
  @State var wallpaper: UIImage?
  var path: URL { URL.documentsDirectory.appending(path: "receiver-wallpaper") }
  var body: some View {
    VStack {
      HStack {
        Menu {
          Button("Display settings") { options = true }
          Button("Clear pauses") { s.pauses = [] }
          Button("Trigger") { s.send("trigger", "") }
        } label: {
          Image(systemName: "ellipsis")
        }
        Spacer()
        Button {
          dismiss()
        } label: {
          Circle().fill(s.connected ? .green : .red).frame(width: 7, height: 7).frame(
            width: 48, height: 48)
        }
      }
      GeometryReader { bounds in
        ScrollView {
          Text(([s.live] + s.pauses).joined(separator: "\n\n"))
            .font(.system(size: size)).opacity(hold && !revealing ? 0 : opacity)
            .padding(.top, position * bounds.size.height)
            .frame(maxWidth: .infinity)
        }.contentShape(Rectangle()).simultaneousGesture(
          DragGesture(minimumDistance: 0).onChanged { _ in revealing = true }.onEnded { _ in
            revealing = false
          })
      }
    }.padding().background {
      GeometryReader { bounds in
        if let wallpaper {
          Image(uiImage: wallpaper).resizable().scaledToFill().frame(
            width: bounds.size.width, height: bounds.size.height
          ).clipped()
        } else {
          Color.black
        }
      }.ignoresSafeArea()
    }.onAppear { wallpaper = UIImage(contentsOfFile: path.path) }
      .onChange(of: s.volumeDown) { s.send("trigger", "") }.onChange(of: s.volumeUp) {
        s.send("return", "")
      }
      .sheet(isPresented: $options) {
        NavigationStack {
          Form {
            Toggle("Hold to reveal", isOn: $hold)
            Section("Font size") { Slider(value: $size, in: 10...60) }
            Section("Opacity") { Slider(value: $opacity, in: 0.05...1) }
            Section("Vertical position") { Slider(value: $position, in: 0...0.9) }
            PhotosPicker("Choose wallpaper", selection: $selection, matching: .images)
              .onChange(of: selection) {
                Task {
                  if let bytes = try? await selection?.loadTransferable(type: Data.self),
                    let image = UIImage(data: bytes)
                  {
                    try? bytes.write(to: path, options: .atomic)
                    wallpaper = image
                  }
                }
              }
            Button("Remove wallpaper") {
              try? FileManager.default.removeItem(at: path)
              wallpaper = nil
              selection = nil
            }
          }.navigationTitle("Black Screen").toolbar { Button("Done") { options = false } }
        }
      }
  }
}
