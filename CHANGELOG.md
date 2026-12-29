# Changelog

All notable changes to Personal Hub are documented here.

## [Unreleased]

## [1.0.38] - 2026-12-29

### Changed
- **Vehicles**: Redesigned car details window. The registration is shown as a UK number plate with the make, model, year, colour and status beside it. MOT, Tax, Insurance and Service due dates appear as tiles at the top, saying how long is left ("Due in 12 days", "Expired 3 days ago") in green, orange or red. Details are grouped in clearer cards with labelled values, and document chips are easier to read.

## [1.0.37] - 2026-12-29

### Added
- **Dental**: Dental plans — provider, who is covered, membership number, amount (monthly or annually), who pays, start/end dates, contact details, notes and documents. Open them with the **Dental plans** button.
- **Health**: Plans & insurance, with the same details, including plans someone else pays for (listed but not counted as your spend). Open them with the **Plans & insurance** button.
- **Health**: Optional "Cost to you" on each record, for visits you pay for yourself.
- **Health & Dental**: "Spent in <year>" (visits + plans you pay for) and an all-time total, replacing Dental's all-time "Total Spent". Booked future appointments are no longer counted as spent.

### Changed
- **Health & Dental**: The large summary squares are replaced by a slim strip showing booked appointments and the next one, labelled Plans and Providers buttons, and the spend line.
- **Health & Dental**: Appointments dated today or later count as booked, with no 30-day limit, on both the panels and the home tiles. The next appointment is highlighted in orange within 7 days, with "in N days", "tomorrow" or "today".
- **Home screen**: Health and Dental tiles show "N booked · next <date>" as text, with an orange border when the next appointment is within 7 days.
- **Health**: Health insurance providers are moved into Plans & insurance automatically (all details and documents kept). "Health Insurance" is no longer a provider type.

### Removed
- **Health & Dental**: Follow-up dates (Health) and "Next Appointment" dates (Dental) are no longer edited or tracked — book the follow-up as its own appointment instead. Existing values are kept and shown read-only as "Follow-up was set for".

### Security
- Decrypted copies of documents opened in an external app are now deleted when the app starts and when it quits; previously they stayed in `~/Documents/PersonalHub/temp/`.

## [1.0.36] - 2026-12-29

### Fixed
- **Backup & Restore**: Clicking Restore on a backup now scrolls to the confirmation, highlights the chosen backup and shows its date. Previously the confirmation could appear off-screen, so the click seemed to do nothing. The result message now says which backup was restored.
- **Backup & Restore**: Restore wording now matches what it does — it overwrites data with the backup and leaves files not in the backup on disk.
- **Auto-backups**: A backup that is still being written is no longer listed (it could show a smaller size, and restoring it failed with "End of central directory record signature not found").
- **Auto-backups**: Opening panels no longer triggers a backup; only data changes do.

### Changed
- **Auto-backups**: Keeps the newest 5 plus one per day for the last 7 days used and one per week for the last 4 weeks, instead of only the newest 5 — one busy session could previously push out all older backups.
- Removed the unused Tauri code path and dependencies; upgraded archiver to 8.

## [1.0.35] - 2026-12-18

### Security
- Upgraded Electron from 40.10.2 (no longer supported) to 45.8.2, bringing current Chromium security fixes.

