import { ArgumentError, has } from "longshot";
import type { Subscription } from "longshot";
import { read } from "longshot/content";
import { flags, mapLoaded, paused, state } from "longshot/game";
import { gameLang, lang, t, tGame } from "longshot/i18n";
import * as items from "longshot/items";
import log from "longshot/log";
import player from "longshot/player";
import settings from "longshot/settings";
import { profile, save } from "longshot/storage";
import { after, every } from "longshot/time";
import * as ui from "longshot/ui";
import { Box, memo, mount, styles, Text, useState } from "longshot/ui";
import { Button, Page, PageBody } from "longshot/ui/kit";
import type { Mounted } from "longshot/ui";
import { destinations } from "longshot/world";
import { catalog, goldId, hasAllBaseAchievements, newAwards, progressReader, trackedItems } from "./catalog.ts";
import type { Achievement, Stat } from "./catalog.ts";
import { bossActorName, bossChallenges, bossStoryId, bossTime } from "./boss-challenges.ts";
import type { BossTimes } from "./boss-challenges.ts";
import { createPurchaseTracker, readQueueFull, readCollectibleChecks, readRewardChests, shopRewardItems } from "./rewards.ts";
import type { ChestPlacement, CollectibleChecks } from "./rewards.ts";
import { achievementCard, achievementDescription, achievementTitle, AchievementBrowser, description, isHidden, title } from "./browser.tsx";
import { readFlags, readSavedBossTimes, resolvePlots } from "./save-flags.ts";
import { clearToasts, rupeeTiers, showAwards, ToastPreviewButtons } from "./toast.tsx";
import type { ToastTier } from "./toast.tsx";
import { ownedId, pruneRegistrations, registerDefinition, registrations } from "./mod-achievements.ts";
import type { ModAchievementDefinition } from "./index.ts";

const baseAwardKey = "unlocked-base";
const modAwardKey = (id: string) => "mod-award:" + id;
const purchasesKey = "purchased-equipment";
const placementScanCancelled = Symbol("achievement placement scan cancelled");
let loadingPlacements: symbol | undefined;
let placementsReady = false;
let placementRetry: Subscription | undefined;
let placementRetryDelay = 1;
const placementReads = new Map<string, Awaited<ReturnType<typeof read.placements>>>();
const placementFailures = new Set<string>();
let rewardChests: Map<string, Set<string>> | undefined;
let rewardPlacementIds: ReadonlySet<string> = new Set();
let collectibles: CollectibleChecks | undefined;
let collectibleIds: readonly string[] = [];
let heartPlacementIds: ReadonlySet<string> = new Set();
let savedPlacementsReady = false;
let collectedSkulltulas: Set<string> | undefined;
let savedPlacementScan: Subscription | undefined;
const savedPlacementValues = new Map<string, boolean | null>();
const inventory = new Map<string, number>();
const shopItemNames = new Set(shopRewardItems.values());

// These services depend on the running game. Missing counts are unknown, even for the fourth heart piece.
const held = has("items.held") ? items.held : undefined;
if (!held) log.warn("Inventory counts unavailable. Achievements will use saved checks and purchases.");

function inventoryHeld(item: string): number | null {
  const cached = inventory.get(item);
  if (cached !== undefined) return cached;
  const count = held?.(item) ?? null;
  if (count !== null) inventory.set(item, count);
  return count;
}

async function readWhenAvailable<T>(request: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (!readQueueFull(error) || attempt === 3) throw error;
      await new Promise<void>((resolve) => { after(0.1, resolve); });
    }
  }
}

