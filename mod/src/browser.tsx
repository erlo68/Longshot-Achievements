import { t } from "longshot/i18n";
import { pad } from "longshot/input";
import { now } from "longshot/time";
import { Box, List, Scroll, settingSpec, styles, Text, useEvent, useFrame, useRef, useSetting, useState } from "longshot/ui";
import type { PausePage } from "longshot/ui";
import { Checkbox, Choice } from "longshot/ui/kit";
import { countsTowardGold, goldId } from "./catalog.ts";
import { canReadBossTimes } from "./save-flags.ts";
import type { Achievement, RupeeTier } from "./catalog.ts";
import { bossActorName, bossMedalId, bossStoryId, bossTime, formattedBossTime, medalTargetSeconds } from "./boss-challenges.ts";
import type { BossNames, BossTimes } from "./boss-challenges.ts";
import { palette, RupeeBadge, rupeeTiers, ToastPreviewButtons } from "./toast.tsx";

const regularTiers = rupeeTiers.filter((tier) => tier !== "gold");

const toastOptions = ["notifications", "toast_corner", "toast_size", "toast_duration", "toast_animation", "toast_details"] as const;
const cream = "#fff4d6";
const brass = "#d9b677";
const rowHeight = 65;
const filterHeight = 84;
const filters = ["all", "unlocked", "locked", "settings"] as const;
const s = styles({
  body: { flexDirection: "row", size: { width: "100%", height: "100%" }, gap: 24, padding: 18, color: cream, fontSize: 24 },
  sidebar: { flexDirection: "column", size: { width: "21%" }, flexShrink: 0, gap: 14 },
  filter: {
    justifyContent: "center", alignItems: "center", background: "#251e18d9", border: 1, borderColor: "#ab8b5570",
    borderRadius: 5, size: { height: 72 }, padding: 6, color: cream, fontSize: 26,
    hover: { background: "#715937" },
  },
  chosen: { background: "#654b26", borderColor: brass },
  cursor: { borderColor: cream, border: 3 },
  filterSlot: { justifyContent: "center", flexDirection: "column", size: { height: filterHeight } },
  gold: { background: "#191611ed", border: 1, borderColor: "#d9b677ad", borderRadius: 6, size: { height: 206 }, flexShrink: 0, justifyContent: "center", alignItems: "center", flexDirection: "column", gap: 8, padding: 10, color: brass },
  centered: { textAlign: "center" },
  fill: { flexGrow: 1, flexBasis: 0, minSize: { width: 0, height: 0 } },
  panel: { flexDirection: "column", gap: 14 },
  columns: { flexDirection: "row", gap: 14 },
  column: { flexDirection: "column", background: "#100f0ecc", borderRadius: 6, border: 1, borderColor: "#d9b67770" },
  tier: { size: { height: 56 }, flexDirection: "row", alignItems: "center", justifyContent: "center", padding: 10, gap: 10, flexShrink: 0 },
  list: { size: { height: 0 } },
  row: {
    flexDirection: "row", alignItems: "center", size: { height: rowHeight }, gap: 6, fontSize: 22,
    padding: { left: 12, right: 20 }, border: { left: 4 }, borderColor: "#00000000",
  },
  selection: { background: "#5e4729", borderColor: brass },
  counter: { flexShrink: 0, fontSize: 19, fontVariantNumeric: "tabular", textAlign: "end" },
  muted: { color: "#c5b99f" },
  accent: { color: brass, fontSize: 19 },
  details: {
    flexDirection: "row", alignItems: "center", padding: 18, gap: 14, flexShrink: 0, size: { height: 206 },
    borderRadius: 6, background: "#191611ed", border: 1, borderColor: "#d9b677ad", fontSize: 22,
  },
  tierLabel: { textWrapMode: "noWrap", flexShrink: 0 },
  detailLabel: { size: { width: "100%" } },
  heading: { fontWeight: 700, fontSize: 30, color: cream },
  copy: { flexDirection: "column", gap: 4, flexGrow: 1, flexBasis: 0, minSize: { width: 0 } },
  name: { fontWeight: 700 },
  card: { flexDirection: "column", gap: "$space.1", padding: "$space.3", background: "$surfaceRaised", borderRadius: "$radius" },
  settings: { flexDirection: "column", gap: 16, padding: 22, background: "#191611ed", borderRadius: 6 },
  toastChoiceRow: { flexDirection: "column", gap: 4 },
  toastLabel: { color: brass, fontSize: 22 },
  choice: { color: cream },
});

export function title(id: string, displayText?: string): string {
  return displayText ?? t("achievement." + id + ".title");
}

