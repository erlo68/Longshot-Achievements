type Medal = "gold" | "master";

export type StoryClear = readonly (readonly [flag: number, values?: readonly number[]])[];

const gameCleared = 0xb4962fee; // IsGameClear survives the return from the ending.
const finalQuest = 0x746f47c0; // Step_Defeat_Ganon
const complete = 0x4c0a63f4;
const postFight = (quest: number, step: number) => [quest, [step, complete]] as const;
const warpAfterFight = 0xd52b1014; // GoToWarpPoint

export type BossChallenge = {
  readonly id: string;
  readonly name: string;
  readonly actor?: string;
  readonly fallbackActor?: string;
  readonly variant?: string;
  readonly storyClear?: StoryClear;
  readonly clear: string;
  readonly recorded?: string;
  readonly best: string | readonly [minutes: string, seconds: string, hundredths: string];
  readonly gold: number;
  readonly master: number;
};

export type BossTiming = { readonly challenge: BossChallenge; readonly medal: Medal };
// Seconds, including fractions. Only the displayed time is truncated.
export type BossTimes = ReadonlyMap<string, number>;
export type BossNames = ReadonlyMap<string, string>;

// The record key can differ from the actor used for the localized display name.
function rematch(actor: string, record = actor) {
  const prefix = "DreamWorld_TimeTrial." + record;
  return { actor, clear: prefix + ".HaveRecordedTime", best: prefix + ".BestTimeFrame" };
}

// The owl's best-time prompt uses these integers, including the hundredths
// stored under MilliSecond. The two shorter trials use a lowercase r.
function gauntlet(suffix: "_01" | "_02" | "") {
  const prefix = suffix ? "DreamWorld_BossrushResult" : "DreamWorld_BossRushResult";
  return {
    clear: "Npc_Dream_BossRush_Cleared" + suffix,
    recorded: "DreamBossStage_HaveRecordedTime_BossRush" + suffix,
    best: [prefix + "Minute" + suffix, prefix + "Second" + suffix, prefix + "MilliSecond" + suffix] as const,
  };
}