function loadPlacements(): void {
  if (loadingPlacements || placementsReady) return;
  const scan = Symbol();
  loadingPlacements = scan;
  const previousReads = placementReads.size;
  let incomplete = false;
  const placements = async (map: string, filter: { param: string } | { actor: string }) => {
    if (loadingPlacements !== scan) throw placementScanCancelled;
    const id = map + ":" + ("param" in filter ? "param:" + filter.param : filter.actor);
    const cached = placementReads.get(id);
    if (cached !== undefined) return cached;
    const result = await read.placements(map, filter);
    if (loadingPlacements !== scan) throw placementScanCancelled;
    placementReads.set(id, result);
    return result;
  };
  const failed = (message: string, error: unknown) => {
    if (loadingPlacements !== scan || error === placementScanCancelled) throw placementScanCancelled;
    incomplete = true;
    if (!placementFailures.has(message)) {
      placementFailures.add(message);
      log.warn(message + String(error));
    }
  };
  void Promise.all([
    readRewardChests(
      async (map) => await placements(map, { param: "Drop__DropActor" }) as readonly ChestPlacement[] | null,
      (map, error) => failed("Could not read achievement chests in " + map + ": ", error),
    ),
    readCollectibleChecks(
      destinations(),
      (map, actor) => placements(map, { actor }),
      (map, actor, error) => failed("Could not read " + actor + " checks in " + map + ": ", error),
    ),
  ]).then(([chests, checks]) => {
    if (loadingPlacements !== scan) return;
    loadingPlacements = undefined;
    placementsReady = !incomplete;
    if (incomplete) {
      placementRetry = after(placementRetryDelay, () => {
        placementRetry = undefined;
        loadPlacements();
      });
      placementRetryDelay = Math.min(60, placementRetryDelay * 4);
    }
    const changed = placementReads.size !== previousReads;
    if (placementsReady) {
      placementReads.clear();
      placementFailures.clear();
    }
    if (rewardChests && !changed) return;
    rewardChests = chests;
    rewardPlacementIds = new Set([...chests.values()].flatMap((ids) => [...ids]));
    collectibles = checks;
    heartPlacementIds = new Set([...checks.bossContainers, ...checks.heartPieces]);
    const ids = [...new Set([...checks.skulltulas, ...heartPlacementIds, ...rewardPlacementIds])];
    if (ids.length !== collectibleIds.length) {
      // Retry the backfill for newly discovered placements. Reads already made in this save remain valid.
      savedPlacementScan?.off();
      savedPlacementScan = undefined;
      savedPlacementsReady = false;
    }
    collectibleIds = ids;
    log.debug("Loaded " + rewardPlacementIds.size + " achievement chest placements, "
      + checks.skulltulas.size + " Gold Skulltulas, " + checks.bossContainers.size + " boss Heart Containers, and "
      + (checks.heartPieces.size + checks.heartPieceFlags.size) + " Piece of Heart flag candidates.");
    queueReconcile();
  }).catch((error: unknown) => {
    if (loadingPlacements !== scan) return;
    loadingPlacements = undefined;
    log.warn("Could not finish loading achievement placements: " + String(error));
  });
}

function resetSavedPlacements(): void {
  savedPlacementScan?.off();
  savedPlacementScan = undefined;
  savedPlacementsReady = false;
  collectedSkulltulas = undefined;
  savedPlacementValues.clear();
}

function readSavedPlacements(checks: CollectibleChecks): void {
  if (!collectibleIds.length || savedPlacementScan || savedPlacementsReady) return;
  const ids = collectibleIds.values();
  function scan(): void {
    savedPlacementScan = undefined;
    const game = state();
    if (!enabled || game.mode !== "play" || game.loading) return;
    // The first native lookup for each placement searches for its save flag.
    for (let index = 0; index < 20; index++) {
      const next = ids.next();
      if (next.done) {
        const collected = new Set<string>();
        let knownSkulltulas = false;
        for (const id of checks.skulltulas) {
          const done = savedPlacementValues.get(id);
          knownSkulltulas ||= done != null;
          if (done === true) collected.add(id);
        }
        if (knownSkulltulas) collectedSkulltulas = collected;
        savedPlacementsReady = true;
        reconcile();
        return;
      }
      const id = next.value;
      if (!savedPlacementValues.has(id)) savedPlacementValues.set(id, flags.placement(id));
    }
    savedPlacementScan = after(0, scan);
  }

  savedPlacementScan = after(0, scan);
}

function purchases(): readonly string[] {
  const values = save.get(purchasesKey);
  return Array.isArray(values) ? values.filter((value) => typeof value === "string") : [];
}

const revision = 2;
function savedAwards(value: ReturnType<typeof profile.get>): string[] {
  const ids = Array.isArray(value) ? value : value && typeof value === "object" && "ids" in value ? value.ids : null;
  return Array.isArray(ids) ? ids.filter((entry): entry is string => typeof entry === "string") : [];
}

