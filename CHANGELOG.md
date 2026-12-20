# Changelog

## [1.2.0] - 2026-12-20

### Added

- Market publish: download the package from the device and upload it to the Cleep website

### Changed

- Bump Electron 45.5.0 -> 45.8.2 and refresh npm deps (Playwright, TypeScript, axios, oxlint, ...)

### Fixed

- Loading toasts: white spinner (was theme accent / red)
- Market publish: show each progress stage toast once (no repeated “Downloading package…”)

## [1.1.0] - 2026-11-30

### Added

- Developer mode: sync local app sources with a device (rsync watch/upload, Preferences selection, remote download)
- Developer mode: sync Cleep core sources to the device
- Developer Sync UI: device logs (color, copy, follow), sync messages, layout refresh
- Windows developer sync via WSL (rsync / sshpass checks)
- Pico flash wizard (BOOTSEL detect, MCU mismatch warnings, UF2 write)
- Pico MicroPython-app flash (USB serial push of `files/` via raw REPL)
- Pico firmware cache + Flash Pico toolbar/page (list, delete, re-offer from `update.module.firmware`)
- Install Cleep dependencies on the device (then restart Cleep)
- App publication flow: market confirm when `cleep.apiurl` is set, otherwise Discord interest dialog
- Help menu: Sponsor Cleep (GitHub Sponsors)
- QR code to open a device remote URL
- Tab loading progress; middle-click opens a Desktop page without closing the device tab

### Changed

- Cleepbus reliability improvements
- Bump Electron 45.2.1 -> 45.5.0 and refresh npm deps (Sentry 8.5, vitest 5.1, Playwright, axios, ...)

### Fixed

- Developer download: Yes/No to enable sync for new apps; skip prompt when already selected (force Pi->local)
- Developer download: local folders as `cleepapp-<module>`; select pulled apps + refresh watcher/UI without restart
- Developer Sync: refresh list after Preferences save; stop status<->getStatus freeze loop
- Developer rsync: `--no-owner --no-group` so push as root keeps `root:root` on the device
- Developer sync: exclude `.build` / `.dist` so push `--delete` does not wipe Pico cmake/UF2 caches
- Flash Pico: MCU family mismatch blocked; cancel / "already running" recovery; `cancelFlash` exposed to renderer
- MicroPython flash: bounded serial probe; guide BOOTSEL when runtime missing; soft-reboot after file install
- Firmware download over device HTTPS accepts Cleep self-signed certs; `firmwareService.init()` on startup
- Device tab errors show in the main tab; selected-page / Angular edge cases

## [1.0.0] - 2026-10-09

### Added

- Internal vault for secrets (SSH, gateway, refresh credentials)
- Remote devices: public URL open, off-LAN URL refresh, LAN gateway token injection
- Unit tests (~90%+) and Playwright E2E smoke
- Dev hot-reload; network interface selection for exotic setups

### Changed

- Rewrite on Electron + TypeScript; replace Python cleepbus with pyre-ts
- SD card flash via Raspberry Pi Imager (drop legacy flash stack)
- GitHub Actions CI (drop CircleCI publish path)
- OS wifi scan (`nmcli` / `netsh` / macOS airport|system_profiler) instead of `node-wifi`
- Devices panel: single hostname-sorted list
- Electron 45.x and dependency refresh (oxlint, unzipper, Sentry, electron-builder, ...)
- macOS notarization via electron-builder notarytool when signing secrets are present

### Fixed

- Auth lock / offline icons, live `parameters.auth.update` / hostname updates
- Vault: do not prompt unlock at startup for bus-cached gateway secrets
- Ngrok interstitial with gateway headers; device infos menu when peer has no `extra`
- UI polish: support/help pages, toolbar height, design-system script loading
- Wifi install dialog empty-scan / permission hints (Win11 Location, macOS limits)

## [0.3.0] - 2024-02-28

### Changed

- Improve logging
- Bump dependencies (electron23->33)
- Handle deprecation error on balena-cli
- Update balena-cli version
- Improve Cleepbus UI infos
- Update github repo urls

### Fixed

- External link from device does not open browser
- Issue saving changelog
- Fix macos CircleCi config
- Fix bug deleting device in devices panel
- Fix UI issue when iso download failed
- Fix issu when wifi file not specified during flash

### Added

- Handle self-sign certificate
- Handle Cleep device auth
- Kill Cleepbus previous instances
- Relaunch Cleepbus when it crashs

## [0.2.0] - 2022-09-08

### Changed

- Move all logic previously in angularjs to electron
- Remove cleepbus from cleepdesktop as external binary
- Clean angularjs code
- Rewrite most of electron source code
- Bump electron to latest v20
- Bump dependencies

## [0.1.5] - 2022-02-05

### Fixed

- Fix monitoring: messages were not displayed
- Fix monitoring: messages were not catched at application startup
- Fix device command sending
- Fix local iso dialog that doesn't open

### Changed

- Display monitoring message details
- Limit number of monitoring messages in list
- Add button to clear monitoring messages
- Add unique network identifier to cleep-desktop like other devices
- Implement basics for device command sending
- Update ts libs (electron v13.X)
- Update python libs

## [0.1.4] - 2021-05-18

### Fixed

- Improve device page cache handling
- Re-fix hide changelog button when downloading update
- Fix local iso file selection
- Fix local iso file download notification

### Changes

- Update librairies
- Fix electron deprecation warning (remote)

## [0.1.3] - 2021-05-01

### Fixed

- Fix devices list when device has Cleep reinstalled (it appeared twice)
- Hide changelog button when updating Cleep
- Change selected device list item color (less "red" that confuses with an error)
- Fix first run dialog close button that doesn't work
- Fix help page issues
- Bump electron 12.0.6
- Fix build for macos

## [0.1.2] - 2021-04-29

### Fixed

- No mac addresses found under windows
- Change zipped log file extension to allow system to open file directly
- Do not display other cleep-desktop connection in device list
- New device not displayed on first connection
- Trigger fatal error when cleepdesktopcore binary not found
- Handle case when connection to cleepbus failed

## [0.1.1] - 2021-04-25

### Fixed

- Fix problems opening logs
- Fix error retrieving wireless interfaces when no wifi adapter under windows

## [0.1.0] - 2021-04-19

### Changed

- Electron code migrated to typescript
- Bump major libs (python, angularjs, electron)
- Update build/publish scripts after major pyinstaller update
- Detect raspios images instead of deprecated raspbians ones
- Core modules updates according to cleep changes

### Fixed

- Fix cleep-os releases detection
