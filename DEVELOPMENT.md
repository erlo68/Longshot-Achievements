# Developing Achievements

## What moved out of the game

The source is [PR 3584](https://git.magicbean.dev/MagicBeanDev/Longshot/pulls/3584) at `a98af74d`. The target includes [the merged pause page API](https://git.magicbean.dev/MagicBeanDev/Longshot/pulls/3977).

| Responsibility | Earlier implementation | External mod |
| --- | --- | --- |
| Tab, header, transitions and Back | Native `game-core/menus`, `pause_buttons/native_panel.rs`, `menu_input.rs`, `pauseMenu.achievementTab`, `showPauseTab`, the HUD strip and fallback window | [main.tsx](mod/src/main.tsx) registers one `createPausePage`, mounts the body, updates its data and controls visibility. Longshot draws the frame and handles Back. |
| Pane layout and input | `pausePanelGeometry`, `PauseParchment`, native button rectangles, custom focus groups and row alignment | [browser.tsx](mod/src/browser.tsx) uses four aligned virtual lists, relative sizing, independent scroll positions and the public focus and range events. |
| Catalog and presentation | `AchievementBrowser`, tier lists, detail cards, hidden hints, toast settings, badges and previews | [browser.tsx](mod/src/browser.tsx), [toast.tsx](mod/src/toast.tsx) and [14 translations](mod/strings) |
| Save checks | Private hash readers, a native purchase ledger and item events | [Named flag mapping](mod/src/flag-names.ts), [save reads](mod/src/save-flags.ts), [chest and collectible discovery](mod/src/rewards.ts) and public item events in [main.tsx](mod/src/main.tsx) |
| Rules | Rupee tiers, timed challenges, collection totals, mod-defined achievements and Gold | [Catalog](mod/src/catalog.ts), [boss challenges](mod/src/boss-challenges.ts) and [registration API](mod/src/index.ts) |

## Compatibility details

- The manifest requests `state.read`, `items.read`, `content.read`, `storage`, `ui.hud`, `ui.settings`, `ui.pausemenu` and `input.read`. The mod reads directions only while a Rupee column has focus. There are no native patches, game hooks, direct memory permissions or game-state writes.
- Of the 126 non-timing keys, 115 map to public names for `flags.getMany`. Ten bean plots use `longshot/progress`. Twinrova uses the original alternative `Step_SageOfSpirit` check at Step10 or Complete. Its other defeat flag has no published name.
- Shop purchases use `items.granted` with reason `bought`. Purchases awaiting a load are applied only when its playthrough ID matches. Longshot takes a save snapshot before delivering callbacks. A purchase delivered after that snapshot can still earn the profile achievement, but its receipt goes into the next save. Equipment still held on reload also counts.
- Left and Right use the selected row's centre. Longshot reports a range of rows, so the mod uses the nightly's 100-pixel wheel step and controller scroll positions to locate each column. Alignment can be off by a row during a glide or at the bottom of a short filtered list where different offsets report the same range. A quick Confirm within 300 ms of a step can also look like a mouse click.
- [Longshot PR 4037](https://git.magicbean.dev/MagicBeanDev/Longshot/pulls/4037) added `game.flags.getFloat` under `state.read` in nightly 1542. The manifest requires that feature so newer nightlies and compatible stable releases after 4.1.0 can load the mod. The mod reads recorded-time switches in a batch and checks positive finite best times on save and map changes and once a second in the Hall.
- The signed nightly 1542 compatibility record omits two services that depend on the running game. The mod checks both with `has()` at startup. The Mods catalog works without `game.pauseMenu.addPage`, and missing `items.held` counts remain unknown. In particular, a missing count cannot serve as evidence of an empty heart piece meter.
- Rematch `BestTimeFrame` values use 60 units per second. On nightly 1542 the Hall displayed 1,110 as 00:18.50, 915 as 00:15.25 and 1,111 as 00:18.51 in isolated test saves. The detail card truncates hundredths the same way.
- Gauntlets use the owl statue's `ResultMinute`, `ResultSecond` and `ResultMilliSecond` fields. The last field counts hundredths. The Spiritual Stones prompt showed 02:13.47 for 2, 13 and 47. Changing `BossrushBestTime_01` alone left the prompt at 30:00.00.
- Other mods can import `register` and `reportProgress` from `mod:erlo68/achievements` after declaring a dependency. The nightly exposes `mods.caller()` and `mods.running()`. A stop and restart between polls cannot be distinguished by instance ID.

## Checks

From this directory, use the same nightly's builder.

```powershell
Longshot.exe mod types ./mod --lib
Longshot.exe mod check ./mod --types
Longshot.exe mod test ./mod
Longshot.exe mod pack ./mod --out ./erlo68.achievements_0.3.4.lsmod
```

The [test suite](mod/test) includes navigation, mouse input, language changes, placement events, purchased equipment, save changes, fractional cutoffs, all 56 timed medals, Gold eligibility, toast rendering and external registrations. Three tests require the running game, including a check of all 65 record flags.