// Keep the original value readable by older builds. New mod awards use individual keys and
// the built-in catalog has its own bounded write. Only load a mod's history when it registers.
const legacy = profile.get("unlocked");
const legacyIds = savedAwards(legacy);
const legacyModAwards = new Set(legacyIds.filter((id) => id.includes(":")));
const storedBase = profile.get(baseAwardKey);
const baseAwardIds = new Set([...catalog.map(({ id }) => id), goldId]);
const previousBase = new Set(savedAwards(storedBase).filter((id) => baseAwardIds.has(id)));
const earnedBase = new Set(previousBase);
for (const id of legacyIds) {
  // The prototype granted this with the five-fountain check.
  if (baseAwardIds.has(id) && !(Array.isArray(legacy) && id === "all-great-fairies")) earnedBase.add(id);
}
const retractGold = earnedBase.has(goldId) && !hasAllBaseAchievements(earnedBase);
if (retractGold) earnedBase.delete(goldId);
const earned = new Set(earnedBase);
function saveBaseAwards(ids: Iterable<string>): void {
  profile.set(baseAwardKey, { revision, ids: [...ids] });
}
if ((storedBase === null && legacy !== null) ||
    earnedBase.size !== previousBase.size ||
    [...earnedBase].some((id) => !previousBase.has(id))) {
  saveBaseAwards(earnedBase);
}

const s = styles({
  list: { flexDirection: "column", gap: "$space.3", padding: "$space.4" },
  group: { flexDirection: "column", gap: "$space.2" },
  name: { fontWeight: 700 },
  paging: { flexDirection: "row", alignItems: "center", gap: "$space.2" },
});

const enableSetting = "achievements_enabled";
let enabled = false;
// Only this registration owns the pause tab. The framework handles Back, placement and transitions.
const pausePage = has("game.pauseMenu.addPage")
  ? ui.createPausePage({ id: "achievements", label: tGame("pause.achievements") }, { before: "system" })
  : undefined;
if (!pausePage) log.warn("Pause pages unavailable. Open Achievements in the Mods menu.");
let settingsPage: Mounted | undefined;
let body: Mounted | undefined;
let pageUpdate: Subscription | undefined;
let startupAwards: string[] | undefined;
let startupToast: Subscription | undefined;
const subscriptions: Subscription[] = [];
let queuedReconcile: Subscription | undefined;
let progress = new Map<string, number>();
let visibleCatalog: readonly Achievement[] = catalog;

function catalogView() {
  return { entries: visibleCatalog, earned, progress, bossTimes, bossNames };
}

function refreshModCatalog(): void {
  const next = new Map(progress);
  for (const { id } of visibleCatalog.slice(catalog.length)) next.delete(id);
  const added: Achievement[] = [];
  for (const { entry, count } of registrations.values()) {
    added.push(entry);
    if (entry.track) next.set(entry.id, count);
  }
  progress = next;
  visibleCatalog = added.length ? [...catalog, ...added] : catalog;
  queuePageUpdate();
}

export function register(definition: ModAchievementDefinition): string {
  let catalogChanged = pruneRegistrations();
  try {
    const { entry } = registerDefinition(definition);
    if (legacyModAwards.has(entry.id) || profile.has(modAwardKey(entry.id))) earned.add(entry.id);
    catalogChanged ||= !visibleCatalog.includes(entry);
    return entry.id;
  } finally {
    if (catalogChanged) refreshModCatalog();
  }
}

export function reportProgress(id: string, count: number): boolean {
  const { key } = ownedId(id);
  const registration = registrations.get(key);
  if (!registration) throw new ArgumentError("Register this achievement before reporting progress.");
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new ArgumentError("Achievement progress is a nonnegative whole number.");
  }
  if (!enabled || settings.get(enableSetting) !== true) return false;

  const { entry } = registration;
  const next = Math.min(count, entry.target);
  const awarded = next === entry.target && !earned.has(key);
  if (awarded) {
    // Reserve the built-in key before filling the profile with external awards.
    if (!profile.has(baseAwardKey)) saveBaseAwards(earnedBase);
    profile.set(modAwardKey(key), true);
    earned.add(key);
    log.info("Unlocked achievement: " + key);
  }
  if (registration.count !== next || awarded) {
    registration.count = next;
    if (entry.track) progress = new Map(progress).set(key, next);
    queuePageUpdate();
  }
  if (awarded) notifyAwards([key], false);
  return true;
}