export function description(id: string, target?: number, displayText?: string): string {
  return displayText ?? t("achievement." + id + ".description", target === undefined ? undefined : { target });
}

export function selectedAchievementTitle(entry: Achievement, name: string): string {
  return countsTowardGold(entry) ? name : t("{name} (Mod Achievement)", { name });
}

function hiddenHint(entry: Achievement): string {
  if (entry.bossTiming?.challenge.storyClear) return t("bossTime.reveal");
  if (entry.text) return entry.text.hint ?? t("hidden.description");
  const key = entry.bossStory ? "bossStory.hint." + entry.bossStory.id : "achievement." + entry.id + ".hint";
  const hint = t(key);
  return hint !== key && hint.trim() ? hint : t("hidden.description");
}

export function isHidden(entry: Achievement, earned: ReadonlySet<string>): boolean {
  const boss = entry.bossTiming?.challenge;
  if (boss?.storyClear) return !earned.has(bossStoryId(boss));
  return entry.hidden === true && !earned.has(entry.id);
}

export function achievementTitle(entry: Achievement, actorName?: string): string {
  const timing = entry.bossTiming;
  const challenge = entry.bossStory ?? timing?.challenge;
  if (!challenge) return title(entry.id, entry.text?.title);
  let name = challenge.name;
  if (challenge.actor) name = actorName ?? name;
  else name = t("bossTime.trial." + challenge.id);
  if (challenge.variant) name = t("bossTime.variantName", { name, variant: t("bossTime.variant." + challenge.variant) });
  return t(timing ? "bossTime.title." + timing.medal : "bossStory.title", { name });
}

export function achievementDescription(entry: Achievement): string {
  if (entry.bossStory) return t("bossStory.description");
  return entry.bossTiming
    ? t("bossTime.goal." + entry.bossTiming.medal)
    : description(entry.id, entry.target, entry.text?.description);
}

function entryTitle(entry: Achievement, earned: ReadonlySet<string>, time?: number, actorName?: string): string {
  if (isHidden(entry, earned)) return t("hidden.title");
  const timing = entry.bossTiming;
  if (timing && !timing.challenge.storyClear && time === undefined
    && !earned.has(entry.id) && !earned.has(bossMedalId(timing.challenge, "gold"))) {
    const name = t("bossTime.hiddenTrial");
    return t("bossTime.title." + timing.medal, { name });
  }
  return achievementTitle(entry, actorName);
}


export function achievementCard(
  entry: Achievement, earned: ReadonlySet<string>, progress: ReadonlyMap<string, number>,
  time?: number, actorName?: string, inPause = false,
) {
  const hidden = isHidden(entry, earned);
  const name = entryTitle(entry, earned, time, actorName);
  const counter = rowCounter(entry, { earned, progress });
  const pending = !canReadBossTimes && entry.bossTiming && !earned.has(entry.id);
  const copy = (
    <>
      <Text style={[s.tierLabel, s.detailLabel, { color: palette[entry.tier].light }]} maxLines={1}>{t("tier." + entry.tier)}</Text>
      <Text style={inPause ? s.heading : s.name} maxLines={inPause ? 1 : undefined}>
        {inPause ? selectedAchievementTitle(entry, name) : name}
      </Text>
      <Text maxLines={inPause ? 2 : undefined}>{hidden ? hiddenHint(entry) : achievementDescription(entry)}</Text>
      {!hidden && entry.bossTiming && (
        <Text>{t("bossTime.comparison", {
          time: formattedBossTime(time), target: formattedBossTime(medalTargetSeconds(entry.bossTiming), false),
        })}</Text>
      )}
      {pending && <Text style={s.accent}>{t("bossTime.unavailable")}</Text>}
      {counter && <Text>{t("count", counter)}</Text>}
    </>
  );
  return inPause ? (
    <Box style={s.details}>
      <Box style={s.copy}>{copy}</Box>
      <RupeeBadge tier={entry.tier} size={104} locked={!earned.has(entry.id)} />
    </Box>
  ) : <Box style={s.card}>{copy}</Box>;
}

type AchievementProgress = {
  earned: ReadonlySet<string>;
  progress: ReadonlyMap<string, number>;
  bossTimes?: BossTimes;
  bossNames?: BossNames;
};

export function rowCounter(entry: Achievement, { earned, progress }: AchievementProgress) {
  if (!entry.track || isHidden(entry, earned)) return null;
  const target = entry.target ?? 1;
  const count = progress.get(entry.id);
  return { current: count === undefined ? "—" : Math.min(count, target), target };
}

