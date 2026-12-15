import { has } from "longshot";
import { flags } from "longshot/game";
import { catalogue, states } from "longshot/progress";
import { bossChallenges, readBossTimes } from "./boss-challenges.ts";
import type { BossTimes } from "./boss-challenges.ts";
import { beanChecks } from "./checks.ts";
import { namedFlags } from "./flag-names.ts";

const names = namedFlags.map(([, name]) => name);

// Older builds still support the ordinary catalog, but cannot prove a timed medal.
export const canReadBossTimes = has("game.flags.getFloat");
const recordFlags = bossChallenges.flatMap(({ clear, recorded, best }) => [
  clear, ...(recorded ? [recorded] : []), ...(typeof best === "string" ? [] : best),
]);

export function readSavedBossTimes(): BossTimes | undefined {
  if (!canReadBossTimes) return undefined;
  const values = flags.getMany(recordFlags);
  if (values.every(value => value === null)) return undefined; // Retry when the save is ready.
  const records = new Map(recordFlags.map((name, i) => [name, values[i]]));
  return readBossTimes(
    name => records.get(name) ?? null,
    name => flags.kind(name) === "floatingPoint" ? flags.getFloat(name) : null,
  );
}

// The ten planting flags depend on the player's map placements. The progress service
// resolves them, including the two placements that represent the same bridge plot.
const plots = new Map([
  ["bean.kokiri_forest.magic_bean_planted_kokiri_forest_behind_the_shop", beanChecks["kokiri-forest"]],
  ["bean.lost_wood.magic_bean_planted_lost_woods_bridge", beanChecks["lost-woods-bridge"]],
  ["bean.lost_wood.magic_bean_planted_lost_woods_sacred_forest_meadow_stage", beanChecks["lost-woods-scrubs"]],
  ["bean.graveyard.magic_bean_planted_graveyard", beanChecks.graveyard],
  ["bean.death_mountain_trail.magic_bean_planted_death_mountain_trail", beanChecks["death-mountain-trail"]],
  ["bean.death_mountain_crater.magic_bean_planted_crater", beanChecks["death-mountain-crater"]],
  ["bean.zora_river.magic_bean_planted_zora_river", beanChecks["zoras-river"]],
  ["bean.lake_hylia.magic_bean_planted_lake_hylia_lab", beanChecks["lake-hylia"]],
  ["bean.gerudo_valley.magic_bean_planted_gerudo_valley", beanChecks["gerudo-valley"]],
  ["bean.desert_colossus.magic_bean_planted_colossus", beanChecks["desert-colossus"]],
]);

let indices: [number, number][] | undefined;

export async function resolvePlots(): Promise<void> {
  if (indices) return;
  const lines = await catalogue();
  const mapped = lines.flatMap(({ id }, index): [number, number][] => {
    const key = plots.get(id);
    return key === undefined ? [] : [[key, index]];
  });
  if (mapped.length !== plots.size) throw new Error("Missing planting locations in the progress catalogue");
  indices = mapped;
}

export function readFlags(): (key: number) => number | null {
  const values = flags.getMany(names);
  const snapshot = new Map<number, number | null>();
  namedFlags.forEach(([key], i) => snapshot.set(key, values[i] ?? null));
  if (indices) {
    const status = states();
    if (status) {
      for (const [hash, index] of indices) {
        const value = status[index];
        if (value !== undefined) snapshot.set(hash, Number(value === "done"));
      }
    }
  }
  return (key) => snapshot.get(key) ?? null;
}
