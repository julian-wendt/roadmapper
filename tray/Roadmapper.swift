// Menu bar app: starts the Roadmapper server in the background. A left click on
// the icon opens the app in the default browser; a right click lists the
// projects and offers import, the projects folder, start at login and quit. Built by tray/build.sh, which writes the repo folder into
// Info.plist (key RoadmapperRepo).
import AppKit
import ServiceManagement
import UniformTypeIdentifiers

final class Tray: NSObject, NSApplicationDelegate {
  private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
  private let url = URL(string: "http://roadmapper.localhost:5180/")!
  private var server: Process?
  private let menu = NSMenu()
  private var repo: String { Bundle.main.object(forInfoDictionaryKey: "RoadmapperRepo") as? String ?? "" }

  func applicationDidFinishLaunching(_ note: Notification) {
    item.button?.image = lineIcon()
    item.button?.target = self
    item.button?.action = #selector(clicked)
    item.button?.sendAction(on: [.leftMouseUp, .rightMouseUp])
    startServer()
  }

  private func fillMenu() {
    menu.removeAllItems()
    let add = { (title: String, action: Selector) -> NSMenuItem in
      let i = self.menu.addItem(withTitle: title, action: action, keyEquivalent: "")
      i.target = self
      return i
    }
    for (id, name) in projects() { add(name, #selector(openProject)).representedObject = id }
    if menu.numberOfItems > 0 { menu.addItem(.separator()) }
    _ = add("Import project…", #selector(importProject))
    _ = add("Show projects folder", #selector(showFolder))
    menu.addItem(.separator())
    add("Open at Login", #selector(toggleLogin)).state = SMAppService.mainApp.status == .enabled ? .on : .off
    _ = add("Quit Roadmapper", #selector(quit))
  }

  /// (id, name) of every project file, sorted by name like the app's list.
  private func projects() -> [(String, String)] {
    let dir = URL(fileURLWithPath: repo).appendingPathComponent("projects")
    let files = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
    return files.filter { $0.pathExtension == "json" }.compactMap { f in
      guard let data = try? Data(contentsOf: f),
            let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            let name = obj["name"] as? String else { return nil }
      return (f.deletingPathExtension().lastPathComponent, name)
    }.sorted { $0.1.localizedCaseInsensitiveCompare($1.1) == .orderedAscending }
  }

  @objc private func openProject(_ sender: NSMenuItem) {
    NSWorkspace.shared.open(URL(string: "\(url.absoluteString)#\(sender.representedObject as? String ?? "")")!)
  }

  @objc private func showFolder() {
    NSWorkspace.shared.open(URL(fileURLWithPath: repo).appendingPathComponent("projects"))
  }

  @objc private func toggleLogin() {
    let service = SMAppService.mainApp
    do {
      if service.status == .enabled { try service.unregister() } else { try service.register() }
    } catch {
      alert("Open at Login", error.localizedDescription)
    }
    if service.status == .requiresApproval { SMAppService.openSystemSettingsLoginItems() }
  }

  @objc private func clicked() {
    let e = NSApp.currentEvent
    guard e?.type == .rightMouseUp || e?.modifierFlags.contains(.control) == true else { return open() }
    // A status item shows its menu only while one is set, so set it just for this click.
    fillMenu()
    item.menu = menu
    item.button?.performClick(nil)
    item.menu = nil
  }

  /// The step line from public/icon.svg (path M18 34H42C50 34 50 66 58 66H75 plus a dot), as a menu bar template.
  private func lineIcon() -> NSImage {
    let img = NSImage(size: NSSize(width: 20, height: 14), flipped: true) { _ in
      let k = 0.25, x = { (v: CGFloat) in (v - 18) * k + 1.2 }, y = { (v: CGFloat) in (v - 22) * k }
      let line = NSBezierPath()
      line.move(to: NSPoint(x: x(18), y: y(34)))
      line.line(to: NSPoint(x: x(42), y: y(34)))
      line.curve(to: NSPoint(x: x(58), y: y(66)), controlPoint1: NSPoint(x: x(50), y: y(34)), controlPoint2: NSPoint(x: x(50), y: y(66)))
      line.line(to: NSPoint(x: x(75), y: y(66)))
      line.lineWidth = 1.6
      line.lineCapStyle = .round
      NSColor.black.setStroke()
      line.stroke()
      let r = 5.5 * k
      NSColor.black.setFill()
      NSBezierPath(ovalIn: NSRect(x: x(80) - r, y: y(66) - r, width: 2 * r, height: 2 * r)).fill()
      return true
    }
    img.isTemplate = true
    img.accessibilityDescription = "Roadmapper"
    return img
  }

  private func startServer() {
    let log = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/Roadmapper.log")
    FileManager.default.createFile(atPath: log.path, contents: nil)
    let p = Process()
    // A login shell finds node the way Terminal does; exec lets terminate() reach vite itself.
    p.executableURL = URL(fileURLWithPath: "/bin/zsh")
    p.arguments = ["-lc", "cd \"$0\" && node_modules/.bin/vite build --logLevel error && exec node_modules/.bin/vite preview --strictPort", repo]
    if let h = try? FileHandle(forWritingTo: log) { p.standardOutput = h; p.standardError = h }
    try? p.run()
    server = p
  }

  @objc private func open() { NSWorkspace.shared.open(url) }

  /// Runs `npm run import` on a picked file and opens the new project, or shows why the file was refused.
  @objc private func importProject() {
    NSApp.activate()
    let panel = NSOpenPanel()
    panel.allowedContentTypes = [.json]
    panel.message = "Pick a project file in the import format (see README)."
    guard panel.runModal() == .OK, let file = panel.url else { return }
    let p = Process(), out = Pipe()
    p.executableURL = URL(fileURLWithPath: "/bin/zsh")
    p.arguments = ["-lc", "cd \"$0\" && exec node server/cli.ts \"$1\"", repo, file.path]
    p.standardOutput = out
    p.standardError = out
    do { try p.run() } catch { return alert("Import failed", error.localizedDescription) }
    p.waitUntilExit()
    let text = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    guard p.terminationStatus == 0, let r = text.range(of: #"projects/([a-z0-9-]+)\.json"#, options: .regularExpression) else {
      return alert("Import failed", text.replacingOccurrences(of: "Import failed: ", with: ""))
    }
    let id = text[r].dropFirst("projects/".count).dropLast(".json".count)
    NSWorkspace.shared.open(URL(string: "\(url.absoluteString)#\(id)")!)
  }

  private func alert(_ title: String, _ text: String) {
    let a = NSAlert()
    a.messageText = title
    a.informativeText = text
    a.runModal()
  }

  @objc private func quit() { NSApp.terminate(nil) }

  func applicationWillTerminate(_ note: Notification) { server?.terminate() }
}

let app = NSApplication.shared
let tray = Tray()
app.delegate = tray
app.setActivationPolicy(.accessory)
app.run()