function resetModProgress(): void {
  if (!registrations.size) return;
  const next = new Map(progress);
  for (const registration of registrations.values()) {
    registration.count = 0;
    if (registration.entry.track) next.set(registration.entry.id, 0);
  }
  progress = next;
  queuePageUpdate();
}

const SettingsAchievementCard = memo(function SettingsAchievementCard({ entry, time, actorName }: {
  entry: Achievement;
  unlocked: boolean;
  hidden: boolean;
  count: number | undefined;
  time?: number;
  actorName?: string;
  language: string;
}) {
  return achievementCard(entry, earned, progress, time, actorName);
});

// Leave room for wrapped descriptions under the host's 16,384-unit layout limit.
const settingsPageSize = 32;

function SettingsCatalog({ entries, earned, progress, bossTimes, bossNames, language }: ReturnType<typeof catalogView> & {
  language: string;
}) {
  const [requestedPage, setPage] = useState(0);
  const unlocked = entries.filter(({ id }) => earned.has(id));
  const locked = entries.filter(({ id }) => !earned.has(id));
  const pageCount = Math.max(1, Math.ceil(entries.length / settingsPageSize));
  const index = Math.min(requestedPage, pageCount - 1);
  const start = index * settingsPageSize;
  const end = start + settingsPageSize;
  const card = (entry: Achievement, unlocked: boolean) => (
    <SettingsAchievementCard key={entry.id} entry={entry} unlocked={unlocked} hidden={isHidden(entry, earned)} count={progress.get(entry.id)}
      time={bossTime(entry.bossTiming, bossTimes)} actorName={bossActorName(entry.bossStory ?? entry.bossTiming?.challenge, bossNames)} language={language} />
  );
  return (
    <Box style={s.list}>
      <Text style={s.name}>{t("progress", { unlocked: unlocked.length, total: entries.length })}</Text>
      <ToastPreviewButtons />
      {pageCount > 1 && (
        <Box style={s.paging}>
          <Button focusKey="catalog-previous" label={t("catalog.previous")} disabled={index === 0}
            onPress={() => setPage(index - 1)}>‹</Button>
          <Text>{t("count", { current: index + 1, target: pageCount })}</Text>
          <Button focusKey="catalog-next" label={t("catalog.next")} disabled={index + 1 === pageCount}
            onPress={() => setPage(index + 1)}>›</Button>
        </Box>
      )}
      <Box style={s.group}>
        <Text style={s.name}>{t("unlocked")}</Text>
        {unlocked.slice(start, end).map((entry) => card(entry, true))}
      </Box>
      <Box style={s.group}>
        <Text style={s.name}>{t("locked")}</Text>
        {locked.slice(Math.max(0, start - unlocked.length), Math.max(0, end - unlocked.length))
          .map((entry) => card(entry, false))}
      </Box>
    </Box>
  );
}

function settingsCatalogElement() {
  return (
    <Page>
      <PageBody page="achievements-catalog">
        <SettingsCatalog {...catalogView()} earned={new Set(earned)} bossNames={new Map(bossNames)} language={lang()} />
      </PageBody>
    </Page>
  );
}

function queuePageUpdate(): void {
  if (!enabled || pageUpdate) return;
  pageUpdate = after(0, () => {
    pageUpdate = undefined;
    settingsPage?.update(settingsCatalogElement());
    if (pausePage) body?.update(<AchievementBrowser {...catalogView()} page={pausePage} />);
  });
}

let shownLanguage: string | undefined;
let tabLanguage = gameLang();
function syncLanguage(): void {
  const language = lang();
  if (tabLanguage !== gameLang()) {
    tabLanguage = gameLang();
    pausePage?.setLabel(tGame("pause.achievements"));
  }
  if (shownLanguage !== language) {
    shownLanguage = language;
    resetBossNames();
    loadBossNames();
    queuePageUpdate();
  }
}

let signature = "";
let bossTimes: BossTimes | undefined;
let mainWorldMaxHearts: number | null = null;
let healthSample: { map: string; maxLife: number } | undefined;
// These maps run on the Hall's borrowed health and equipment.
const practiceMaps = new Set([
  "EnemyMuseum", "BossRushIntervalRoom",
  "BarinadeStage", "BigOctoStage", "BongoBongoStage", "DarkLinkStage", "DeadHandStage",
  "DinolfosStage", "DodongoStage", "FlareDancerStage", "GanonStage", "GanondorfStage",
  "GerudoThiefStage", "GohmaStage", "IronKnuckleBlackStage", "IronKnuckleWhiteStage",
  "LizalfosStage", "MegStage", "MorphaStage", "NaboruStage", "PhantomGanonStage",
  "StalfosStage", "StalfosWeakStage", "TwinrovaStage", "VolvagiaStage", "WolfosStage", "WolfosWhiteStage",
]);
let bossNames = new Map<string, string>();
let requestedBossNames = new Map<string, Promise<void>>();
let toastGeneration = 0;
let toastQueue = Promise.resolve();

