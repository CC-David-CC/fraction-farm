# Fraction Farm

Educational fraction arithmetic puzzle where players plant and divide crops across fractionally partitioned fields.

![Gameplay in a desktop WebOS window](docs/desktop.png)

[Phone view](docs/phone.png) · [Game rules](docs/CORE-RULES.md)

The earlier release candidate opened from Games → Learning & Strategy. The browser check played a turn and closed the window on phone, 1080p and 4K layouts. These screenshots show synthetic gameplay.

Run the native suite in the WebOS npm workspace with `node --test tests/*.test.mjs` from this directory.

Use **Game files → Save** to keep a round as `.fraction-farm.json`. Open that file from WebOS Files to continue playing. Anon files last for this browser tab. Register before leaving to keep them in your account.

## Playing a round

Choose Grade 4 or Grade 5, then select the last field piece you want shaded.
**Shade one** and **Clear one** provide larger controls for narrow pieces.
Confirm the shaded amount to advance. A missed answer shows a worked example
and offers another question on the same plot. **Hint** removes one wrong
answer on multiple-choice questions. Harvest all 12 plots to see your stars.

## Save compatibility and testing

The core-2 file format is unchanged. The reader accepts reduced whole numbers
and recovers an earlier ordering question that could omit the correct option.
See [the recovery rules](docs/CORE-RULES.md) for the exact conditions.

Native Node tests check each plot, recovery, hints and both grades. These tests
use no graphics device. See the separate browser results below.

**New Field**, changing grade and **Plant Another Season** start an untitled
game. If you have unsaved progress, choose Cancel to keep playing or Discard
to start over. Your previous file stays available in Files. Choose a new
name when saving the next field. Save any new progress before transferring
your workspace.

### WebOS compatibility check, 2026-12-15

Fraction Farm ran in a private Chromium preview on the WebOS desktop using
both NVIDIA RTX PRO 6000 and SwiftShader software rendering. The game uses
DOM controls and does not need hardware acceleration for the tested tasks.
The tests checked the renderer independently with WebGL readbacks.
Guest sessions at 390, 820 and 1366 CSS pixels saved, reopened and
completed all 12 plots. After a grade change, saving a new field kept
the original file byte-for-byte intact. A registered session saved at
plot 9 on NVIDIA and a fresh software session reopened it and finished.
Touch was emulated. Physical touchscreens, Intel graphics and agent
commands remain unverified.
