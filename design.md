# rePly design

The desktop app handles USB setup and settings. XOVI loads the tablet module
and QML; the module reads the notebook viewport, calls the configured AI
provider, and outputs editable ink. Runtime qualification must distinguish
QML composition, native module loading, and actual pen behavior.

## Desktop and standalone activation

- `app/core.cjs`: `Tablet.connect` pins the SSH host identity and inspects
  firmware. `Tablet.install` checks the running and staged startup policy,
  stages checksum-pinned dependencies, and requests a bounded QML resource
  rebuild. `Tablet.start` repeats preflight before activation.
- `app/check-tablet-runtime.sh` compares the effective Xochitl launch policy
  against the running process. An unrecognized loader, partial override,
  external environment file, or PID change fails closed. The diagnostic
  `--inspect` mode skips version eligibility solely to report conflict; it
  does not install or print the live environment.
- The tablet installer, resource rebuild, and start scripts also enforce
  preflight. The stop script is a no-op if there is no rePly override.

## Native notebook pipeline

- `tablet/src/diary.cpp`: `diary_start` binds the originating document, page and
  controller; `work` validates geometry, captures the question, requests
  an answer, and checks the page again before writing.
- `liveink.inc` and `pathwriter.inc` coordinate page position, ink settings,
  and editable pen strokes; `autosend.inc` monitors zigzag gestures.
  The existing native release is Pro-specific. A matching input device
  name is not a proof of coordinates, firmware behavior, or safe pen output.

## 3.30.0.115 managed build

The notebook settings menu is a stable, extracted component on both tested
models. The candidate adds a native-style **Ask rePly** action for notebook
pages without taking up a toolbar slot, and sends no request until a tap.
`qualifyMenu` hashes and composes it on each model's exact QML resource
table, alongside the supplied peer overlays, then parses the result with
Qt. The standalone archive intentionally does not ship this candidate.
`build-managed-330.sh` cross-builds a native payload for a single model and
leaves the released binary unchanged. `managedReplyMatches` checks the native
model/firmware pair; `managedReplyInkArea` clips to the current notebook
viewport. `writeLiveInk` preflights the whole managed answer before writing
and disables automatic scrolling or new pages. The managed entry admits
only an explicit menu request; its health check cannot capture or write ink.

`install-managed-330.cjs` verifies each SSH identity, existing stock binary
and overlay set, then publishes an encrypted rollback archive with a verified
round trip. `managed-tablet-330.sh` tests libraries outside xochitl, builds a
private additive runtime, and installs a transient XOVI_ROOT override only.
The prior runtime and preload policy stay intact. Startup must pass service
and XOVI broker checks or the watchdog removes only the new override.
See [managed verification](docs/PORT-3300115.md) for the acceptance boundary.