// Medal targets are in seconds.
export const bossChallenges: readonly BossChallenge[] = [
  { id: "gohma", name: "Gohma", ...rematch("Enemy_DungeonBoss_Gohma"),
    storyClear: [[0x6b093b51], postFight(0x7d776b61, warpAfterFight)],
    gold: 40, master: 20 },
  { id: "wolfos", name: "Wolfos", ...rematch("Enemy_Wolfos"),
    storyClear: [[0x87e9149d], [0xb9bb5595]], // Sacred Forest Meadow or Spirit Temple
    gold: 20, master: 10 },
  { id: "lizalfos", name: "Lizalfos", ...rematch("Enemy_MiddleBoss_Lizalfos"),
    storyClear: [[0xdba3c3ef], [0xccf631b5]], // Either Dodongo's Cavern room
    gold: 30, master: 15 },
  { id: "king-dodongo", name: "King Dodongo", ...rematch("Enemy_DungeonBoss_Dodongo"),
    storyClear: [postFight(0x1002b466, 0x3ecd8c01)], // EscapeDungeon
    gold: 40, master: 20 },
  { id: "big-octo", name: "Big Octo", ...rematch("Enemy_MiddleBoss_BigOcto"),
    storyClear: [[0x26c6448d]],
    gold: 40, master: 20 },
  { id: "barinade", name: "Barinade", ...rematch("Enemy_DungeonBoss_Barinade"),
    storyClear: [postFight(0x5bca02a6, 0x84be6ff1)], // Step14
    gold: 90, master: 60 },
  { id: "stalfos-forest", name: "Stalfos", ...rematch("Enemy_Stalfos", "Enemy_Stalfos_Weak"), variant: "forest",
    storyClear: [[0x7a0dfb05], [0x3fde3897]], // Forest Temple's key and bow rooms
    gold: 30, master: 15 },
  { id: "meg", name: "Meg, Firstborn", ...rematch("Enemy_MiddleBoss_Poe_Meg"),
    storyClear: [[0x53a6cb87]],
    gold: 30, master: 15 },
  { id: "phantom-ganon", name: "Phantom Ganon", ...rematch("Enemy_DungeonBoss_PhantomGanon"),
    storyClear: [postFight(0xa9632cca, 0x5daeca58)], // Step09
    gold: 120, master: 100 },
  { id: "flare-dancer", name: "Flare Dancer", ...rematch("Enemy_MiddleBoss_FlareDancer"),
    storyClear: [[0x1c797129], [0x6840e510]], // Either Fire Temple encounter
    gold: 60, master: 45 },
  { id: "volvagia", name: "Volvagia", ...rematch("Enemy_DungeonBoss_Volvagia"),
    storyClear: [postFight(0xeea87aec, warpAfterFight)],
    gold: 150, master: 105 },
  { id: "white-wolfos", name: "White Wolfos", ...rematch("Enemy_Wolfos_White"),
    storyClear: [[0x3e9fae66]], // Ice Cavern's room clear
    gold: 20, master: 10 },
  { id: "dark-link", name: "Dark Link", ...rematch("Enemy_MiddleBoss_DarkLink"),
    storyClear: [[0x8341428a], [0xee3c66d4]], // Death and the following room clear
    gold: 45, master: 30 },
  { id: "morpha", name: "Morpha", ...rematch("Enemy_DungeonBoss_Morpha"),
    storyClear: [postFight(0x560a64af, 0xa594ed54)], // Step08
    gold: 80, master: 40 },
  { id: "dead-hand", name: "Dead Hand", ...rematch("Enemy_DeadHand"),
    storyClear: [[0xf2a863c4], [0xdcb291f6]], // Bottom of the Well or Shadow Temple
    gold: 30, master: 15 },
  { id: "stalfos-shadow", name: "Stalfos", ...rematch("Enemy_Stalfos"), variant: "shadow",
    storyClear: [[0xe3a931bd]], // The two Stalfos on the Shadow Temple ship
    gold: 45, master: 30 },
  { id: "bongo-bongo", name: "Bongo Bongo", ...rematch("Enemy_DungeonBoss_BongoBongo"),
    storyClear: [postFight(0x7a91dbd5, warpAfterFight)],
    gold: 60, master: 45 },
  { id: "gerudo-thief", name: "Gerudo Thief", ...rematch("Enemy_MiddleBoss_GerudoThief"),
    storyClear: [[0x2b24842a], [0x88bb5813], [0x27bcb659], [0xedfe9d87]], // Any carpenter's guard
    gold: 20, master: 10 },
  { id: "dinolfos", name: "Dinolfos", ...rematch("Enemy_Dinolfos"),
    storyClear: [[0x86f8511a], [0x1c7725f8], [0x5d840f9e]], // Crater, training ground or castle tower
    gold: 30, master: 15 },
  { id: "iron-knuckle-silver", name: "Iron Knuckle", ...rematch("Enemy_IronKnuckle_Silver"), variant: "silver",
    storyClear: [[0x920429ac], [0x42773288]], // Spirit Temple's Silver encounters
    gold: 30, master: 20 },
  { id: "iron-knuckle-nabooru", name: "Iron Knuckle", ...rematch("Enemy_MiddleBoss_IronKnuckle_Nabooru"),
    fallbackActor: "Enemy_IronKnuckle_Silver", variant: "nabooru",
    storyClear: [[0xe9547a14]],
    gold: 30, master: 20 },
  { id: "twinrova", name: "Twinrova", ...rematch("Enemy_DungeonBoss_Twinrova", "EnemyTeam_Twinrova"),
    storyClear: [[0xcf905bc3], postFight(0x19189e9d, 0x0be69809)], // Step10
    gold: 270, master: 240 },
  { id: "iron-knuckle-pair", name: "Iron Knuckle Pair", ...rematch("EnemyTeam_IronKnuckle"),
    storyClear: [[0xa03ca29b]], // Both castle Iron Knuckles
    gold: 30, master: 20 },
  { id: "ganondorf", name: "Ganondorf", ...rematch("Enemy_DungeonBoss_Ganondorf"),
    // The story advances from Step06 after this fight. Its enum values are hashes, not an ordered count.
    storyClear: [[gameCleared], [finalQuest, [0x21d6fa38, 0xee867c27, 0xa594ed54, 0x5daeca58, complete]]],
    gold: 180, master: 150 },
  { id: "ganon", name: "Ganon", ...rematch("Enemy_DungeonBoss_Ganon"),
    storyClear: [[gameCleared], [finalQuest, [complete]]],
    gold: 210, master: 150 },
  { id: "spiritual-stones", name: "Trial of the Spiritual Stones",
    ...gauntlet("_01"), gold: 180, master: 150 },
  { id: "five-sages", name: "Trial of the Five Sages",
    ...gauntlet("_02"), gold: 720, master: 600 },
  { id: "hero-of-time", name: "Trial of the Hero of Time",
    ...gauntlet(""), gold: 1200, master: 900 },
];

