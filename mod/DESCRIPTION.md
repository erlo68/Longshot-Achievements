Open **Achievements** between **Items** and **System** in the pause menu. Pick up where your current save leaves off, check which collectibles you’re missing or see how close your best time is to a Master medal.

**Use Longshot nightly 1542 or later, or a stable release after 4.1.0 that includes saved-time support.** Stable 4.1.0 and older nightlies lack `game.flags.getFloat`, which Achievements now requires to load.

# Earn the Gold Rupee

Earn **102 milestones** and **56 time medals** to unlock the **Gold Rupee** as achievement 159.

- **Story and equipment** — Defeat bosses and minibosses, collect tools and equipment, learn songs and find every bottle.
- **Exploration and side quests** — Visit the Great Fairies, trade masks, plant Magic Beans and find Fairy Thoughts.
- **Collection goals** — Follow live counters for heart upgrades, Gold Skulltula Tokens and other sets. Select a hidden achievement for a hint without revealing its name.

# Beat the clock

Take on **25 rematches** in the Hall of Fallen Foes and the **three trials** of the Spiritual Stones, Five Sages and Hero of Time. Each challenge has two medals.

- **Blue Rupee · Gold Time** — Meet the first target.
- **Red Rupee · Master Time** — Meet the faster target to earn both medals in one run.

The detail card shows your saved best to the hundredth of a second alongside the target. Rematch medals appear after the corresponding story victory. Each trial needs both a clear and a recorded best.

# Find your next goal

- Filter by **All**, **Unlocked** or **Locked**. Move left and right between independently scrolling Green, Blue and Red columns.
- Tap Up or Down to move one row. Hold the D-pad or left stick to scroll faster. With a mouse, click a row or filter and use the wheel over the column you want to scroll.
- Open **Insert → Mods → Achievements** for a paged catalog, even on builds without pause pages (`game.pauseMenu.addPage`).

# Make notifications your own

Unlocks appear on the HUD with a Rupee badge. When several unlock together, the mod groups them by tier.

In **Toast Settings**, choose any screen corner, one of three sizes and one of three durations. Toggle descriptions, animation and notifications independently. Preview all four Rupee colors without earning an achievement, even with notifications off.

# Saves, languages and other mods

- **Existing saves** get credit for milestones and times the game still records. Unlocks stay with your Longshot profile across slots. Counters and best times follow the active save.
- **Inventory checks** use `items.held` when available. Without it, saved flags, chests and purchases still count. Goals that rely solely on inventory stay locked until the game can confirm them.
- **Turning off tracking** hides the page and keeps your unlocks. The mod leaves inventory, story flags and best times untouched.
- **14 languages** are included. Boss names follow the game’s language where available.
- **Other mods** can register achievements with their own goals, counters and hints. These are labeled separately and never count toward the Gold Rupee.

[Installation and controls](https://github.com/erlo68/Longshot-Achievements#installation) · [Guide for mod authors](https://github.com/erlo68/Longshot-Achievements#for-mod-authors)
