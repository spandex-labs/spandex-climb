# Notices and credits

Copyright (c) 2026 Spandex Labs.

Spandex Climb is MIT licensed, see [`LICENSE`](LICENSE). All art is drawn in code, all music is
synthesized, and the climbs are invented.

## Other services

Strava and Intervals.icu are optional connections that use your own account. Spandex Climb is not
affiliated with or endorsed by either.

## Fonts

No font files are included. The pixel lettering is part of this project; other text uses your
system's monospace font.

## Software inside the desktop installers

| Package | Licence |
| --- | --- |
| [Electron](https://github.com/electron/electron) | MIT |
| Chromium and Node.js, as part of Electron | Their own; the full texts are in `LICENSES.chromium.html` inside the installed app |

The web build contains this project's code and the small loader that Vite adds (MIT).

## Tools used to build and test (not part of the app)

| Package | Licence |
| --- | --- |
| [Vite](https://github.com/vitejs/vite) | MIT |
| [TypeScript](https://github.com/microsoft/TypeScript) | Apache-2.0 |
| [Vitest](https://github.com/vitest-dev/vitest) | MIT |
| [jsdom](https://github.com/jsdom/jsdom) | MIT |
| [electron-builder](https://github.com/electron-userland/electron-builder) | MIT |
| @types/node, @types/web-bluetooth ([DefinitelyTyped](https://github.com/DefinitelyTyped/DefinitelyTyped)) | MIT |
| [@garmin/fitsdk](https://github.com/garmin/fit-javascript-sdk), used by one test to check exported files | Garmin's FIT SDK licence |

## Thanks

Details of the older trainer control protocol follow what the
[GoldenCheetah](https://github.com/GoldenCheetah/GoldenCheetah) project has documented in its source.
No code from it is included.