function resetBossNames(): void {
  bossNames = new Map();
  requestedBossNames = new Map();
}

function loadBossNames(): void {
  const language = shownLanguage;
  if (!language || !has("content.read.actorName")) return;
  const names = bossNames;

  for (const challenge of bossChallenges) {
    const { actor, fallbackActor } = challenge;
    if (!actor || requestedBossNames.has(actor) || !earned.has(bossStoryId(challenge))) continue;

    requestedBossNames.set(actor, loadBossName(actor, language, names, fallbackActor));
  }
}

async function loadBossName(actor: string, language: string, names: Map<string, string>, fallbackActor?: string): Promise<void> {
  try {
    let name = await readWhenAvailable(() => read.actorName(actor, { language }));
    if (!name && fallbackActor && enabled && names === bossNames) {
      name = await readWhenAvailable(() => read.actorName(fallbackActor, { language }));
    }
    if (enabled && names === bossNames && typeof name === "string" && name.trim()) {
      names.set(actor, name.replace(/\s+/g, " ").trim());
      queuePageUpdate();
    }
  } catch (error) {
    // A later catalog refresh can recover after a busy queue. Missing names keep their fallback.
    if (names === bossNames && readQueueFull(error)) requestedBossNames.delete(actor);
  }
}

function countSavedHearts(values: readonly (boolean | null)[]): number | null {
  return values.some((value) => value !== null) ? values.filter((value) => value === true).length : null;
}

function observeStoryHealth(map: string | null, periodic: boolean): void {
  if (map === null || practiceMaps.has(map)) {
    healthSample = undefined;
    return;
  }
  if (!periodic) return;
  const maxLife = player.state()?.maxLife;
  if (maxLife == null) return;
  // Map and player state settle separately. Confirm health on successive periodic checks.
  if (healthSample?.map === map && healthSample.maxLife === maxLife) {
    mainWorldMaxHearts = maxLife / 4;
  }
  healthSample = { map, maxLife };
}

function playerProgress(checks: CollectibleChecks, onStoryMap: boolean): Record<Stat, number | null> {
  let heartPieces = savedPlacementsReady || !heartPlacementIds.size ? countSavedHearts([
    ...Array.from(checks.heartPieces, (id) => savedPlacementValues.get(id) ?? null),
    ...Array.from(checks.heartPieceFlags, (name) => flags.has(name) ? flags.get(name) === 1 : null),
  ]) : null;
  const containers = savedPlacementsReady
    ? Array.from(checks.bossContainers, (id) => savedPlacementValues.get(id) ?? null) : [];
  const bossContainers = countSavedHearts(containers);
  // Recover a missed fourth pickup only when three saved rewards and the current story health agree.
  if (heartPieces === 3 && onStoryMap && mainWorldMaxHearts !== null && bossContainers !== null
    && containers.length === 8 && containers.every((flag) => flag !== null) && mainWorldMaxHearts === 4 + bossContainers) {
    const link = player.state();
    if (link?.heartPieces === 4 && link.maxLife === mainWorldMaxHearts * 4 && held?.("Obj_Heart_Piece") === 0) {
      heartPieces = 4;
    }
  }
  return { maxHearts: mainWorldMaxHearts, heartPieces, bossContainers, skulltulas: collectedSkulltulas?.size ?? null };
}

