# Pokemon Soulmate

A browser-based tracker for two-player Pokemon Soul-Link Nuzlocke runs.

Create a run from a known game in `static/data/games.json` or start a Free run
with a manually selected generation. Known games provide version choices and
location-specific Pokemon suggestions. Run rules control duplicate species,
type restrictions, and random encounter suggestions.

Runs are saved in the browser's local storage. Use Manage Runs to switch between
saves, export a run as JSON, or import a previously exported run. Runs track
their last-played date and progress status (`in_progress`, `lost`, or `won`) and
are listed from most recently played to oldest. Open the project through a
local web server (for example, VS Code Live Server); browser modules and local
JSON data cannot be loaded by opening `index.html` directly with `file://`.

To edit a run together, open the same hosted app on both devices. The run owner
chooses **Host current run** and shares the displayed Peer ID; one other player
enters that ID and joins. The host's browser saves the shared run, while the
guest's edits are sent live and are not saved on the guest's device. The guest's
local runs are restored after disconnecting. Live editing uses PeerJS public
signaling and requires internet access plus HTTPS (localhost is also supported).
Only share the Peer ID with the intended player. Edits to separate fields are
merged; if both players change the same field, the most recently received edit
wins.