function ToastOption({ id }: { id: (typeof toastOptions)[number] }) {
  const [value, setValue] = useSetting(id);
  const spec = settingSpec(id);
  if (!spec) return null;
  if (typeof value === "boolean") {
    return <Checkbox label={t("pause.toast." + id)} value={value} onChange={(on) => setValue(on)} />;
  }
  if (typeof value !== "number" || !spec.options) return null;
  const label = t("pause.toast." + id);
  return (
    <Box style={s.toastChoiceRow}>
      <Text style={s.toastLabel}>{label}</Text>
      <Choice label={label} style={s.choice} options={spec.options.map((option) => t(option))} value={value} onChange={(next) => setValue(next as typeof value)} />
    </Box>
  );
}


export type AchievementView = AchievementProgress & { entries: readonly Achievement[] };
type Filter = typeof filters[number];

// List reports its rendered range with spare rows on both sides. Calibrate at
// the top, then keep the last controller reveal as the wheel's starting point.
function makeViewport() {
  return {
    initialEnd: 0, first: 0, last: 0, height: 0, generation: 0,
    anchor: 0, beforeStep: undefined as { anchor: number; at: number } | undefined,
  };
}
type Viewport = ReturnType<typeof makeViewport>;
function viewports() {
  return { green: makeViewport(), blue: makeViewport(), red: makeViewport() };
}

// Longshot's wheel travels 100 virtual pixels per notch. A range spans at
// most one 65px row of possible offsets, so at most one resting point fits.
const wheelTravel = 100;
const clickWindowMs = 300;
function scrollOffset(view: Viewport, count: number) {
  const { initialEnd, first, last, height, anchor } = view;
  if (!initialEnd || !height || count * rowHeight <= height) return 0;
  const spare = initialEnd - Math.ceil(height / rowHeight);
  // The range rounds its first row down and its end up. The first can
  // saturate at zero even when part of the list has scrolled out of view.
  const end = (last - spare) * rowHeight - height;
  const next = (first + spare + 1) * rowHeight;
  const limit = count * rowHeight - height;
  const low = Math.max(end - rowHeight, first ? next - rowHeight : 0);
  const high = Math.min(end, next, limit);
  const middle = (low + high) / 2;
  const resting = anchor + Math.round((middle - anchor) / wheelTravel) * wheelTravel;
  // The glide can stop a fraction of a pixel either side of a row boundary.
  // Zero, however, always shows the initial range.
  if (resting > 0 && resting >= low && resting <= high) return resting;
  // A fling can still be in motion, or have stopped against an edge.
  if (last === initialEnd) return 0;
  if (high === limit && limit < next) return limit;
  return middle;
}

function updateRange(view: Viewport, first: number, last: number, count: number) {
  if (!view.initialEnd) view.initialEnd = last;
  view.first = first;
  view.last = last;
  view.beforeStep = undefined;
  // A fling can stop against an edge between notches. In a short list the
  // final row can show before the bottom, so prefer a wheel stop that fits.
  const visibleEnd = last - view.initialEnd + Math.ceil(view.height / rowHeight);
  if (view.height && (last === view.initialEnd || visibleEnd === count)) {
    const offset = scrollOffset(view, count);
    if (offset === 0 || offset === count * rowHeight - view.height) view.anchor = offset;
  }
}

function selectRow(view: Viewport, count: number, previous: number, index: number) {
  view.beforeStep = undefined;
  // Up/Down reveals one adjacent row. A small reveal may keep the same range.
  if (previous < 0 || Math.abs(index - previous) !== 1) return;
  const offset = scrollOffset(view, count);
  const top = index * rowHeight;
  const target = Math.min(top, Math.max(offset, top + rowHeight - view.height));
  if (target !== offset) {
    // A pointer click sends a change followed by a press without scrolling.
    view.beforeStep = { anchor: view.anchor, at: now() };
    view.anchor = target;
  }
}

function alignedIndex(view: Viewport, y: number, count: number) {
  const local = Math.max(0, Math.min(y, view.height - 1));
  return Math.min(count - 1, Math.floor((scrollOffset(view, count) + local) / rowHeight));
}

function verticalDirection(previous: number) {
  const { buttons, left } = pad.state();
  if (buttons.dpadLeft || buttons.dpadRight) return 0;
  if (buttons.dpadUp || buttons.dpadDown) return Number(buttons.dpadDown) - Number(buttons.dpadUp);
  // Match Longshot's left-stick thresholds, with positive Y pointing up.
  if (-left.y * previous > 0.3) return previous;
  return Math.abs(left.y) > 0.5 && Math.abs(left.y) >= Math.abs(left.x) ? -Math.sign(left.y) : 0;
}