### Changed
- Building now requires Node.js 22.12 or later (Electron 45's npm package requirement).

## [1.0.34] - 2026-12-18

### Security
- Updated dependencies within their current version ranges (including electron-updater 6.8.12 and electron-builder 26.18.1), clearing all high and critical audit findings in shipped libraries.
- Pinned pdfjs-dist to 5.4.530 to stay clear of GHSA-hq66-cqwq-w95j (script execution from a malicious PDF) affecting 5.6.83–6.2.107.

## [1.0.33] - 2026-12-18

### Fixed
- **Health & Dental**: Appointments on the same day are now ordered by time — upcoming appointments show the earliest time first, past records the latest first. Records without a time follow timed ones on that day.

## [1.0.32] - 2026-10-16

### Added
- **Health**: Appointment and follow-up times can be saved and displayed alongside their dates, matching Dental records.
- **My Files**: Improved file organization, sorting, and document handling.
- **Appearance**: Seasonal theme selection and more consistent panel layouts.

### Improved
- Storage, document migration, and backup safeguards.

## [1.0.30] - 2026-06-16

### Changed
- **Holiday Plans**: Past holidays (ended more than 2 weeks ago) are now automatically subdued — dimmed card with a "Past" badge — so upcoming and active holidays stand out visually

### Added
- **Automatic backups**: Your data is now backed up automatically as you work — no manual action needed
  - Backups are created after every few changes and on app startup (if changes were made)
  - Last 5 backups are kept in `~/Documents/PersonalHub/backups/auto/`
  - Restore from any auto-backup via Backup & Restore → Automatic Backups section
- **Startup integrity check**: A warning banner appears if any document files are missing, with a link to Backup & Restore to investigate
- **Cascading document cleanup**: Deleting a vehicle service entry now properly removes its attached document files (previously left orphaned files on disk)

### Fixed
- **Property panel**: Maintenance item and history edits from the details view modal now persist to storage immediately (previously changes were silently lost unless the user also saved the entire property form)

## [1.0.19] - 2026-06-09

### Security
- **Master password protection hardened**: The redundant SHA-256 password hash previously stored in local app data has been removed — it was an unnecessary fast offline guessing target. The password is now verified solely by unwrapping the key file (PBKDF2, 100k iterations). Any legacy hash is automatically deleted on startup.
- **Content-Security-Policy** added in production builds, restricting the app to local resources and blocking remote scripts/network connections.
- **Navigation hardening**: External links now open in your system browser; the app window can no longer be navigated away to remote pages.
- **File-access hardening**: Internal file operations are now confined to the PersonalHub data and documents folders (path-traversal protection).
- **Dependencies**: Updated to resolve all 19 known dependency advisories.

### Changed
- **Vehicles panel**: Removed the "Total Service Costs" summary stat from the header (it aggregated across all vehicles, misrepresenting old/sold cars as an ongoing cost). Per-vehicle service costs remain in each vehicle's Service History.

### Removed
- Internal cleanup: deleted unused legacy components and stale files (no user-facing change).

## [1.0.8] - 2026-02-05

### Fixed
- **Holiday Plans**: Car hire total cost now included in overall holiday cost calculation
- **Holiday Plans**: Car hire section now included in print summary
- **Pensions panel**: Fixed click propagation bug where clicking in edit form fields opened the details modal
- **Pensions panel**: Scroll position now preserved after saving edits (no longer jumps to top)
- **Update checker**: Now works for .deb package installs (directs to GitHub releases page)

### Changed
- **Pensions panel**: Notes text areas now vertically resizable

### Added
- **macOS build**: Added macOS support (.zip distribution)
- **Installation guide**: New `docs/INSTALLATION.md` with platform-specific instructions
- **AppStream metadata**: Added `com.personalhub.app.metainfo.xml` for Linux software center integration (App Details)

## [1.0.7] - 2026-02-03

### Fixed
- **Panel visibility persistence**: User visibility preferences now persist across backup/restore operations
  - Hidden panels no longer reset to defaults after restore
  - Panel usage statistics also preserved
- **Line break display in notes**: Fixed whitespace handling across all panels (7 panels, 10 locations)
  - Holiday Plans: travel, accommodation, car hire, itinerary, activities notes
  - Pets: insurance notes
  - Certificates: certificate notes in list view
  - Medical History: provider notes
  - Property: maintenance entry notes
  - Password Manager: entry notes
  - Virtual High Street: entry notes
- **Application icon on Ubuntu 24.04**: Fixed icon transparency and display issues

### Added
- **Search finds hidden panels**: Search bar now searches ALL panels regardless of visibility
  - Hidden panels shown in search results with "Hidden" badge
  - Info message: "Searching all panels (including hidden ones)"
- **Holiday Plans**: Accommodation balance payment tracking with reminders
- **Windows icon file** for electron-builder

### Changed
- Panel color gradients unified for consistent visual design

## [1.0.6] - 2026-02-02

### Added
- Help menu with About, Release Notes, Check for Updates, Report an Issue
- Alert badges on Pet section headers (Vaccinations, Vet Visits, Insurance) to show which section has overdue/due soon items
- "Mark as complete" button for follow-up dates (Health, Dental, Pets panels)
- Colored accent bars on dashboard panel cards for visual distinction
- Panels with reminders now auto-show on dashboard even if hidden in settings
- Property panel: Maintenance History now visible in View mode (not just Edit)
- Holiday Plans: Edit/Delete functionality for Notes & Documents section
- Demo data generator script for screenshots (scripts/generate-demo-data.cjs)
- Screenshots in README showcasing app features

## [1.0.5] - 2026-02-01

### Fixed
- PDF viewer now scrolls properly when zoomed in (min-h-0 flexbox fix)
- Search input text now visible in Certificate and Education panels
- AppImage documentation updated with --disable-gpu flag

### Changed
- Reorganized documentation (moved DESIGN_SYSTEM.md, TECHNICAL_NOTES.md to docs/)
- Removed obsolete migration documentation files
- Updated todo.md with current state

## [1.0.4] - 2026-01-31

### Added
- My Files panel with custom categories (replaces Photos panel)
- Hourly update checks for long-running sessions
- Update notifications now appear in the GUI

### Fixed
- Update notification timing (waits for React to mount)

## [1.0.3] - 2026-01-31

### Fixed
- Minor update notification improvements

## [1.0.2] - 2026-01-31

### Added
- My Files panel initial implementation

## [1.0.1] - 2026-01-31

### Added
- Version number display on main page

## [1.0.0] - 2026-01-31

### Added
- Initial public release
- Auto-updates via electron-updater
- GitHub releases distribution
- Linux packages (.deb, AppImage)

### Features
- 14 data management panels
- AES-256-GCM encryption with master password
- Automatic backup system
- Key Dates dashboard with reminders
- PDF.js viewer (avoids font enumeration delays)
- Smart panel ordering based on usage and alerts
