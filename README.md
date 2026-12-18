# Default Apps

[Open Default Apps](https://trycks54.github.io/default-apps/)

Tap Clock, Calculator, Notes, Phone, or Camera. Swipe up near the bottom to go home. The status time and analog clock use device time. Other icons and status indicators are static. Clock supports world times, a stopwatch, one-time alarms and a countdown. Keep the page open and awake with sound enabled for alerts. Reloading clears running clocks and alarms. Clock preferences persist.

App Clip Clock opens on Stopwatch and requests the latest saved browser preferences. Offline, it uses the last synced settings if available.

In Clock, swipe down with two fingers and enable Force lap times. Set the delay from Start and fill up to ten slots. Centiseconds changes the last two digits of each lap, while Total Time sets each full lap duration in seconds. Tap Done to save and sync to the App Clip. Early laps use real time. After the delay, Lap uses the next filled slot and Stop previews the next split in the cumulative time. Timing returns to normal after the last slot. Reset restarts the sequence.

Allow camera access over HTTPS or localhost. Tap the shutter, then the thumbnail to preview. Swipe down to return. Only the latest photo is held in memory. Use the preview menu to download the original before reloading or taking another photo. Brightness changes affect the preview only. Torch and wide angle depend on device support. Live Photos and night mode are decorative.

Run locally with `python3 -m http.server 8000` and open http://localhost:8000.

Notes uses the AuraKit standalone editor, with local browser storage and an optional passcode. Use the lock button to lock protected notes before leaving the editor. Clearing site data removes saved notes.

Phone opens a keypad. Hold zero for +. The green call button sends the entered number to a registered telephone app using a tel link. Calls depend on device support.

New Notes libraries include nine editable examples. Existing libraries keep their own notes. Tap compose for a blank page, tap the page to type, then use the yellow checkmark to dismiss editing. Touch devices use the system keyboard. Desktop previews also provide a clickable keyboard. The toolbar supports body text sizing, checklist and table text, and one compressed image or sketch per note. Swipe a note left for Share, Move and Delete. Delete removes the note immediately with a six-second Undo option. Search by folder name to find moved notes. Sharing includes the attachment where supported.

The Phone tabs use session-only contacts, favorites, and recent dialer handoffs. The initial Recents badge matches the reference image and clears on opening Recents. Native voicemail and call history stay in the device’s Phone app.

Both Aura Browser and AuraClip request a screen wake lock while visible. AuraKit retries when the page returns to the foreground or on the next tap. The device may deny or revoke the lock.

## Aura App Clip

Use the same page in Aura Browser and launch AuraClip from that browser’s tag or link. The five-app picker works without a connected browser. To sync preferences, keep Aura Browser open nearby with Bluetooth enabled until “Synced with Aura Browser” appears. Swipe up to return to the picker.

Change preferences in Aura Browser. Tap Done to send Calculator changes. Pairing uses Aura’s automatic link. Automatic sync sends preferences, including field labels and force targets. Photos, saved notes and calculation history stay local. The clip continues using its last received preferences during a disconnect and refreshes them on reconnect. The clip restores the last saved settings while its local storage is available.

In Calculator, press AC and hold = for 0.6 seconds to select Date/Time (default dMhmm+60). Enter a positive whole number and hold = to select a fixed total. Both shortcuts work without pairing and briefly display a confirmation with the active mode and, for fixed totals, the target number. In the clip, hold + to trigger the remainder manually or press Volume Down. On a fresh clip with no configured target, Volume Down selects Date/Time. Follow the clock hint, tap the indicated operator, enter the remaining digits and press =.

## Live display

The upper-right dot on the Aura Browser home screen and black display turns green when a clip connects and red when disconnected. Tap the upper-right corner of the Aura Browser home screen to open the black waiting display. Tap the same upper-right corner to exit. Other taps leave the display open. Tap Share live with Aura Browser on the clip picker to start sharing in one tap. The green dot confirms pairing only. While sharing, press Volume Down on the browser phone with the black display open to trigger the paired clip’s Calculator remainder. This sends a command without changing the clip’s speaker volume. The completed calculation stays visible after AC, including the time, fields, subtotal, signed remainder and total for a forced routine. Tap the compact LIVE indicator to stop sharing and remote control. Disconnecting or hiding the clip also ends sharing.

While sharing, the display shows the latest calculator fields and result, dialed number, new text typed in unlocked note titles and bodies or timer and alarm inputs. The receiver displays up to the latest 3,000 characters in memory. Passcodes, protected notes, pre-existing note text and camera content are excluded. Live edits are sent during typing, including edits in existing unlocked notes.

While live sharing is enabled, completed calculator routines are also saved under Calculator Settings → Performances on the browser device, labeled App Clip. This works with the black display open or closed. Stopping sharing ends new transfers. Saved routines can be deleted individually from Performances.

### Black Screen settings

Swipe down with two fingers on the browser’s black display. Enable Hold to show information to reveal the live text while pressing for at least 0.3 seconds. Release to hide it. Adjust the live text opacity, font size (12–48 px) and position using the nine placement options. The sample previews these changes. Choose a wallpaper or tap Remove to restore black. These display preferences and a resized copy of the wallpaper stay in browser storage on this device. They do not change live sharing or performance saving.

A successful remainder trigger requests one 0.85-second vibration on Aura Browser. For a clip routine, keep live sharing connected. The browser can receive this alert with the black display open or closed.
