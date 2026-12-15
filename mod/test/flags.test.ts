import { has } from "longshot";
import { flags } from "longshot/game";
import { catalogue } from "longshot/progress";
import type { Tests } from "longshot/testing";
import { readFlags, resolvePlots } from "../src/save-flags.ts";
import { namedFlags } from "../src/flag-names.ts";
import { catalog } from "../src/catalog.ts";
import { bossChallenges } from "../src/boss-challenges.ts";

export default {
  "the game exposes all rematch and trial record names with their expected types": {
    game: true, run: async (game, assert) => {
      await game.frames(60);
      assert.equal(new Set(bossChallenges.flatMap(c => typeof c.best === "string" ? [c.best] : c.best)).size, 34);
      for (const { clear, recorded, best } of bossChallenges) {
        assert.equal(flags.kind(clear), "boolean", clear);
        if (recorded) assert.equal(flags.kind(recorded), "boolean", recorded);
        if (typeof best === "string") {
          assert.equal(flags.kind(best), "floatingPoint", best);
          if (has("game.flags.getFloat")) assert.ok(Number.isFinite(flags.getFloat(best)), best);
        } else {
          for (const field of best) assert.equal(flags.kind(field), "integer", field);
          assert.ok(flags.getMany([...best]).every(Number.isInteger));
        }
        await game.frames(1);
      }
    },
  },
  "all ten planting plots resolve and the seller is excluded": {
    fake: true, run: async (game, assert) => {
      game.loadSlot(0).enterMap("test-field");
      await game.frames(2);
      await resolvePlots();
      const lines = await catalogue();
      assert.equal(lines.filter(l => l.kind==="bean" && l.id.includes(".magic_bean_planted_")).length,10);
      assert.ok(lines.some(l=>l.id==="bean.zora_river.magic_beans_the_bean_seller"));
      assert.deepEqual(game.faults,[]);
    }
  },
  "all named checks read from the matching public flag": {
    fake: true, run: async (game, assert) => {
      game.enterMap("test-field");
      await game.frames(3);
      assert.equal(namedFlags.length,115);
      namedFlags.forEach(([,name],index)=>game.setFlag(name,index+1,{kind:"int"}));
      const snapshot = readFlags();
      namedFlags.forEach(([key,name],index)=>assert.equal(snapshot(key),index+1,name));
      assert.equal(snapshot(0xcf905bc3),null);
    }
  },
  "every untimed entry has a public route including the Spirit quest": {
    fake: true, run: async (game, assert) => {
      game.setSetting("notifications", false);
      game.loadSlot(0).setFlag("Step_SageOfSpirit",0x0be69809,{kind:"enum"}).enterMap("SpiritTemple");
      await game.waitFor(()=>!!game.storedData("profile")?.["unlocked-base"],180);
      assert.deepEqual(game.storedData("profile")?.["unlocked-base"],{revision:2,ids:["boss-twinrova-story-clear"]});
      assert.equal(catalog.filter(e=>!!e.bossStory).length,25);
      assert.deepEqual(game.faults,[]);
    }
  }
} satisfies Tests;
