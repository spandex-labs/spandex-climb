# Pairing problems

| Problem | What to try |
| --- | --- |
| "This browser cannot connect to a trainer" | Use Chrome or Edge, at `http://localhost` or over HTTPS. Opening the app by your computer's IP address will not work. |
| Trainer not in the list | Pedal to wake it. Check it is powered. Stay within a few metres. |
| Still not listed | Another app or device is probably connected to it. Quit other training apps, the maker's own app and bike computers, then try again. Many trainers accept one Bluetooth connection at a time. |
| macOS shows nothing | System Settings → Privacy & Security → Bluetooth: allow your browser, then restart it. |
| Windows | Turn Bluetooth on, and do **not** pair the trainer in Windows settings. If it is already paired there, remove it. |
| Linux | Chrome may need `chrome://flags/#enable-experimental-web-platform-features`. |
| "The connection failed" | Unplug the trainer for 10 s, reload the page, pair again. |
| "(power only: no ERG)" | The device has no FTMS control, or refused it. Update the trainer firmware, and close apps that may be controlling it. |
| Resistance does not change | Check the HUD says ERG. Another app may have taken control: disconnect and pair again. |
| Connected, but no power or cadence | Pedal, then read the data lines at the bottom of the **SETTINGS → TRAINER** screen. Zero packets on both usually means another app holds the trainer: quit it, unplug the trainer for 10 s and pair again. |
| Drops during a ride | The ride pauses and the app retries for about a minute. Press space to resume, or **RECONNECT** if it gave up. Keep USB 3 devices and Wi-Fi routers away from the Bluetooth adapter. |
| Heart rate missing | Wet the strap electrodes, and make sure no watch is holding the connection. |

In ERG mode, if your cadence collapses the trainer raises resistance to keep the power up.
Shift to an easier gear, spin back up, or lower the target with ↓.

Still stuck? [Open a bug report](https://github.com/spandex-labs/spandex-climb/issues/new?template=bug_report.yml) and include your browser, operating system, trainer model and any
errors from the browser console (F12 or Cmd+Option+J → Console).
