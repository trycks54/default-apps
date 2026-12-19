# Stage for iPhone

Open **Stage.xcodeproj** from a full checkout of trycks54/default-apps. Select **Stage** or **StageClip** and an iPhone simulator, then Run. Xcode builds both from Shared and embeds StageClip inside Stage. Minimum deployment is iOS 17. No Swift package installation is required.

Stage is a partial SwiftUI migration. The native picker, settings and tools do not require Aura Browser. Classic and Sven Camera are local WKWebView experiences. The build copies the original sibling files into each app and replaces the AuraKit runtime with bridge.js. Keep the repository together. The original website is unchanged. Native and Classic settings, drafts and history are separate and existing Aura data is not imported.

## Try it

- In Stage open the gear for native settings. Use Edit to reorder the list. The App Clip starts at the picker. On subsequent launches hold the bottom right of the flashlight for one second. If paired with an operator who set a passcode, enter it to reopen the picker. This is a presentation lock, not secure storage.
- Enter 10000 and hold equals to set the total. Enter 123, hold plus, then tap four digits to see 9877 and tap equals. With an empty entry, hold equals for date/time. Use a numeric date pattern like dMhmm and a separate offset in seconds. Hold below History to inspect fields. Hold History to return. Native arithmetic uses sequential operations. The native stopwatch uses a comma-separated list of up to ten nonnegative values. Hold World Clock for presets or Timer for details. The other clock tabs are in Classic.
- Native Notes opens a new draft. In the Clip hold Back to return. Native Phone defaults to simulation. Only the full native app can request a confirmed cellular call. The real destination is handed to iOS. Stage does not replace the system call UI.
- Native Camera uses the system camera picker on real iPhones. Sven Camera uses the existing web camera and external upload service. Check its sharing and endpoint settings before using any personal images.
- For the familiar home screen, wallpapers, app links, two-finger settings, advanced calculator and note controls, phone simulation, alarms, timers and world clocks, use Classic. Pair first, then use Classic on both devices. Use its own sharing controls. Exit with the top-right close button. Bluetooth/Flic, PeerJS fallback, native Aura keyboard overrides and crash-based remote quit are not implemented. File-based WebKit storage, sensor permissions, camera uploads, external links and input behavior still need hardware verification.

## Pairing

No public relay is provisioned. In relay run `npm ci`, `node test.mjs` and `node server.mjs`. The server listens on loopback port 8787. Put it behind a public HTTPS reverse proxy supporting WebSocket upgrades, a valid TLS certificate and long-lived connections. Use a dedicated trusted endpoint. Do not log session URLs. The App Clip cannot use a LAN-only server.

1. Enter the same wss:// endpoint in both pairing sheets. Share the generated session key privately and paste it on the Clip. Connect both and keep them foregrounded. The key stays in memory. Rejoin after a disconnect. Rotate keys between sessions.
2. Pairing sends operator preferences to the Clip. The native phone destination stays local. In native mode enable sharing on the Clip before using the full app's Black Screen. Stop with the Live button. Volume down requests a remainder. Volume up returns a sharing native tool to the picker. Volume events depend on an actual output-volume change and may not fire at the endpoints. These controls do not terminate the process.
3. A pause of three seconds adds a Notes snapshot to Black Screen. Completed calculator routines appear in Settings under Performances. Black Screen display settings are in the ellipsis menu. Use the top-right dot to exit.
4. The relay carries encrypted binary packets and uses a hashed room identifier. Sessions expire after an hour. This is a development service. Before public use add operational rate limits, review replay protection, retention and consent, and test loss, reconnect and simultaneous devices. The camera API is independent of the relay.

## Device distribution

The provisional IDs are com.trycks54.Stage and com.trycks54.Stage.Clip. Choose an Apple development team on both targets, register matching identifiers and configure signing. Update both entitlements files if IDs change. The associated domain trycks54.github.io is a placeholder until the site owner serves the matching apple-app-site-association at the domain root and configures an App Clip experience in App Store Connect. Running the Clip scheme locally does not publish an invocation link. TestFlight and production require signed archives and Apple configuration.

## Verification

Run Product > Test on the Stage scheme using an iPhone simulator. The UI test writes synthetic notes, settings and calculator history. Use a disposable simulator. It covers arithmetic, the manual force with a held plus, laps, native Notes and entry into Classic Notes. The relay test uses local synthetic WebSocket packets only. No physical-device pairing, phone calls or upload service were exercised.
