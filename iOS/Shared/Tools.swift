import SwiftUI

struct Notes: View {
  @EnvironmentObject var s: Session
  @Environment(\.dismiss) var dismiss
  @AppStorage("drafts") var data = Data()
  @State var draft = ""
  @State var editing: Int?
  @FocusState var focus: Bool
  @State var mirror = false
  func updateMirror() {
    guard !isClip, s.connected, s.live.hasPrefix("Notes\n"), mirror || draft.isEmpty else { return }
    mirror = true
    draft = String(s.live.dropFirst(6))
  }
  var notes: [String] { (try? JSONDecoder().decode([String].self, from: data)) ?? [] }
  func save() {
    guard !draft.isEmpty else { return }
    var list = notes
    if let editing, list.indices.contains(editing) { list.remove(at: editing) }
    list.insert(draft, at: 0)
    data = (try? JSONEncoder().encode(list)) ?? data
    draft = ""
    editing = nil
  }
  var body: some View {
    VStack {
      HStack {
        Image(systemName: "chevron.left").accessibilityLabel("Back").frame(width: 48, height: 48)
          .contentShape(Rectangle())
          .onTapGesture {
            if !isClip {
              save()
              dismiss()
            }
          }.onLongPressGesture(minimumDuration: 0.7) {
            save()
            UIImpactFeedbackGenerator().impactOccurred()
            dismiss()
          }
        Spacer()
        if !isClip {
          Menu {
            ForEach(notes.indices, id: \.self) { i in
              Button(String(notes[i].prefix(32))) {
                mirror = false
                editing = i
                draft = notes[i]
              }
            }
          } label: {
            Image(systemName: "folder")
          }
          Button {
            save()
            focus = true
          } label: {
            Image(systemName: "square.and.pencil")
          }.padding()
        }
      }.font(.title2).foregroundStyle(.yellow)
      Text(Date().formatted()).foregroundStyle(.secondary)
      TextEditor(text: $draft).disabled(mirror).focused($focus).font(.title3).onChange(of: draft) {
        s.report("Notes\n" + draft)
      }
    }.padding(.horizontal).onAppear {
      focus = true
      updateMirror()
    }
    .onChange(of: s.live) { updateMirror() }
    .onChange(of: s.connected) { if !s.connected { mirror = false } }
    .overlay(alignment: .bottomTrailing) {
      if mirror {
        Button("Stop mirroring") {
          mirror = false
          save()
        }.buttonStyle(.borderedProminent)
      }
    }
  }
}
struct Phone: View {
  @EnvironmentObject var s: Session
  @Environment(\.dismiss) var dismiss
  @Environment(\.openURL) var open
  @State var digits = ""
  @State var stage = false
  @State var confirm = false
  let letters = ["", "ABC", "DEF", "GHI", "JKL", "MNO", "PQRS", "TUV", "WXYZ", "", "+", ""]
  var destination: String { s.plan.phone.isEmpty ? digits : s.plan.phone }
  var body: some View {
    VStack {
      HStack {
        Button("Apps") { dismiss() }
        Spacer()
      }.padding()
      if stage { Text("Calling…").foregroundStyle(.secondary) }
      Text(digits).font(.largeTitle).lineLimit(1).minimumScaleFactor(0.4)
      Spacer()
      if stage {
        Button("End") { stage = false }.buttonStyle(.borderedProminent).tint(.red).controlSize(
          .extraLarge)
      } else {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 12) {
          ForEach(0..<12, id: \.self) { i in
            let k = Array("123456789*0#")[i]
            Button {
              if digits.count < 20 {
                digits.append(k)
                s.report("Phone\n" + digits)
              }
            } label: {
              VStack(spacing: 0) {
                Text(String(k)).font(.largeTitle)
                Text(letters[i]).font(.caption.bold())
              }.frame(width: 76, height: 76).background(.gray.opacity(0.24), in: Circle())
            }
          }
          Button("Clear") {
            digits = ""
            s.report("")
          }
          Button {
            if s.plan.real { confirm = true } else { stage = true }
          } label: {
            Image(systemName: "phone.fill").font(.title).frame(width: 76, height: 76).background(
              .green, in: Circle())
          }.disabled(digits.isEmpty)
          Button {
            if !digits.isEmpty {
              digits.removeLast()
              s.report("Phone\n" + digits)
            }
          } label: {
            Image(systemName: "delete.left").font(.title2)
          }
        }.padding(.bottom, 40)
      }
    }.padding().foregroundStyle(.white).background(stage ? Color(white: 0.2) : .black).alert(
      "Call \(destination)?", isPresented: $confirm
    ) {
      Button("Cancel", role: .cancel) {}
      Button("Call") {
        if destination.range(of: "^\\+?[0-9]{7,15}$", options: .regularExpression) != nil,
          let url = URL(string: "tel:" + destination)
        {
          open(url)
        }
      }
    }
  }
}
struct Camera: View {
  @Environment(\.dismiss) var dismiss
  @EnvironmentObject var s: Session
  @State var photo: UIImage?
  var body: some View {
    if let photo {
      VStack {
        Image(uiImage: photo).resizable().scaledToFit()
        HStack {
          Button("Retake") { self.photo = nil }
          Spacer()
          ShareLink(
            item: Image(uiImage: photo),
            preview: SharePreview("Photo", image: Image(uiImage: photo)))
          Spacer()
          Button("Done") { dismiss() }
        }.padding()
      }
    } else if UIImagePickerController.isSourceTypeAvailable(.camera) {
      Capture(photo: $photo, grid: s.plan.grid) { dismiss() }.ignoresSafeArea()
    } else {
      VStack {
        ContentUnavailableView("Camera unavailable", systemImage: "camera")
        Button("Apps") { dismiss() }
      }
    }
  }
}
struct Capture: UIViewControllerRepresentable {
  @Binding var photo: UIImage?
  let grid: Bool
  let cancel: () -> Void
  class Delegate: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    let owner: Capture
    init(_ owner: Capture) { self.owner = owner }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { owner.cancel() }
    func imagePickerController(
      _ picker: UIImagePickerController,
      didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) { owner.photo = info[.originalImage] as? UIImage }
  }
  func makeCoordinator() -> Delegate { Delegate(self) }
  func makeUIViewController(context: Context) -> UIImagePickerController {
    let picker = UIImagePickerController()
    picker.sourceType = .camera
    picker.delegate = context.coordinator
    if grid {
      let overlay = UIView(frame: picker.view.bounds)
      overlay.isUserInteractionEnabled = false
      for n in [1.0 / 3, 2.0 / 3] {
        for rect in [
          CGRect(x: overlay.bounds.width * n, y: 0, width: 1, height: overlay.bounds.height),
          CGRect(x: 0, y: overlay.bounds.height * n, width: overlay.bounds.width, height: 1),
        ] {
          let line = UIView(frame: rect)
          line.backgroundColor = .white.withAlphaComponent(0.4)
          overlay.addSubview(line)
        }
      }
      picker.cameraOverlayView = overlay
    }
    return picker
  }
  func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}
}