export function bossStoryId(challenge: BossChallenge): string {
  return "boss-" + challenge.id + "-story-clear";
}

export function bossMedalId(challenge: BossChallenge, medal: Medal): string {
  return `boss-${challenge.id}-${medal}-time`;
}

// Gohma's rematch prompt displays 1,110 as 00:18.50 and 915 as 00:15.25.
const rematchFramesPerSecond = 60;

export function medalTargetSeconds({ challenge, medal }: BossTiming): number {
  return challenge[medal];
}

export function readBossTimes(
  readFlag: (name: string) => number | null, readTime: (name: string) => number | null,
): BossTimes {
  const times = new Map<string, number>();
  for (const { id, clear, recorded, best } of bossChallenges) {
    if (readFlag(clear) !== 1 || (recorded !== undefined && readFlag(recorded) !== 1)) continue;
    let elapsed: number;
    if (typeof best === "string") {
      const frames = readTime(best);
      if (frames === null) continue;
      elapsed = frames / rematchFramesPerSecond;
    } else {
      const minutes = readFlag(best[0]);
      const seconds = readFlag(best[1]);
      const hundredths = readFlag(best[2]);
      if (minutes === null || !Number.isInteger(minutes) || minutes < 0 ||
          seconds === null || !Number.isInteger(seconds) || seconds < 0 || seconds >= 60 ||
          hundredths === null || !Number.isInteger(hundredths) || hundredths < 0 || hundredths >= 100) continue;
      elapsed = minutes * 60 + seconds + hundredths / 100;
    }
    if (Number.isFinite(elapsed) && elapsed > 0) times.set(id, elapsed);
  }
  return times;
}

export function formattedBossTime(elapsed: number | undefined, showHundredths = true): string {
  if (elapsed === undefined) return "—";
  const digits = (n: number) => String(n).padStart(2, "0");
  // Truncate like the Hall (1,111 frames -> 00:18.51). Account for the
  // floating-point error when converting a trial's hundredths back from seconds.
  const ticks = Math.floor(elapsed * 100 * (1 + Number.EPSILON));
  const clock = digits(Math.floor(ticks / 6000)) + ":" + digits(Math.floor(ticks / 100) % 60);
  return showHundredths ? clock + "." + digits(ticks % 100) : clock;
}

export function bossTime(timing: BossTiming | undefined, times: BossTimes | undefined): number | undefined {
  return timing && times?.get(timing.challenge.id);
}

export function bossActorName(challenge: BossChallenge | undefined, names: BossNames | undefined): string | undefined {
  const actor = challenge?.actor;
  return actor ? names?.get(actor) : undefined;
}