function reconcile(periodic = false): void {
  if (!enabled || !rewardChests || !collectibles || settings.get(enableSetting) !== true) return;
  const game = state();
  const playable = game.mode === "play" && !game.loading;
  // Preserve the current save's progress while the player has the menu open.
  if (!playable) {
    if (game.loading) healthSample = undefined;
    return;
  }

  readSavedPlacements(collectibles);
  const bought = purchases();
  const practice = game.map != null && practiceMaps.has(game.map);
  observeStoryHealth(game.map, periodic);
  const stats = playerProgress(collectibles, game.map !== null && !practice);
  const readFlag = readFlags();
  // Records can improve in the Hall without a map change or an integer flag change.
  if (!bossTimes || (periodic && practice)) bossTimes = readSavedBossTimes();
  const read = progressReader({
    held: inventoryHeld,
    flag: readFlag,
    bossTime: (challenge) => bossTimes?.get(challenge),
    reward: (id) => {
      if (bought.includes(id)) return 1;
      if (!rewardChests) return null;
      for (const placement of rewardChests.get(id) ?? []) {
        if (savedPlacementValues.get(placement) === true) return 1;
      }
      const shopItem = shopRewardItems.get(id);
      return !practice && shopItem !== undefined && (inventoryHeld(shopItem) ?? 0) > 0 ? 1 : 0;
    },
    stat: (stat) => stats[stat],
  });
  const awards = newAwards(earned, read);
  recordAwards(awards);
  if (periodic || awards.length) loadBossNames();
  const startupReady = (practice || stats.maxHearts !== null) && (savedPlacementsReady || !collectibleIds.length)
    && (stats.skulltulas !== null || !collectibles.skulltulas.size);
  notifyAwards(awards, startupReady);

  // An unavailable check during a transition must not erase the loaded save's last reading.
  const next = new Map(progress);
  for (const { id, metric, track } of catalog) {
    if (!track) continue;
    const count = read(metric);
    if (count !== null) next.set(id, count);
  }
  for (const { entry, count } of registrations.values()) {
    if (entry.track) next.set(entry.id, count);
  }
  const updated = JSON.stringify([[...next], [...(bossTimes ?? [])]]);
  if (awards.length || updated !== signature) {
    progress = next;
    signature = updated;
    queuePageUpdate();
  }
}

function queueReconcile(): void {
  // Item grants and placement baseline resets can arrive in the same frame.
  queuedReconcile ??= after(0, () => {
    queuedReconcile = undefined;
    reconcile();
  });
}

function recordAwards(awards: readonly string[]): void {
  if (!awards.length) return;
  saveBaseAwards([...earnedBase, ...awards]);
  for (const id of awards) {
    earnedBase.add(id);
    earned.add(id);
    log.info("Unlocked achievement: " + id);
  }
}

function showStartupAwards(): void {
  const batch = startupAwards;
  startupAwards = undefined;
  startupToast?.off();
  startupToast = undefined;
  if (batch?.length && settings.get("notifications")) announce(batch);
}

function notifyAwards(awards: readonly string[], startupReady: boolean): void {
  const notifications = settings.get("notifications");
  if (!startupAwards) {
    if (notifications && awards.length) announce(awards);
    return;
  }
  if (notifications) startupAwards.push(...awards);
  // Let the save's bounded placement scan finish before showing each tier's grouped toast.
  if (startupReady) showStartupAwards();
  else startupToast ??= after(6, () => {
    startupToast = undefined;
    const game = state();
    if (game.mode === "play" && !game.loading) showStartupAwards();
  });
}

function onSaveLoaded(): void {
  bossTimes = undefined;
  mainWorldMaxHearts = null;
  healthSample = undefined;
  inventory.clear();
  resetSavedPlacements();
  progress = new Map();
  signature = "";
  resetModProgress();
  queuePageUpdate();
  startupToast?.off();
  startupToast = undefined;
  startupAwards ??= [];
  reconcile();
}

function announce(awards: readonly string[]): void {
  const ids = new Set(awards);
  const regular = visibleCatalog.filter(({ id }) => ids.has(id));
  const byTier = rupeeTiers.map((tier) => ({ tier, entries: regular.filter((entry) => entry.tier === tier) }));
  const generation = toastGeneration;
  toastQueue = toastQueue.then(async () => {
    let names: Map<string, string>;
    do {
      if (generation !== toastGeneration || !settings.get("notifications")) return;
      names = bossNames;
      const requests = byTier.flatMap(({ entries }) => {
        if (entries.length !== 1) return [];
        const actor = (entries[0]?.bossStory ?? entries[0]?.bossTiming?.challenge)?.actor;
        const request = actor ? requestedBossNames.get(actor) : undefined;
        return request ? [request] : [];
      });
      if (requests.length) await Promise.all(requests);
    } while (names !== bossNames);
    if (generation !== toastGeneration || !settings.get("notifications")) return;

    const toasts: { tier: ToastTier; title: string; detail: string }[] = [];
    for (const { tier, entries } of byTier) {
      if (entries.length === 1) {
        const entry = entries[0]!;
        toasts.push({
          tier,
          title: achievementTitle(entry, bossActorName(entry.bossStory ?? entry.bossTiming?.challenge, bossNames)),
          detail: achievementDescription(entry),
        });
      } else if (entries.length > 1) {
        toasts.push({ tier, title: t("awards", { count: entries.length }), detail: t("toast.batch") });
      }
    }
    if (ids.has(goldId)) toasts.push({ tier: "gold", title: title(goldId), detail: description(goldId) });
    showAwards(toasts);
  });
}

