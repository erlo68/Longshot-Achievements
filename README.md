**Requires Longshot 4.2.0+ or nightly 1542+ and Launcher 2.0.0+ (2.2.0+ for the catalog).**

For full controller navigation in the Mods tab, use Longshot nightly 1895 or later. It includes the [controller scrolling fix](https://git.magicbean.dev/MagicBeanDev/Longshot/pulls/4492).

<p align="center">
  <img src="mod/media/icon.png" width="104" height="104" alt="Faceted Gold Rupee">
</p>

<h1 align="center">Achievements for Longshot</h1>

<p align="center">
  <strong>102 milestones · 56 time medals · 1 Gold Rupee</strong><br>
  <a href="https://github.com/erlo68/Longshot-Achievements/releases/latest">Download the latest release</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#for-mod-authors">Mod API</a> ·
  <a href="DEVELOPMENT.md">Development notes</a>
</p>

Open the pause menu to see what you’ve earned, what you’ve missed and which boss time to beat next. **Achievements** adds a tab between **Items** and **System**. It works with existing saves and keeps your unlocks across every save slot in the same Longshot profile.

![The Achievements tab showing 45 of 159 unlocked, a Bomb Bag detail card and three Rupee columns](mod/media/achievements.png)

## Installation

1. Install **Achievements** from the launcher catalog or download the `.lsmod` from [Releases](https://github.com/erlo68/Longshot-Achievements/releases/latest) and choose **Mods → Add mods → Add a file**.
2. Review the permissions, enable **Achievements** and load your save. Open the pause menu and select **Achievements**.

The mod ID is `erlo68/achievements`. You can also browse the paged catalog and change settings under **Insert → Mods → Achievements**.

## What counts toward Gold?

| Goal | Count | What to do |
| --- | ---: | --- |
| Milestones | 102 | Defeat bosses and minibosses, acquire tools and equipment, learn songs and complete collections and side quests. |
| Gold Time medals | 28 | Meet the first time target in each rematch and trial to earn a Blue Rupee. |
| Master Time medals | 28 | Meet the faster target to earn a Red Rupee. A Master run awards both medals. |
| Gold Rupee | 1 | Earn all 158 built-in milestones and medals. This is achievement 159. |

Track progress toward full hearts, every bottle, all the Great Fairies, Magic Beans, Fairy Thoughts, Gold Skulltula Tokens and the mask trading quest. Hidden achievements show hints until you uncover them. Equipment can count from a chest, a shop purchase or items already present in an older save.

### Hall of Fallen Foes

The **25 rematches** unlock their medal goals after the corresponding story victories. The **Trial of the Spiritual Stones**, **Trial of the Five Sages** and **Trial of the Hero of Time** each need a clear and a recorded best.

The detail card compares your best time with the target. It shows hundredths of a second, and the medal check uses the full saved time. For example, finishing the Trial of the Spiritual Stones in **02:30.00** earns both medals. At **02:30.01** you earn Gold Time only.

## Controls

| Action | How |
| --- | --- |
| Filter the catalog | Choose **All**, **Unlocked** or **Locked** in the sidebar. |
| Move between tiers | Press Left or Right. The Green, Blue and Red lists scroll independently. |
| Browse a column | Tap Up or Down for one row. Hold the D-pad or left stick to accelerate. |
| Use a mouse | Click a filter or row. Turn the wheel over a column to scroll it. |
| Return to the game | Use the usual pause menu controls to switch tabs or go back. |

## Unlock notifications

A Rupee badge and the achievement name appear on the HUD. If several unlock together, the mod groups them by tier. The final Gold Rupee stays on screen a little longer.

In **Toast Settings**, select any of the four corners, choose from three sizes and three durations, and toggle animation and descriptions independently. Switch off notifications to track silently. You can preview all four Rupee colors without awarding anything, even when notifications are off.

![Toast Settings with previews for each Rupee tier and controls for position, size, duration, animation and descriptions](mod/media/toast-settings.png)

## Saves and languages

- Load an existing save to credit progress the game still records. Events with no remaining evidence in the save cannot be reconstructed.
- The pause tab uses `game.pauseMenu.addPage`. If it’s unavailable, use **Insert → Mods → Achievements**. Without inventory counts (`items.held`), the mod still checks saved progress, chests and purchases. Goals that depend solely on inventory stay locked until the game can confirm them.
- Earned achievements belong to the launcher profile. Counters and best times reflect the current save. Disabling tracking hides the tab and keeps earned achievements.
- This external mod has its own storage. It does not import the earlier prototype’s private achievement history or change inventory, story flags or best times.
- The interface supports **14 languages and regional variants** — English, French, German, Italian, Japanese, Korean, Dutch, Polish, Brazilian Portuguese, Russian, Spanish (Spain and Latin America) and Chinese (Simplified and Traditional).

## Permissions

| Permission | Purpose |
| --- | --- |
| `state.read`, `items.read`, `content.read` | Read progress, saved times, item and chest checks, collectible locations and localized names. |
| `storage` | Remember profile unlocks and save-specific purchases. |
| `ui.pausemenu`, `ui.settings`, `ui.hud` | Draw the pause tab, settings catalog and notifications. |
| `input.read` | Detect held D-pad and stick directions while a Rupee column has focus. |

## For mod authors

Other mods can contribute Green, Blue and Red achievements with custom titles, descriptions, hints, hidden goals and counters. They appear with a **Mod Achievement** label and never change the Gold Rupee requirements.

Declare `erlo68/achievements` as a dependency in your [manifest](mod/test/fixtures/achievement-registration/mod.toml). Register a stable local ID, then report the absolute count when your progress changes.

```ts
import { register, reportProgress } from "mod:erlo68/achievements";

async function registerGoal(rupees: number) {
  await register({
    id: "ten-rupees",
    tier: "blue",
    title: "Carry Ten Rupees",
    description: "Carry ten rupees at the same time.",
    target: 10,
  });
  await reportProgress("ten-rupees", rupees);
}
```

See the [working example](mod/test/fixtures/achievement-registration/src/main.ts), [API declarations](mod/mod.d.ts) and [build and test notes](DEVELOPMENT.md).

## Credits and license

Adapted from [Longshot’s original Achievements work](https://git.magicbean.dev/MagicBeanDev/Longshot/pulls/3584) under [GPL-3.0-or-later](LICENSE). The original branch credits Ocarina Atlas v2.6.0 for collectible cross-checks and cites the [medal table](https://gamewith.ai/legend-of-zelda-ocarina-of-time/en/bosses), [Iron Knuckle](https://gamewith.ai/legend-of-zelda-ocarina-of-time/en/bosses/iron-knuckle) and [gauntlet targets](https://gamewith.ai/legend-of-zelda-ocarina-of-time/en/articles/hall-of-fallen-foes).