// Mount only while a tier has focus. Longshot already moves once on press.
function HeldDirection({ onStep, onStop }: { onStep: (direction: number) => void; onStop: () => void }) {
  const hold = useRef({ direction: 0, elapsed: 0, next: 0 });
  useFrame(({ dt }) => {
    const timer = hold.current;
    const direction = verticalDirection(timer.direction);
    if (timer.direction !== direction) {
      if (timer.direction) onStop();
      hold.current = { direction, elapsed: 0, next: 0.32 };
      return;
    }
    if (!direction) return;
    timer.elapsed += Math.min(dt, 0.1);
    if (timer.elapsed < timer.next) return;
    timer.next += timer.elapsed < 1 ? 0.09 : 0.05;
    onStep(direction);
  });
  return null;
}

export function AchievementBrowser({ entries, earned, progress, bossNames, bossTimes, page }: AchievementView & { page: PausePage }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | undefined>(undefined);
  const [sidebarRow, setSidebarRow] = useState(0);
  const [focus, setFocus] = useState<RupeeTier | "sidebar" | undefined>("sidebar");
  const onSidebar = focus === "sidebar";
  const views = useRef(viewports());
  const [follow, setFollow] = useState<{ tier: RupeeTier; end: number } | undefined>(undefined);
  const unlocked = entries.filter(entry => earned.has(entry.id));
  const visible = filter === "unlocked" ? unlocked : filter === "locked" ? entries.filter(entry => !earned.has(entry.id)) : entries;
  const groups = regularTiers.map(tier => ({ tier, rows: visible.filter(entry => entry.tier === tier) }));
  const detail = visible.find(entry => entry.id === selected) ?? groups.find(group => group.rows.length)?.rows[0];
  const gold = earned.has(goldId);
  function leaveColumn() {
    setFocus(undefined);
    setFollow(undefined);
  }
  useEvent(page.onExit, leaveColumn);
  function repeatStep(direction: number) {
    const column = groups.find(group => group.tier === focus);
    if (!column || detail?.tier !== column.tier || !page.isActive()) return;
    const { rows, tier } = column;
    const next = rows.findIndex(row => row.id === detail.id) + direction;
    if (!rows[next]) return;
    const view = views.current[tier];
    const capacity = Math.max(1, Math.floor(view.height / rowHeight));
    const offset = scrollOffset(view, rows.length);
    const below = (next + 1) * rowHeight > offset + view.height;
    // List reveals a row on native navigation only. While repeating past a
    // viewport edge, follow a prefix ending at the last row we want in view.
    if (follow || next * rowHeight < offset || below) {
      // Scrolling away from the end disables following on that List. Start a
      // fresh follower when advancing. Moving up just shortens the visible range.
      if (!follow && below) view.generation++;
      const end = Math.min(rows.length, direction > 0 ? next + 1 : next + capacity);
      view.beforeStep = undefined;
      view.anchor = Math.max(0, end * rowHeight - view.height);
      setFollow({ tier, end });
    }
    setSelected(rows[next].id);
  }
  const labels = {
    all: t("pause.allProgress", { name: t("all"), unlocked: unlocked.length + Number(gold), total: entries.length + 1 }),
    unlocked: t("browser.tab", { name: t("unlocked"), count: unlocked.length }),
    locked: t("browser.tab", { name: t("locked"), count: entries.length - unlocked.length }),
    settings: t("pause.toastSettings"),
  };
  function enterColumn(tier: RupeeTier, rows: readonly Achievement[]) {
    setFocus(tier);
    if (focus === tier) return;
    let y = (sidebarRow + 0.5) * filterHeight;
    if (!onSidebar && detail) {
      const current = groups.find(group => group.tier === detail.tier);
      const index = current?.rows.findIndex(entry => entry.id === detail.id) ?? 0;
      y = (index + 0.5) * rowHeight - scrollOffset(views.current[detail.tier], current?.rows.length ?? 0);
    }
    setSelected(rows[alignedIndex(views.current[tier], y, rows.length)]?.id);
  }

  return (
    <Box style={s.body}>
      {focus && focus !== "sidebar" && filter !== "settings" &&
        <HeldDirection key={focus} onStep={repeatStep} onStop={() => setFollow(undefined)} />}
      <Box style={s.sidebar}>
        <Box style={s.gold}>
          <RupeeBadge tier="gold" size={88} locked={!gold} />
          <Text style={s.centered} maxLines={2}>{title(goldId)}</Text>
          {!canReadBossTimes && !gold && <Text style={[s.centered, s.accent]} maxLines={2}>{t("bossTime.unavailable")}</Text>}
        </Box>
        {/* All four lists share a vertical centre. At either end, Up and Down stay in that lane. */}
        <Box style={[s.column, s.fill]}>
          <Box style={s.tier}><Text style={s.accent}>{t("browser.title")}</Text></Box>
          <List autoFocus focusKey="achievement-sidebar" label={t("browser.title")}
            style={[s.list, s.fill]} items={filters} itemSize={filterHeight} selected={sidebarRow}
            onFocus={() => setFocus("sidebar")} onBlur={() => setFocus(undefined)}
            onChange={index => setSidebarRow(index)}
            onPress={(key, index) => {
              setSidebarRow(index);
              if (filter !== key) views.current = viewports();
              setSelected(undefined);
              setFilter(key);
            }}
            render={(key, index) => (
              <Box style={s.filterSlot}>
                <Box style={[s.filter, filter === key && s.chosen, onSidebar && sidebarRow === index && s.cursor]}>
                  <Text style={s.centered} maxLines={2}>{labels[key]}</Text>
                </Box>
              </Box>
            )} />
        </Box>
      </Box>
      {filter === "settings" ? (
        <Scroll style={s.fill}>
          <Box style={s.settings}>
            <ToastPreviewButtons />
            {toastOptions.map(id => <ToastOption key={id} id={id} />)}
          </Box>
        </Scroll>
      ) : (
        <Box style={[s.panel, s.fill]}>
          {detail ? achievementCard(detail, earned, progress, bossTime(detail.bossTiming, bossTimes),
            bossActorName(detail.bossStory ?? detail.bossTiming?.challenge, bossNames), true) :
            <Box style={s.details}><Text>{t(filter === "locked" ? "browser.noneLocked" : "browser.noneUnlocked")}</Text></Box>}
          <Box style={[s.columns, s.fill]}>
            {groups.map(({ tier, rows }) => {
              const index = rows.findIndex(entry => entry.id === detail?.id);
              const end = follow?.tier === tier ? follow.end : undefined;
              return (
                <Box key={tier} style={[s.column, s.fill]}>
                  <Box style={s.tier}>
                    <RupeeBadge tier={tier} size={36} />
                    <Text style={[s.tierLabel, { color: palette[tier].light }]} maxLines={1}>{t("browser.tier." + tier)}</Text>
                  </Box>
                  {rows.length > 0 && (
                    <List key={filter + views.current[tier].generation} items={end === undefined ? rows : rows.slice(0, end)}
                      itemSize={rowHeight} keyOf={entry => entry.id}
                      autoFocus={end !== undefined} follow={end === undefined ? "none" : "end"}
                      selected={index < 0 ? undefined : index} style={[s.fill, s.list]}
                      label={t("browser.tier." + tier)} focusKey={"achievements-" + tier}
                      onLayout={({ height }) => {
                        const view = views.current[tier];
                        if (view.height && view.initialEnd) {
                          view.initialEnd += Math.ceil(height / rowHeight) - Math.ceil(view.height / rowHeight);
                        }
                        view.height = height;
                      }}
                      onRange={({ first, last }) => updateRange(views.current[tier], first, last, rows.length)}
                      onFocus={() => enterColumn(tier, rows)}
                      onBlur={() => {
                        views.current[tier].beforeStep = undefined;
                        leaveColumn();
                      }}
                      onChange={(i, entry) => {
                        selectRow(views.current[tier], rows.length, index, i);
                        setSelected(entry.id);
                      }}
                      onPress={entry => {
                        const view = views.current[tier];
                        // Confirm also fires onPress. Only pair a click with a recent change.
                        const step = view.beforeStep;
                        if (step && now() - step.at <= clickWindowMs) view.anchor = step.anchor;
                        view.beforeStep = undefined;
                        setSelected(entry.id);
                      }}
                      render={entry => {
                        const count = rowCounter(entry, { earned, progress });
                        const locked = !earned.has(entry.id);
                        const text = entryTitle(entry, earned, bossTime(entry.bossTiming, bossTimes),
                          bossActorName(entry.bossStory ?? entry.bossTiming?.challenge, bossNames));
                        return (
                          <Box style={[s.row, locked && s.muted, !onSidebar && detail?.id === entry.id && s.selection]}>
                            <Text style={s.fill} maxLines={2}>{text}</Text>
                            {!canReadBossTimes && entry.bossTiming && locked && <Text style={s.accent}>{t("bossTime.pending")}</Text>}
                            {count && <Text style={s.counter}>{t("count", count)}</Text>}
                          </Box>
                        );
                      }} />
                  )}
                </Box>
              );
            })}
          </Box>
        </Box>
      )}
    </Box>
  );
}
