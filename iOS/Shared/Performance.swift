import SwiftUI

struct Calculator: View {
  @EnvironmentObject var s: Session
  @Environment(\.dismiss) var dismiss
  @State var number = ""
  @State var total: Double?
  @State var op = ""
  @State var fields = [String]()
  @State var result = false
  @State var pending = ""
  @State var forced = false
  @State var prompt = ""
  @State var history = false
  @State var peek = false
  @State var last = ""
  @State var toast: Task<Void, Never>?
  let keys = [
    "⌫", "AC", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "±", "0", ".",
    "=",
  ]
  func display(_ v: Double) -> String { v.isFinite ? String(format: "%.12g", v) : "Error" }
  func info(_ values: [String]) -> String {
    values.enumerated().map { index, value in
      let name = s.plan.labels.indices.contains(index) ? s.plan.labels[index] : ""
      var line = (name.isEmpty ? "Field \(index+1)" : name) + "  " + value
      if index + 1 == s.plan.zodiac, (3...4).contains(value.count), let mmdd = Int(value),
        let date = Calendar(identifier: .gregorian).date(
          from: DateComponents(year: 2000, month: mmdd / 100, day: mmdd % 100)),
        Calendar(identifier: .gregorian).component(.day, from: date) == mmdd % 100,
        (1...12).contains(mmdd / 100)
      {
        let signs = [
          "Capricorn", "Aquarius", "Pisces", "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
          "Libra", "Scorpio", "Sagittarius", "Capricorn",
        ]
        line +=
          "  "
          + signs[
            [120, 219, 321, 420, 521, 621, 723, 823, 923, 1023, 1122, 1222].filter { $0 <= mmdd }
              .count]
      }
      return line
    }.joined(separator: "\n")
  }
  var detail: String {
    result || (fields.isEmpty && number.isEmpty)
      ? last : info(fields + (number.isEmpty ? [] : [number]))
  }
  func clear() {
    forced = false
    number = ""
    total = nil
    op = ""
    fields = []
    pending = ""
    result = false
  }
  func notify(_ text: String) {
    prompt = text
    UIImpactFeedbackGenerator().impactOccurred()
    toast?.cancel()
    toast = Task {
      try? await Task.sleep(for: .seconds(1))
      if !Task.isCancelled { prompt = "" }
    }
  }
  func arm() {
    if number.isEmpty && total == nil {
      s.plan.useDate = true
      notify("Date/time activated")
    } else if Double(number) != nil {
      s.plan.total = number
      s.plan.useDate = false
      notify("Total activated")
    }
    clear()
  }
  func trigger() {
    guard pending.isEmpty else { return }
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    guard
      s.plan.format.range(of: "^[dMyHhm]{1,14}$", options: .regularExpression) != nil
        || !s.plan.useDate
    else { return }
    f.dateFormat = s.plan.useDate ? s.plan.format : "dMhmm"
    let target =
      s.plan.useDate
      ? f.string(from: Date().addingTimeInterval(Double(s.plan.offset))) : s.plan.total
    guard let goal = Double(target), goal.isFinite else { return }
    if forced { return }
    if !number.isEmpty { press("+") }
    guard let total else { return }
    op = "+"
    pending = display(goal - total)
    forced = true
    if isClip && s.sharing {
      s.send("ack", "")
    } else if !isClip {
      UINotificationFeedbackGenerator().notificationOccurred(.success)
    }
  }
  func press(_ key: String) {
    defer { s.report("Calculator\n" + detail) }
    if key == "AC" {
      forced = false
      clear()
      return
    }
    if forced && pending.isEmpty && key != "=" { return }
    if key == "=" { forced = false }
    if !pending.isEmpty {
      if key == "=" {
        number += pending
        pending = ""
      } else {
        number.append(pending.removeFirst())
        return
      }
    }
    if key == "⌫" {
      if !number.isEmpty { number.removeLast() }
      return
    }
    if key.count == 1 && "0123456789.".contains(key) {
      if result { clear() }
      if key == "." {
        if !number.contains(".") { number += number.isEmpty ? "0." : "." }
      } else if number.count < 14 {
        number = (number == "0" ? "" : number) + key
      }
      return
    }
    guard let n = Double(number) else {
      if key != "=" && total != nil && "+−×÷".contains(key) { op = key }
      return
    }
    if key == "±" {
      number = display(-n)
      return
    }
    if key == "%" {
      number = display(n / 100)
      return
    }
    if result {
      fields = []
      total = nil
      result = false
    }
    let a = total ?? 0
    var v = n
    switch op {
    case "+": v = a + n
    case "−": v = a - n
    case "×": v = a * n
    case "÷": v = a / n
    default: break
    }
    fields.append(number)
    if key == "=" {
      let expression = (total.map { display($0) } ?? "") + op + number + " = " + display(v)
      last = info(fields) + "\n" + expression
      s.history.insert(expression, at: 0)
      s.record(last)
      result = true
      number = display(v)
      op = ""
      total = nil
    } else {
      total = v
      number = ""
      op = key
    }
  }
  var body: some View {
    VStack {
      HStack {
        Image(systemName: "clock").font(.title).frame(width: 54, height: 54).contentShape(
          Rectangle()
        ).onLongPressGesture { dismiss() }.onTapGesture { history = true }
        Spacer()
        Text(prompt).font(.caption)
        Spacer()
        Button("Apps") { dismiss() }
      }
      HStack {
        Color.clear.frame(width: 90, height: 60).contentShape(Rectangle()).onLongPressGesture(
          minimumDuration: 0.35, perform: {}, onPressingChanged: { peek = $0 })
        Spacer()
      }
      Spacer()
      Text((total.map(display) ?? "") + op + number).font(.system(size: 64)).lineLimit(1)
        .minimumScaleFactor(0.25).frame(maxWidth: .infinity, alignment: .trailing).overlay(
          alignment: .trailing
        ) { if total == nil && number.isEmpty { Text("0").font(.system(size: 64)) } }
      LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 4)) {
        ForEach(keys, id: \.self) { key in
          Text(key).font(.system(size: 34)).frame(maxWidth: .infinity).aspectRatio(
            1, contentMode: .fit
          ).background(
            "+−×÷=".contains(key) ? .orange : Color(white: "⌫AC%".contains(key) ? 0.37 : 0.17),
            in: Circle()
          ).contentShape(Circle()).gesture(
            LongPressGesture(minimumDuration: 0.65).exclusively(before: TapGesture()).onEnded {
              value in
              if case .first = value, key == "=" {
                arm()
              } else if case .first = value, key == "+" {
                trigger()
              } else {
                press(key)
              }
            })
        }
      }
    }.padding().overlay {
      if peek {
        Text(detail).padding().background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
          .allowsHitTesting(false)
      }
    }.onChange(of: s.volumeDown) { if isClip || s.plan.volume { trigger() } }.onChange(
      of: s.trigger
    ) { trigger() }.sheet(isPresented: $history) {
      NavigationStack { Records(items: $s.history).navigationTitle("History") }.presentationDetents(
        [.medium, .large])
    }
  }
}
struct Clock: View {
  @EnvironmentObject var s: Session
  @Environment(\.dismiss) var dismiss
  @State var start: Date?
  @State var elapsed = 0.0
  @State var mark = 0.0
  @State var splits = [Double]()
  @State var index = 0
  @State var presets = false
  @State var details = false
  func time(_ now: Date) -> Double { elapsed + (start.map { now.timeIntervalSince($0) } ?? 0) }
  func label(_ seconds: Double) -> String {
    String(format: "%02d:%05.2f", Int(seconds) / 60, seconds.truncatingRemainder(dividingBy: 60))
  }
  func value(_ now: Double) -> Double {
    let raw = now - mark
    let slots = s.plan.laps.split(separator: ",").prefix(10).compactMap {
      Double($0.trimmingCharacters(in: .whitespaces))
    }.filter { $0 >= 0 && $0 < 86400 }
    guard now >= Double(s.plan.delay), slots.indices.contains(index) else { return raw }
    return s.plan.seconds
      ? slots[index] : floor(raw) + floor(slots[index].truncatingRemainder(dividingBy: 100)) / 100
  }
  var body: some View {
    VStack {
      HStack {
        Text("Stopwatch").font(.headline).padding().onLongPressGesture { dismiss() }
        Spacer()
        Button("Apps") { dismiss() }
      }
      TimelineView(.periodic(from: .now, by: 0.03)) { ctx in
        let now = time(ctx.date)
        Text(label(splits.reduce(0, +) + (start == nil ? value(now) : now - mark))).font(
          .system(size: 78, weight: .thin)
        ).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1).padding(.vertical, 50)
      }
      HStack {
        Button(start == nil ? "Reset" : "Lap") {
          if start == nil {
            elapsed = 0
            mark = 0
            splits = []
            index = 0
          } else {
            let now = time(.now)
            splits.append(value(now))
            mark = now
            if now >= Double(s.plan.delay) { index += 1 }
            s.report("Lap \(splits.count)  " + label(splits.last ?? 0))
          }
        }.frame(width: 82, height: 82).background(.gray.opacity(0.3), in: Circle())
        Spacer()
        Button(start == nil ? "Start" : "Stop") {
          if start == nil {
            start = Date()
          } else {
            elapsed = time(.now)
            start = nil
          }
        }.foregroundStyle(start == nil ? .green : .red).frame(width: 82, height: 82).background(
          (start == nil ? Color.green : .red).opacity(0.2), in: Circle())
      }
      List(Array(splits.indices.reversed()), id: \.self) { i in
        HStack {
          Text("Lap \(i+1)")
          Spacer()
          Text(label(splits[i])).monospacedDigit()
        }
      }.listStyle(.plain)
      HStack {
        Button("World Clock") { presets = true }.simultaneousGesture(
          LongPressGesture().onEnded { _ in presets = true })
        Spacer()
        Text("Stopwatch").foregroundStyle(.orange)
        Spacer()
        Button("Timer") { details = true }.simultaneousGesture(
          LongPressGesture().onEnded { _ in details = true })
      }
    }.padding().tint(.white).confirmationDialog("Presets", isPresented: $presets) {
      ForEach(s.plan.presets.keys.sorted(), id: \.self) { name in Button(name) { s.select(name) } }
    }.alert(s.plan.preset.isEmpty ? "Current force" : s.plan.preset, isPresented: $details) {
      Button("OK") {}
    } message: {
      Text("\(s.plan.laps)\nStarts after \(s.plan.delay) seconds")
    }
  }
}