function syncEnabled(): void {
  const next = settings.get(enableSetting) === true;
  pausePage?.setVisible(next);
  if (next === enabled) return;
  enabled = next;

  if (enabled) {
    void resolvePlots().then(() => { if (enabled) queueReconcile(); },
      error => log.warn("Cannot read planted bean progress: " + String(error)));
    loadPlacements();
    resetSavedPlacements();
    if (state().mode !== "play" || save.slot() !== null) startupAwards = [];
    shownLanguage = lang();
    loadBossNames();
    if (pruneRegistrations()) refreshModCatalog();
    settingsPage = mount(settingsCatalogElement(), { surface: "settings" });
    if (pausePage) {
      body = pausePage.mount(<AchievementBrowser {...catalogView()} page={pausePage} />);
      subscriptions.push(pausePage.onEnter.on(syncLanguage));
    }
    const tracker = createPurchaseTracker(id => {
      const bought = purchases();
      if (!bought.includes(id)) save.set(purchasesKey, [...bought, id]);
    });
    subscriptions.push(
      save.loaded.on(({ playthroughId }) => {
        tracker.loaded(playthroughId);
        onSaveLoaded();
      }),
      mapLoaded.on(() => {
        bossTimes = undefined;
        inventory.clear();
        queueReconcile();
      }),
      paused.on(({ paused: nowPaused }) => {
        if (!nowPaused) {
          inventory.clear();
          queueReconcile();
        }
      }),
      items.checksReset.on(() => {
        inventory.clear();
        resetSavedPlacements();
        queueReconcile();
      }),
      items.checked.on(({ id, resets }) => {
        if (resets) return;
        const skulltula = collectibles?.skulltulas.has(id);
        if (!skulltula && !rewardPlacementIds.has(id) && !heartPlacementIds.has(id)) return;
        savedPlacementValues.set(id, true);
        if (skulltula && savedPlacementsReady) (collectedSkulltulas ??= new Set()).add(id);
        queueReconcile();
      }),
      items.granted.on(event => {
        if (settings.get(enableSetting) !== true) return;
        tracker.grant(event);
        if (!event.currentSave) return;
        const { item } = event;
        const changed = trackedItems.has(item) || shopItemNames.has(item) || item === "Obj_Heart_Piece";
        if (changed) inventory.delete(item);
        if (changed) queueReconcile();
      }),
      // Some story flags have no hook. Placement checks and equipment fallbacks use their snapshots.
      every(1, () => {
        syncLanguage();
        if (pruneRegistrations()) refreshModCatalog();
        reconcile(true);
      }),
    );
    syncLanguage();
    reconcile();
  } else {
    for (const subscription of subscriptions.splice(0)) subscription.off();
    body?.unmount();
    body = undefined;
    settingsPage?.unmount();
    settingsPage = undefined;
    pageUpdate?.off();
    pageUpdate = undefined;
    startupToast?.off();
    startupToast = undefined;
    startupAwards = undefined;
    loadingPlacements = undefined;
    placementRetry?.off();
    placementRetry = undefined;
    placementRetryDelay = 1;
    queuedReconcile?.off();
    queuedReconcile = undefined;
    resetSavedPlacements();
    toastGeneration++;
    toastQueue = Promise.resolve();
    clearToasts();
    shownLanguage = undefined;
    resetBossNames();
    resetModProgress();
    progress = new Map();
    bossTimes = undefined;
    signature = "";
    inventory.clear();
    mainWorldMaxHearts = null;
    healthSample = undefined;
  }
}

settings.changed.on(enableSetting, syncEnabled);
syncEnabled();
