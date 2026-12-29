import type { FakeGame, Tests } from "longshot/testing";
import { catalog, goldId, newAwards, progressReader } from "../src/catalog.ts";

async function open(game: FakeGame) {
  game.enterMap("test-field");
  await game.frames(8);
  game.menu.openPause({id: "achievements"});
  await game.frames(10);
}

function focus(game: FakeGame) {
  const id = game.ui.focused().control;
  return game.ui.nodes("pause").find(n => n.id === id)?.props?.focusKey;
}

async function move(game: FakeGame, dir: "down" | "up" | "left" | "right" | "confirm") {
  game.ui.nav(dir);
  await game.frames(4);
}

// The fake game supplies the pause menu's first navigation event separately
// from the controller state read by the mod during the hold.
function hold(game: FakeGame, dir: "up" | "down", stick = false) {
  game.ui.nav(dir);
  game.input.setPad({
    connected: true,
    buttons: { dpadDown: !stick && dir === "down", dpadUp: !stick && dir === "up" },
    left: { y: stick ? (dir === "up" ? 0.9 : -0.9) : 0 },
  });
}

function release(game: FakeGame) {
  game.input.setPad({ buttons: { dpadUp: false, dpadDown: false }, left: { y: 0 } });
}

export default {
  "pane keeps the Rupee label on one line above the Bomb Bag title": {
    fake: true, run: async (game, assert) => {
      game.seedStorage("profile", {"unlocked-base": {revision: 2, ids: ["bomb-bag"]}});
      await open(game);
      await move(game, "right");
      await move(game, "down");
      const label = game.ui.nodes("pause").find(n => n.text === "◆ Green Rupee")!;
      const tier = game.ui.layout(label);
      const title = game.ui.nodes("pause").find(n => n.text === "Acquire the Bomb Bag" && game.ui.look(n).fontWeight === 700)!;
      assert.ok(tier.height > 0 && tier.height < 2 * game.ui.look(label).fontSize);
      assert.ok(tier.width >= game.ui.layout(title).width);
      assert.ok(tier.y + tier.height <= game.ui.layout(title).y);
      assert.deepEqual(game.faults, []);
    },
  },
  "pane repeats only sustained directions and keeps the selected row visible across columns": {
    fake: true, run: async (game, assert) => {
      await open(game);
      await move(game, "right");
      const list = (tier = "green") => game.ui.find({ focusKey: "achievements-" + tier });
      const selected = (tier = "green") => Number(list(tier).props?.selected);
      hold(game, "down");
      await game.frames(12);
      release(game);
      await game.frames(24);
      assert.equal(selected(), 1);
      hold(game, "down");
      await game.frames(15);
      assert.equal(selected(), 2);
      await game.frames(90);
      const row = selected();
      const offset = game.ui.scroll(list()).offset;
      assert.ok(row > 15 && offset > 0);
      assert.ok(row * 65 >= offset && (row + 1) * 65 <= offset + game.ui.layout(list()).height);
      assert.equal(game.ui.scroll(list("blue")).offset, 0);
      release(game);
      await game.frames(32);
      assert.equal(selected(), row);
      assert.equal(game.ui.scroll(list()).offset, offset);
      await move(game, "right");
      assert.equal(selected("blue"), Math.floor(row + 0.5 - offset / 65));
      await move(game, "left");
      assert.equal(selected(), row);
      await move(game, "down");
      assert.equal(selected(), row + 1);
      hold(game, "up", true);
      await game.frames(145);
      assert.equal(selected(), 0);
      assert.equal(game.ui.scroll(list()).offset, 0);
      assert.equal(focus(game), "achievements-green");
      release(game);
      await game.frames(5);
      assert.deepEqual(game.faults, []);
    },
  },
  "crosses independently scrolled tiers at the selected row's screen centre": {
    fake: true, run: async (game, assert) => {
      await open(game);
      await move(game, "right");
      for (let step = 0; step < 4; step++) await move(game, "down");
      const list = (tier: string) => game.ui.find({ focusKey: "achievements-" + tier });
      const offset = (tier: string) => game.ui.scroll(list(tier)).offset;
      const cross = async (direction: "left" | "right", from: string, to: string) => {
        const centre = (Number(list(from).props?.selected) + 0.5) * 65 - offset(from);
        const target = Math.floor((centre + offset(to)) / 65);
        await move(game, direction);
        assert.equal(list(to).props?.selected, target, from + " at " + offset(from) + " to " + to + " at " + offset(to));
      };
      const scroll = async (tier: string, notches: number) => {
        game.ui.wheel(list(tier), notches);
        await game.frames(60);
      };
      for (const tier of ["blue", "blue", "green", "blue"]) {
        await scroll(tier, 1);
        await cross("right", "green", "blue");
        await cross("left", "blue", "green");
      }
      await scroll("blue", 100);
      await cross("right", "green", "blue");
      await cross("left", "blue", "green");
      await scroll("blue", -4);
      await cross("right", "green", "blue");
      await cross("left", "blue", "green");
      for (let step = 0; step < 12; step++) await move(game, "down");
      await game.frames(30);
      await scroll("green", 1);
      await cross("right", "green", "blue");
      await cross("left", "blue", "green");
      assert.deepEqual(game.faults, []);
    },
  },
  "a pointer can select a clipped row and cross tiers at the revealed centre, just like a controller": {
    fake: true, run: async (game, assert) => {
      await open(game);
      await move(game, "right");
      const list = (tier: string) => game.ui.find({ focusKey: "achievements-" + tier });
      game.ui.wheel(list("green"), 1);
      await game.frames(40);
      game.ui.wheel(list("blue"), 2);
      await game.frames(40);
      const offset = game.ui.scroll(list("green")).offset;
      const height = game.ui.layout(list("green")).height;
      const bottom = offset + height;
      const index = Math.floor(bottom / 65);
      assert.ok(index * 65 < bottom && (index + 1) * 65 > bottom);
      game.ui.change(list("green"), index - 1);
      await game.frames(4);
      // FakeUI clicks at a node's unscrolled layout centre. Find a point
      // inside the visible part of the next row after the wheel movement.
      const green = list("green");
      const origin = game.ui.layout(green).y;
      const hit = game.ui.nodes("pause").find(node => {
        if (node.parent !== green.id) return false;
        const bounds = game.ui.layout(node);
        const y = bounds.y + bounds.height / 2 - origin;
        return y >= 0 && y < height && Math.floor((y + offset) / 65) === index;
      });
      assert.ok(hit);
      game.ui.click(hit!);
      await game.frames(10);
      assert.equal(list("green").props?.selected, index);
      const clickOffset = game.ui.scroll(list("green")).offset;
      assert.equal(clickOffset, (index + 1) * 65 - height);
      const centre = (index + 0.5) * 65 - clickOffset;
      const blueOffset = game.ui.scroll(list("blue")).offset;
      await move(game, "right");
      assert.equal(list("blue").props?.selected, Math.floor((centre + blueOffset) / 65));

      // Re-create the same clipping for the controller. Starting from the
      // pointer's revealed position would leave nothing to scroll.
      await move(game, "left");
      game.ui.wheel(list("green"), -10);
      await game.frames(40);
      game.ui.wheel(list("green"), 1);
      await game.frames(40);
      game.ui.change(list("green"), index - 1);
      await game.frames(4);
      assert.equal(game.ui.scroll(list("green")).offset, offset);
      await move(game, "down");
      await game.frames(40);
      const revealed = game.ui.scroll(list("green")).offset;
      assert.equal(list("green").props?.selected, index);
      assert.equal(revealed, clickOffset);
      const revealedCentre = (index + 0.5) * 65 - revealed;
      await move(game, "confirm");
      await move(game, "right");
      assert.equal(list("blue").props?.selected, Math.floor((revealedCentre + blueOffset) / 65));
      assert.deepEqual(game.faults, []);
    },
  },
  "distinguishes the last visible row from the bottom in a short filtered tier": {
    fake: true, run: async (game, assert) => {
      const earned = (tier: string, count: number) => catalog.filter(e => e.tier === tier).slice(0, count).map(e => e.id);
      const ids = [...earned("green", 4), ...earned("blue", 13), ...earned("red", 10)];
      game.seedStorage("profile", { "unlocked-base": { revision: 2, ids } });
      await open(game);
      await move(game, "down");
      await move(game, "confirm");
      await move(game, "right");
      const list = (tier: string) => game.ui.find({ focusKey: "achievements-" + tier });
      for (const tier of ["blue", "red"]) {
        game.ui.wheel(list(tier), 2);
        await game.frames(40);
      }
      for (const [from, tier] of [["green", "blue"], ["blue", "red"]] as const) {
        const centre = (Number(list(from).props?.selected) + 0.5) * 65 - game.ui.scroll(list(from)).offset;
        const offset = game.ui.scroll(list(tier)).offset;
        assert.ok(offset > 0);
        await move(game, "right");
        assert.equal(list(tier).props?.selected, Math.floor((centre + offset) / 65), tier + " at " + offset);
      }
      assert.deepEqual(game.faults, []);
    },
  },
  "pane limits repeats to the focused tier and stops at the last row or page exit": {
    fake: true, run: async (game, assert) => {
      await open(game);
      hold(game, "down");
      await game.frames(50);
      assert.equal(game.ui.find({focusKey:"achievement-sidebar"}).props?.selected, 1);
      release(game);
      await move(game, "up");
      for (let i = 0; i < 3; i++) await move(game, "right");
      const red = () => game.ui.find({focusKey:"achievements-red"});
      const last = catalog.filter(e => e.tier === "red").length - 1;
      hold(game, "down", true);
      await game.frames(150, {dt: 1 / 30});
      assert.equal(red().props?.selected, last);
      assert.equal(focus(game), "achievements-red");
      release(game);
      await game.frames(4);
      hold(game, "up");
      await game.frames(70);
      game.menu.selectPage("system");
      await game.frames(2); // Deliver onExit and flush the last active frame's selection.
      const row = Number(red().props?.selected);
      assert.ok(row < last - 1 && row > 0);
      await game.frames(60);
      assert.equal(red().props?.selected, row);
      release(game);
      assert.deepEqual(game.faults, []);
    },
  },
  "pane navigation stays in the tier and lines up rows across columns": {
    fake: true, run: async (game, assert) => {
      await open(game);
      assert.deepEqual(game.faults, []);
      assert.deepEqual(game.menu.pausePages, ["collection","equipment","items",{owner:"erlo68/achievements",id:"achievements",label:"Achievements"},"system"]);
      assert.equal(game.ui.nodes("window").length, 0);
      assert.equal(focus(game), "achievement-sidebar");
      await move(game, "down");
      assert.equal(game.ui.find({focusKey:"achievement-sidebar"}).props?.selected,1);
      await move(game, "up");
      assert.equal(focus(game), "achievement-sidebar");
      await move(game, "right");
      assert.equal(focus(game), "achievements-green");
      await move(game,"down");
      await move(game,"down");
      assert.equal(game.ui.find({focusKey:"achievements-green"}).props?.selected,2);
      await move(game,"right");
      assert.equal(focus(game),"achievements-blue");
      assert.equal(game.ui.find({focusKey:"achievements-blue"}).props?.selected,2);
      await move(game,"right");
      assert.equal(focus(game),"achievements-red");
      assert.equal(game.ui.find({focusKey:"achievements-red"}).props?.selected,2);
      await move(game,"left");
      await move(game,"left");
      await move(game,"left");
      assert.equal(focus(game), "achievement-sidebar");
      assert.deepEqual(game.faults, []);
    },
  },
  "pane keeps the filter on return, swaps in toast settings and hides cleanly": {
    fake: true, run: async (game, assert) => {
      await open(game);
      const choose = async (delta: number) => {
        for (let i=0; i<Math.abs(delta); i++) await move(game, delta>0?"down":"up");
        await move(game,"confirm");
      };
      await choose(1);
      assert.ok(game.ui.nodes("pause").some(n=>n.text==="No achievements unlocked yet."));
      game.menu.selectPage("system");
      await game.frames(2);
      game.menu.selectPage({id:"achievements"});
      await game.frames(2);
      assert.ok(game.ui.nodes("pause").some(n=>n.text==="No achievements unlocked yet."));
      await choose(2);
      assert.ok(game.ui.nodes("pause").some(n=>n.text==="Preview Toast"));
      await choose(-1);
      assert.ok(!game.ui.nodes("pause").some(n=>n.text==="Unavailable"));
      assert.ok(!game.ui.nodes("pause").some(n=>n.text==="Requires support for saved times"));
      game.setSetting("achievements_enabled",false);
      await game.frames(3);
      assert.deepEqual(game.menu.pausePages,["collection","equipment","items","system"]);
      game.setSetting("achievements_enabled",true);
      await game.frames(5);
      assert.equal(game.menu.pausePages.length,5);
      assert.deepEqual(game.faults,[]);
    }
  },
  "pane edges keep the same column and independently scrolled lists preserve screen position": {
    fake: true, run: async (game, assert) => {
      await open(game);
      const list = (tier:string) => game.ui.find({focusKey:"achievements-" + tier});
      await move(game, "up");
      assert.equal(focus(game), "achievement-sidebar");
      await move(game,"right");
      await move(game,"up");
      assert.equal(focus(game),"achievements-green");
      for (let i=0; i<14; i++) await move(game,"down");
      await game.frames(24);
      const green = list("green");
      const size = game.ui.layout(green);
      const scrolled = game.ui.scroll(green).offset;
      assert.ok(scrolled > 0, "Green must scroll");
      assert.equal(game.ui.scroll(list("blue")).offset,0);
      const screenRow = Math.floor((14.5*65 - scrolled)/65);
      await move(game,"right");
      assert.equal(focus(game),"achievements-blue");
      assert.equal(list("blue").props?.selected,screenRow, JSON.stringify({size,scrolled,screenRow,blue:list("blue").props}));
      await move(game,"left");
      assert.equal(list("green").props?.selected,14);
      const last = catalog.filter(e=>e.tier==="green").length-1;
      game.ui.change(list("green"),last);
      await game.frames(4);
      await move(game,"down");
      assert.equal(focus(game),"achievements-green");
      assert.deepEqual(game.faults,[]);
    }
  },
  "pane accepts pointer filters, wheel scrolling and toast previews": {
    fake: true, run: async (game, assert) => {
      await open(game);
      const click = async(text:string) => {
        const node = game.ui.nodes("pause").find(n=>n.text===text);
        assert.ok(node, text);
        game.ui.click(node!);
        await game.frames(5);
      };
      await click("Unlocked (0)");
      assert.ok(game.ui.nodes("pause").some(n=>n.text==="No achievements unlocked yet."));
      await click("Locked (158)");
      const list = game.ui.find({focusKey:"achievements-blue"});
      game.ui.wheel(list, 3);
      await game.frames(20);
      assert.ok(game.ui.scroll(list).offset > 0);
      assert.equal(game.ui.scroll(game.ui.find({focusKey:"achievements-green"})).offset,0);
      await click("Toast Settings");
      const preview = game.ui.nodes("pause").find(n=>n.props?.focusKey==="preview-gold");
      assert.ok(preview);
      game.ui.click(preview!);
      await game.frames(6);
      assert.ok(game.ui.nodes("hud").some(n=>n.kind==="Canvas"));
      assert.deepEqual(game.faults,[]);
    }
  },
  "pane picks up the game caption and translates the filters": {
    fake: true, run: async (game, assert) => {
      game.menu.setGameLang("de").setLang("de");
      await open(game);
      assert.deepEqual(game.menu.activePage, {owner:"erlo68/achievements",id:"achievements",label:"Erfolge"});
      assert.ok(game.ui.nodes("pause").some(n=>n.text==="Alle (0/159)"));
      assert.deepEqual(game.faults,[]);
    },
  },
  "pane opens toast options from the sidebar and returns by controller": {
    fake: true, run: async (game, assert) => {
      await open(game);
      for (let i=0; i<3; i++) await move(game,"down");
      await move(game,"down");
      assert.equal(focus(game),"achievement-sidebar");
      await move(game,"confirm");
      await move(game,"right");
      assert.notEqual(focus(game),"achievement-sidebar");
      // A choice changes value on Left/Right. The first preview button permits a return to the sidebar.
      for (let i=0; i<9; i++) await move(game,"up");
      for (let i=0; i<5 && focus(game)!=="achievement-sidebar"; i++) await move(game,"left");
      assert.equal(focus(game),"achievement-sidebar");
      assert.deepEqual(game.faults,[]);
    }
  },
  "all timed medals still count for Gold": (_game,assert) => {
    const nonTimed = catalog.filter(e=>!e.bossTiming);
    assert.equal(nonTimed.length,102);
    assert.equal(catalog.length,158);
    const earned = new Set(nonTimed.map(e=>e.id));
    const read = progressReader({flag:()=>1,stat:()=>100,held:()=>1,reward:()=>1,bossTime:()=>undefined});
    assert.deepEqual(newAwards(earned,read),[]);
    for (const entry of catalog) earned.add(entry.id);
    assert.deepEqual(newAwards(earned,read),[goldId]);
  },
} satisfies Tests;
