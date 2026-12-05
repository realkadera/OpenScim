// Checks a takeover (client/engine/recordingTakeover.js) against real game recordings: at every tick of each
// recording it takes the fight over, plays on with the player walking where the recording has them, unhurt, and
// compares what the run does next with what the game did. Recordings are the Outside plugin's or Encounter
// Recorder's .jsonl.gz files (format 6); they are game data and never committed, so this runs on your own.
//
//   node tools/check-recording-takeover.mjs [--verbose] <recording.jsonl.gz> ...
//
// For Vardorvis, per tick taken over, the first of each within 12 ticks:
//   slot    his next slash, strangle or dart
//   set     the next axe set's tendrils (not counted where either the game or the run had a strangle instead)
//   bleed   the bleed's hits within 5 ticks
//   spikes  the spikes within 5 ticks of the cracks under way, on a player standing where the game's stood
//   heads   the heads' gazes within 5 ticks
// A difference is not always the takeover's: where the game does what the simulator does not model, every tick
// before it differs (his slot after darts, an axe set due on his slot). Refusals are counted by reason.
//
// For the Fortis Colosseum, every 10th tick (--every=N for another step), played on for up to 70 ticks:
//   wave     a wave taken over from its start: its monsters on the game's tiles, on the tick before the game's
//   placed   between a choice and its wave: the wave placed on the game's tick
//   minimus  after a wave: Minimus there on the game's tick, with an offer for the game's next wave
//   reinforcements  a wave's reinforcements on the game's tick and tiles, where the recording had them
//
// For the Maggot King, every 10th tick too (--every=N), played on for up to 20 ticks:
//   turn     his first turn in the run (a spit, a slam or a screech) on the game's tick
//   kind     its kind the game's (the rotation's style, or a slam), where both are attacks: whether the rotation
//            ends is drawn where it may
//   bile     the bile of a spit that had landed, on the floor on the game's tick (but where the player stood)
// The game's turn comes later than the run's where he walks before a slam (the simulator slams on time).
//
// For Araxxor, every 10th tick too (--every=N), played on for up to 20 ticks:
//   attack   his first attack in the run on the game's tick
//   kind     its kind the game's: his special, his cleave, his melee or his magic and ranged (which of the two is
//            the player's defence's, as the run has the player)
//   hatch    the next egg hatching on the game's tick
//   araxyte  each araxyte's first attack in the run no sooner than the game's (it may walk longer in the run)
//
// For the Leviathan, every 10th tick too (--every=N), played on for up to 20 ticks:
//   turn     its first orb or bite in the run on the game's tick (not counted where a stun, a special or the enrage
//            comes first in the game), and an orb's flight the game's
//   roar     the next rocks of a roar (or an enraged wave) on the game's tick, where no stun comes first
//   strike   each of the lightning's strikes in the run on the game's sector
//   pathfinder, tornado  each one's tile in the run the game's, tick by tick
//
// For Yama, every 10th tick too (--every=N), played on for up to 20 ticks (the recording's player in the first room
// of the Judge, as the run has him):
//   act      in phases 1 and 2, his first slot in the run on the game's tick and of its kind (an attack of its style
//            or a melee on either side: whether he melees is where the players stand; a special, the flares,
//            "Begone"); where the plan's flares may yet come either side of a shadow special the run draws, and may
//            differ. The run's player does not attack: "Begone" comes only where his hitpoints were past the mark
//   phase    the next change of phase that no hit decides (the Judge after "Begone", the return after his death, and
//            "Begone" after a slot past the mark) on the game's tick
//   judge    the Judge's next attack on the game's tick
//   attack   in phase 3, his first magic or ranged attack on the game's tick and of its style (not counted where the
//            game's is a melee)
//   flare    each flare going off on the game's tick
//
// For the Mad Angel, every 10th tick too (--every=N), played on for up to 20 ticks, where her fight has begun (not
// counted past her death or a waking again in a trip):
//   turn     her first turn in the run on the game's tick: a swing, a special, the enrage
//   kind     its kind: a swing, a special or the enrage; the special by name only where one is left in her round (a
//            fresh round's first is a coin toss). Where only one of them enrages, counted only with no hit on her
//            in the game before it (the run's player does not attack)
//   cleave   the cleaves still to come of a sweep under way, on the game's ticks
//   way      each one's way, where the game's sequence shows her facing (whether it goes across is the sim's coin toss)
//   landing  the ball in flight bouncing or exploding as the game's did, on its tick
//   strike   a smite's strikes still to come on the game's ticks (its impact graphic on the player the tick before)
//
// For the Archive Guardian, every 10th tick too (--every=N), played on for up to 20 ticks, where its fight has begun
// (the run's player alone: a raid's others are not in it, and the run's does not attack):
//   turn     its first turn in the run (rocks, a slam, mushrooms, a Hyper Beam) on the game's tick, where the game's
//            Guardian did not land or rise first; enraged, its kind too (mushrooms and the beam in turn). Not counted
//            where the run's Guardian chased its lone player first and the game's did not (refused
//            turn-after-run-chase): its target was another raider, nearer it
//   fly      its flight after its waking on the game's tick
//   land     a fall under way ending on the game's tick
//   rise     its rise from the ground on the game's tick (not where it rose enraged: the game's waits for a vine's
//            tick, the simulator's rises at once)
//   vine     the ticks the vines grow on, the game's (one a player) and the run's, to its rise
//   beam     a Hyper Beam on its way hitting the player on the game's tick, where it hit the recording's player
//
// For Zulrah, every 10th tick too (--every=N), played on for up to 20 ticks, where its fight has begun (not past its
// death):
//   act      its first action in the run (a shot, venom, an egg, a slam or its dive) on the game's tick, and of the
//            game's kind (the simulator's list of a phase may differ from the game's: takeover.js)
//   emerge   its next surfacing on the game's tick, where its dive comes next or is under way; and in the game's form
//            and place (place) where the rotation was known
//   cloud    each cloud in the air landing on the game's tick and tile
//   hatch    each egg in the air hatching on the game's tick and tile
//   shot     each shot in the air hitting the player on the game's tick
//
// For Phosani's Nightmare, every 10th tick too (--every=N), played on for up to 20 ticks, where she is awake (not
// past her death):
//   turn     her next turn (a standard attack or a special) on the game's tick, in her shield's or the totems' stage
//   kind     and of the game's kind (her leave for her flowers or her surge counts as either; after another turn the
//            order is the simulator's)
//   form     her next change of form (her blast form, her next phase's, her desperation's) on the game's tick, where
//            the player's hits do not decide it (the totems charged, or her blast under way)
//   blast    her blast on the sleepwalkers on the game's tick, where none of them is still walking
//   clawend  the end of a run of her claws on the game's tick
//   curse    her curse wearing off on the game's tick
//   burst    her parasite bursting out of the player on the game's tick
//
// For the Corrupted Hunllef, every 10th tick too (--every=N), played on for up to 20 ticks, from the player's coming
// into his room (not past his death):
//   attack   his next attack on the game's tick, and of the game's style (ranged, or magic with or without the
//            prayer disabled; his tornadoes)
//   switch   his switch of style under way (after his fourth attack) on the game's tick, to the game's style
//   tornado  his tornadoes coming and going on the game's ticks
//   floor    the floor's pattern under way burning and clearing on the game's ticks, where his hitpoints stay in
//            their third
//
// For the Doom of Mokhaiotl, every 10th tick too (--every=N), played on for up to 20 ticks within the delve taken
// over, where he has surfaced (not past his death):
//   turn     his next turn (an orb, a rock, the tongue, the shield raised, the earth's turn) on the game's tick, where
//            he is at his attacks and no melee charge is under way or still to be drawn. Taken over on the tick of
//            his turn for the earth, the run's comes a tick late: nothing of it shows till the earth comes up
//   kind     and of the game's kind (which of them is the simulator's draw: takeover.js)
//   wave     the shockwaves under way slamming and ending on the game's ticks
//   eye      a burrow's next eye on the game's tick, and its surfacing (surface)
//   shot     each orb in the air hitting the player on the game's tick
//   rock     each rock in the air standing on the game's tick and tile
//   larva    each larva's next step on the game's tick
//
// For Duke Sucellus, every 10th tick too (--every=N), played on for up to 20 ticks, from his waking (not past his
// death):
//   act      his next action (a standard attack, his gaze, his gas) on the game's tick, and of the game's kind
//   slam     a slam to come hitting the player on the game's tick, or not, as the recording's player stood
//   gaze     a gaze under way finding the player or not as the game's did (its check before the takeover), its hit
//            on the game's tick
//   spit     each spit still to come on the game's tick, at the game's vent (the run's player aims it)
//   gas      each cloud on the floor or on its way going on the game's tick
//
// For Vorkath, every 10th tick too (--every=N), played on for up to 20 ticks, from her rise (not past her death):
//   turn     her next turn in the run on the game's tick
//   kind     its kind the game's: a standard attack, the acid or the icy breath (which standard attack is the run's
//            roll); not counted where the recording has not yet shown which special comes next and one comes
//   rapid    the rapid fire of an acid under way shot on the game's ticks
//   freeze   an icy breath under way freezing the player on the game's tick
//   spawn    the spawn on its way landing on the game's tick
//   resume   her first turn after the spawn is gone, on the game's tick
//   landing  each attack in the air (a shot, a breath, a fireball) landing on the game's tick
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { installHooks } from "./determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, healHitsplatType } = await import("../client/engine/gameRecording.js");
const { takeOverRecording, localTileOf } = await import("../client/engine/recordingTakeover.js");
const { encounterRegistry } = await import("../client/encounters/registry.js");
const { maggotKingTakeoverRules } = await import("../client/encounters/maggot-king/encounter.js");
const { readMaggotKingFight } = await import("../client/encounters/maggot-king/takeover.js");
const { araxxorTakeoverRules } = await import("../client/encounters/araxxor/encounter.js");
const { readAraxxorFight } = await import("../client/encounters/araxxor/takeover.js");
const { leviathanTakeoverRules } = await import("../client/encounters/leviathan/encounter.js");
const { readLeviathanFight } = await import("../client/encounters/leviathan/takeover.js");
const { lightningSectors } = await import("../client/encounters/leviathan/geometry.js");
const { readYamaFight, yamaRecording } = await import("../client/encounters/yama/takeover.js");
const { duoRoomOffsetX } = await import("../client/encounters/yama/fullFightData.js");
const { madAngelTakeoverRules } = await import("../client/encounters/mad-angel/encounter.js");
const { readMadAngelFight } = await import("../client/encounters/mad-angel/takeover.js");
const { archiveGuardianTakeoverRules } = await import("../client/encounters/archive-guardian/encounter.js");
const { readArchiveGuardianFight } = await import("../client/encounters/archive-guardian/takeover.js");
const { zulrahTakeoverRules } = await import("../client/encounters/zulrah/encounter.js");
const { readZulrahFight } = await import("../client/encounters/zulrah/takeover.js");
const { phosanisTakeoverRules } = await import("../client/encounters/phosanis-nightmare/encounter.js");
const { readPhosaniFight } = await import("../client/encounters/phosanis-nightmare/takeover.js");
const { seqIds: phosaniSeqs } = await import("../client/encounters/phosanis-nightmare/ids.js");
const { corruptedHunllefTakeoverRules } = await import("../client/encounters/corrupted-hunllef/encounter.js");
const { readHunllefFight } = await import("../client/encounters/corrupted-hunllef/takeover.js");
const { doomTakeoverRules } = await import("../client/encounters/doom-of-mokhaiotl/encounter.js");
const { readDoomRun, replayDoomTurns } = await import("../client/encounters/doom-of-mokhaiotl/takeover.js");
const { dukeTakeoverRules } = await import("../client/encounters/duke-sucellus/encounter.js");
const { readDukeFight, replayDukeActions } = await import("../client/encounters/duke-sucellus/takeover.js");
const { vorkathTakeoverRules } = await import("../client/encounters/vorkath/encounter.js");
const { readVorkathFight } = await import("../client/encounters/vorkath/takeover.js");

const verbose = process.argv.includes("--verbose");
const every = Number(process.argv.find((arg) => arg.startsWith("--every="))?.slice(8) ?? 10);
const files = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
if (!files.length) {
  console.error("usage: node tools/check-recording-takeover.mjs [--verbose] <recording.jsonl.gz> ...");
  process.exit(2);
}
const objTypeLoader = { load: (id) => ({ id, name: "item " + id, stackable: false, weight: 0, noted: false }) };
const window = 12, shortWindow = 5;
const ids = { boss: 12223, tendril: 12225 };
const anims = { slash: 10340, dart: 10341, strangleStart: 10342 };
const totals = {};
const count = (name, same, detail) => {
  totals[name] ??= { same: 0, all: 0, differ: [] };
  totals[name].all++;
  if (same) totals[name].same++;
  else totals[name].differ.push(detail);
};
const refused = {};

for (const file of files) {
  const text = file.endsWith(".gz") ? gunzipSync(readFileSync(file)).toString("utf8") : readFileSync(file, "utf8");
  const recording = parseRecording(text);
  const name = file.split(/[\\/]/).at(-1);
  const lines = recording.lines;
  const ticks = new Map(lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const bossAnims = lines.filter((line) => line.e === "anim" && line.who?.id === ids.boss).map((line) => [line.t, line.a]);
  const sets = [...new Set(lines.filter((line) => line.e === "npc_spawn" && line.who?.id === ids.tendril).map((line) => line.t))];
  const meHits = lines.filter((line) => line.e === "hit" && line.who?.k === "me");
  const colosseum = lines.some((line) => line.e === "chat" && /Wave: \d+$/.test(String(line.text)));
  const maggotKing = lines.some((line) => line.e === "npc_spawn" && line.who?.id === maggotKingTakeoverRules.ids.king);
  const araxxor = lines.some((line) => line.e === "npc_spawn" && line.who?.id === araxxorTakeoverRules.ids.boss);
  const leviathan = lines.some((line) => line.e === "npc_spawn" && line.who?.id === leviathanTakeoverRules.ids.boss);
  const yama = lines.some((line) => (line.e === "npc_spawn" || line.e === "anim") && [yamaRecording.ids.yama, yamaRecording.ids.throneYama].includes(line.who?.id));
  const madAngel = lines.some((line) => madAngelTakeoverRules.ids.forms.includes(line.who?.id));
  const archiveGuardian = lines.some((line) => archiveGuardianTakeoverRules.ids.forms.includes(line.who?.id));
  const zulrah = lines.some((line) => zulrahTakeoverRules.ids.forms.includes(line.who?.id));
  const phosani = lines.some((line) => phosanisTakeoverRules.ids.boss.includes(line.who?.id));
  const hunllef = lines.some((line) => corruptedHunllefTakeoverRules.ids.boss.includes(line.who?.id));
  const doom = lines.some((line) => doomTakeoverRules.ids.forms.includes(line.who?.id));
  const duke = lines.some((line) => line.who?.id === dukeTakeoverRules.ids.boss);
  const vorkath = lines.some((line) => line.who?.id === vorkathTakeoverRules.ids.vorkath);
  for (let T = recording.firstTick; T <= recording.lastTick - window; T += colosseum || maggotKing || araxxor || leviathan || yama || madAngel || archiveGuardian || zulrah || phosani || hunllef || doom || duke || vorkath ? every : 1) {
    let taken;
    try {
      taken = takeOverRecording(recording, T);
    } catch (error) {
      refused[error.reason ?? error.message] = (refused[error.reason ?? error.message] ?? 0) + 1;
      continue;
    }
    if (taken.kind === "colosseum") {
      checkColosseum(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "maggot_king") {
      checkMaggotKing(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "araxxor") {
      checkAraxxor(recording, T, taken, name);
      continue;
    }
    if (taken.kind in leviathanTakeoverRules.kinds) {
      checkLeviathan(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "yama_full") {
      checkYama(recording, T, taken, name);
      continue;
    }
    if (taken.kind === madAngelTakeoverRules.kind) {
      checkMadAngel(recording, T, taken, name);
      continue;
    }
    if (taken.kind === archiveGuardianTakeoverRules.kind) {
      checkArchiveGuardian(recording, T, taken, name);
      continue;
    }
    if (taken.kind === zulrahTakeoverRules.kind) {
      checkZulrah(recording, T, taken, name);
      continue;
    }
    if (taken.kind === phosanisTakeoverRules.kind) {
      checkPhosani(recording, T, taken, name);
      continue;
    }
    if (taken.kind === corruptedHunllefTakeoverRules.kind) {
      checkHunllef(recording, T, taken, name);
      continue;
    }
    if (Object.values(doomTakeoverRules.kinds).includes(taken.kind)) {
      checkDoom(recording, T, taken, name);
      continue;
    }
    if (taken.kind in dukeTakeoverRules.kinds) {
      checkDuke(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "vorkath") {
      checkVorkath(recording, T, taken, name);
      continue;
    }
    const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
    const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
    const takeover = taken.config.encounterConfig.options.takeover;
    const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
    engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
    const run = { slot: null, set: null, strangle: false, bleed: [], spikes: [], heads: [] };
    for (let n = 1; n <= window; n++) {
      engine.advanceTick(meAt(T + n) ?? engine.player().position);
      const clips = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations.map((a) => a.actorId + " " + a.clipId));
      if (run.slot === null && clips.some((clip) => ["vardorvis attack", "vardorvis strangleStart", "vardorvis dash"].includes(clip))) run.slot = T + n;
      if (run.set === null && clips.some((clip) => clip.endsWith(" rise"))) run.set = T + n;
      if (engine.encounter.strangleDue || engine.encounter.held) run.strangle = true;
      if (n <= shortWindow)
        for (const hit of engine.damageHistory.filter((hit) => hit.tick === n)) {
          if (hit.source === "Vardorvis' bleed") run.bleed.push(T + n);
          if (hit.source === "Vardorvis' spikes") run.spikes.push(T + n);
          if (hit.source === "Vardorvis' head") run.heads.push(T + n);
        }
    }
    const within = (t) => (t !== null && t !== undefined && t <= T + window ? t : null);
    const at = `${name} ${T}`;
    if (takeover.fightStart !== null) {
      const slot = within(bossAnims.find(([t, a]) => t > T && Object.values(anims).includes(a))?.[0]);
      count("slot", slot === run.slot, `${at}: game ${slot}, run ${run.slot}`);
      const strangled = bossAnims.some(([t, a]) => t > T && t <= T + window && a === anims.strangleStart) || run.strangle;
      const set = within(sets.find((t) => t > T));
      if (!strangled) count("set", set === run.set, `${at}: game ${set}, run ${run.set}`);
    }
    const game = (type) => meHits.filter((hit) => hit.t > T && hit.t <= T + shortWindow && hit.type === type).map((hit) => hit.t);
    if (takeover.bleed) count("bleed", String(game(67)) === String(run.bleed), `${at}: game ${game(67)}, run ${run.bleed}`);
    if (takeover.cracks.length) {
      const due = takeover.cracks.filter((crack) => crack.tick <= shortWindow && crack.tiles.some((tile) => String(tile) === String(meAt(T + crack.tick - 1)))).map((crack) => T + crack.tick);
      count("spikes", String(due) === String(run.spikes), `${at}: due ${due}, run ${run.spikes}`);
    }
    if (takeover.heads.length) {
      const due = takeover.heads.flatMap((head) => head.impacts.map((impact) => T + impact.impactTick)).filter((t) => t <= T + shortWindow).sort((a, b) => a - b);
      count("heads", String(due) === String([...run.heads].sort((a, b) => a - b)), `${at}: due ${due}, run ${run.heads}`);
    }
  }
}
// The Colosseum taken over at T: what the run places, and when, against what the game did.
function checkColosseum(recording, T, taken, name) {
  const { lines } = recording;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant("colosseum").mapSquare);
  const ticks = new Map(lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const plain = (text) => String(text ?? "").replace(/@[a-z_]+@/g, "").trim();
  const placements = lines.filter((line) => line.e === "chat" && /^Wave: \d+$/.test(plain(line.text))).map((line) => ({ wave: Number(plain(line.text).slice(6)), t: line.t }));
  const monsterIds = new Set([12810, 12811, 12812, 12814, 12815, 12816, 12817, 12818, 12819]);
  const spawnsAt = (t) => lines.filter((line) => line.e === "npc_spawn" && line.t === t && monsterIds.has(line.who?.id)).map((line) => toLocal(line.tile).join(",")).sort();
  const minimusAt = lines.filter((line) => line.e === "npc_spawn" && line.who?.id === 12808).map((line) => line.t);
  const takeover = taken.config.encounterConfig.options.takeover;
  const start = taken.tick;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const placedIds = new Set();
  const placed = [];
  let minimus = null;
  for (let n = 1; n <= 70 && start + n <= recording.lastTick; n++) {
    engine.advanceTick(toLocal(ticks.get(start + n)?.me?.tile) ?? engine.player().position);
    const fresh = [...engine.worldState.actors.values()].filter((actor) => /^colosseum_(?!bees|solarflare|totem|minimus)/.test(actor.id) && !placedIds.has(actor.id));
    for (const actor of fresh) placedIds.add(actor.id);
    if (fresh.length) placed.push({ t: start + n, tiles: fresh.map((actor) => actor.position.join(",")).sort() });
    if (minimus === null && engine.worldState.getNpc?.("colosseum_minimus")) minimus = start + n;
  }
  const at = `${name} ${T}`;
  const next = placements.find((placement) => placement.t > start);
  if (takeover.spawns) {
    const game = spawnsAt(start + 1);
    count("wave", String(placed[0]?.t) === String(start + 1) && String(placed[0]?.tiles) === String(game), `${at}: game ${start + 1} ${game}, run ${placed[0]?.t} ${placed[0]?.tiles}`);
    if (takeover.reinforcements) {
      const later = lines.find((line) => line.e === "npc_spawn" && line.t > start + 1 && monsterIds.has(line.who?.id))?.t;
      if (later !== undefined && later - start <= 70) count("reinforcements", String(placed[1]?.t) === String(later) && String(placed[1]?.tiles) === String(spawnsAt(later)), `${at}: game ${later} ${spawnsAt(later)}, run ${placed[1]?.t} ${placed[1]?.tiles}`);
    }
  } else if (takeover.phase === "countdown") {
    count("placed", next !== undefined && placed[0]?.t === next.t, `${at}: game ${next?.t}, run ${placed[0]?.t}`);
  } else if (takeover.phase === "intermission") {
    const due = minimusAt.find((t) => t > T);
    const already = minimusAt.some((t) => t <= T && t > (placements.filter((placement) => placement.t <= T).at(-1)?.t ?? -1));
    // where the player left at the chest there is no next wave to hold the offer to: only Minimus is counted
    count("minimus", (already ? minimus === start + 1 : minimus === due) && (next === undefined || engine.encounter.offer?.wave === next.wave), `${at}: game ${already ? "there" : due}, run ${minimus}, offer for ${engine.encounter.offer?.wave} (game's wave ${next?.wave})`);
  }
}

// The Maggot King taken over at T: his first turn in the run, and the bile under way, against what the game did.
function checkMaggotKing(recording, T, taken, name) {
  const rules = maggotKingTakeoverRules;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const fight = readMaggotKingFight(recording, recording.lastTick, rules, toLocal);
  const takeover = taken.config.encounterConfig.options.takeover;
  const start = taken.tick;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const turns = ["range", "magic", "slam", "screech"];
  let first = null;
  const floorAt = new Map();
  for (let n = 1; n <= 20 && start + n <= recording.lastTick; n++) {
    engine.advanceTick(meAt(start + n) ?? engine.player().position);
    const clips = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations)
      .filter((animation) => animation.actorId === "maggot-king" && turns.includes(animation.clipId));
    if (first === null && clips.length) first = { t: start + n, turn: clips[0].clipId };
    floorAt.set(start + n, engine.getEncounterSnapshot().state);
  }
  const at = `${name} ${T}`;
  const game = fight.turns.find((turn) => turn.t > start && turn.turn !== "death");
  if (game && game.t <= start + 20) {
    count("turn", first?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${first?.t} ${first?.turn}`);
    if (first && game.turn !== "screech" && first.turn !== "screech") count("kind", first.turn === game.turn, `${at}: game ${game.turn}, run ${first.turn}`);
  }
  for (const bile of takeover.biles) {
    const t = start + bile.landsAt;
    const lying = floorAt.get(t)?.[bile.kind === "poison" ? "poisonBile" : "stickyBile"];
    if (!lying) continue;
    const stood = [meAt(t - 1), meAt(t)].filter(Boolean).map(String);
    count("bile", bile.tiles.every((tile) => stood.includes(String(tile)) || lying.some((other) => String(other) === String(tile))), `${at}: ${bile.kind} on ${bile.tiles.join(" ")} at ${t}`);
  }
}

// Araxxor taken over at T: his first attack and the next hatch in the run, and the araxytes' first attacks,
// against what the game did.
function checkAraxxor(recording, T, taken, name) {
  const rules = araxxorTakeoverRules;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const fight = readAraxxorFight(recording, recording.lastTick, rules, toLocal);
  const takeover = taken.config.encounterConfig.options.takeover;
  const start = taken.tick;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const kindOf = (turn) => (rules.specials.includes(turn) ? "special" : turn === "magic" || turn === "ranged" || turn === "range" ? "distant" : turn === "attack" ? "melee" : turn);
  const clips = new Set(["attack", "magic", "ranged", "range", "cleave", ...rules.specials]);
  let first = null, hatch = null;
  const araxyteFirst = new Map();
  const last = Math.min(recording.lastTick, fight.death ?? Infinity);
  for (let n = 1; n <= 20 && start + n <= last; n++) {
    engine.advanceTick(meAt(start + n) ?? engine.player().position);
    for (const { actorId, clipId } of engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations)) {
      if (actorId === "araxxor" && clips.has(clipId) && first === null) first = { t: start + n, kind: kindOf(clipId) };
      if (actorId.startsWith("araxyte-") && clipId === "hatch" && hatch === null) hatch = start + n;
      if (actorId.startsWith("araxyte-") && clipId === "attack" && !araxyteFirst.has(actorId)) araxyteFirst.set(actorId, start + n);
    }
  }
  const at = `${name} ${T}`;
  const game = fight.turns.find((turn) => turn.t > start && turn.t <= last);
  if (game && game.t <= start + 20 && (fight.enrage === null || start >= fight.enrage || game.t < fight.enrage)) {
    count("attack", first?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${first?.t} ${first?.kind}`);
    if (first) count("kind", first.kind === kindOf(game.turn), `${at}: game ${game.turn}, run ${first.kind}`);
  }
  const hatched = fight.hatches.find((t) => t > start);
  if (hatched !== undefined && hatched <= Math.min(start + 20, last - 1)) count("hatch", hatch === hatched, `${at}: game ${hatched}, run ${hatch}`);
  for (const araxyte of takeover.araxytes) {
    if (araxyte.type === "ruptura") continue;
    const real = [...fight.araxytes.values()].find((other) => other.index === araxyte.index && other.hatchTick === start + araxyte.hatchTick);
    const gameFirst = real?.attacks.find((t) => t > start);
    const runFirst = araxyteFirst.get("araxyte-" + araxyte.index);
    if (gameFirst !== undefined && gameFirst <= start + 20 && runFirst !== undefined) count("araxyte", runFirst >= gameFirst, `${at}: ${araxyte.type} game ${gameFirst}, run ${runFirst}`);
  }
}

// The Leviathan taken over at T: its first turn in the run, its next rocks, the lightning's strikes, the pathfinder's
// and the tornado's tiles, against what the game did.
function checkLeviathan(recording, T, taken, name) {
  const rules = leviathanTakeoverRules;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const npcAt = (t, id) => toLocal(ticks.get(t)?.npcs?.find((npc) => npc.who?.id === id)?.tile);
  const fight = readLeviathanFight(recording, recording.lastTick, rules, toLocal);
  const lit = (tiles) => {
    const set = new Set(tiles.map(String));
    const shared = lightningSectors.map((sector) => sector.filter((tile) => set.has(String(tile))).length);
    return shared.indexOf(Math.max(...shared));
  };
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const run = { turn: null, roar: null, strikes: new Map() };
  const last = Math.min(recording.lastTick, fight.death ?? Infinity);
  const at = `${name} ${T}`;
  for (let n = 1; n <= 20 && T + n < last; n++) {
    engine.advanceTick(meAt(T + n) ?? engine.player().position);
    const events = engine.getLastTickEvents();
    const turn = events.find((event) => event.type === "zuk_attack" && event.sourceId === "leviathan");
    if (turn && run.turn === null) run.turn = { t: T + n, flight: turn.attack === "leviathan_bite" ? null : turn.impactTick - turn.launchTick };
    const graphics = events.filter((event) => event.type === "inferno_visual").flatMap((event) => event.graphics);
    if (run.roar === null && graphics.some((g) => rules.spots.falling.includes(g.spotAnimId))) run.roar = T + n;
    const struck = graphics.filter((g) => g.spotAnimId === rules.spots.lightningGround).map((g) => g.target.position);
    const gameStruck = fight.strikes.get(T + n);
    if (struck.length && gameStruck) count("strike", lit(struck) === lit(gameStruck), `${at}+${n}: game ${lit(gameStruck)}, run ${lit(struck)}`);
    for (const [label, id, actorId] of [["pathfinder", rules.ids.pathfinder, "abyssal-pathfinder"], ["tornado", rules.ids.tornado, "leviathan-tornado"]]) {
      const game = npcAt(T + n, id), mine = engine.worldState.actors.get(actorId)?.position;
      if (game && mine) count(label, String(game) === String(mine), `${at}+${n}: game ${game}, run ${mine}`);
    }
  }
  // What comes first in the game that the run does not do of itself: a stun, a special, the enrage.
  const enrage = fight.enrageSaid === null ? Infinity : fight.enrageSaid - rules.pathfinderTicks;
  const held = Math.min(fight.stuns.find((t) => t > T) ?? Infinity, fight.specials.find(([t]) => t > T)?.[0] ?? Infinity, enrage > T ? enrage - 1 : Infinity);
  const game = [...fight.orbs.filter((orb) => orb.t !== null && orb.t > T).map((orb) => ({ t: orb.t, flight: orb.lands - orb.t })), ...fight.bites.filter((t) => t > T).map((t) => ({ t, flight: null }))].sort((a, b) => a.t - b.t)[0];
  if (game && game.t <= Math.min(T + 20, last - 1) && game.t < held) {
    count("turn", run.turn?.t === game.t, `${at}: game ${game.t}, run ${run.turn?.t}`);
    if (run.turn?.t === game.t && game.flight !== null && run.turn.flight !== null) count("flight", run.turn.flight === game.flight, `${at}: game ${game.flight}, run ${run.turn.flight}`);
  }
  const rock = fight.rocks.find(({ t }) => t > T)?.t;
  if (rock !== undefined && rock <= Math.min(T + 20, last - 1) && rock < (fight.stuns.find((t) => t > T) ?? Infinity) && (rock < enrage || T >= enrage))
    count("roar", run.roar === rock, `${at}: game ${rock}, run ${run.roar}`);
}

// Yama taken over at T: his slots, the phases, the Judge's attacks, phase 3's attacks and the flares in the run,
// against what the game did.
function checkYama(recording, T, taken, name) {
  const R = yamaRecording;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const intoFirstRoom = (tile) => (tile && tile[0] >= duoRoomOffsetX ? [tile[0] - duoRoomOffsetX, tile[1]] : tile);
  const meAt = (t) => intoFirstRoom(toLocal(ticks.get(t)?.me?.tile));
  const fight = readYamaFight(recording, recording.lastTick, toLocal);
  const start = taken.tick;
  const last = Math.min(recording.lastTick, fight.death ?? Infinity);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const full = engine.encounter.full;
  const startPhase = full.phase;
  const pastMark = full.pastMark;
  const styleOf = (attackKind) => (attackKind === "melee_crush" ? "melee" : attackKind === "range_shadow" ? "range" : attackKind === "magic_fire" ? "magic" : null);
  const run = { acts: [], phase: null, judge: null, attack: null, blasts: [] };
  for (let n = 1; n <= 20 && start + n < last; n++) {
    const t = start + n;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    const events = engine.getLastTickEvents();
    const state = engine.worldState.actors.get("yama")?.state;
    const kind = state?.latestAttackTick === n ? state.latestAttackKind : null;
    if (kind && full.phase !== "p3") run.acts.push(kind === "fireball" ? { t, kind: "flares" } : { t, kind: "auto", style: styleOf(kind) });
    if (kind && full.phase === "p3" && run.attack === null && (kind === "magic_fire" || kind === "range_shadow")) run.attack = { t, style: styleOf(kind) };
    for (const { actorId, clipId } of events.filter((event) => event.type === "colosseum_visual").flatMap((event) => event.animations)) {
      if (actorId === "yama" && ["p1special", "p2special", "begone"].includes(clipId)) run.acts.push({ t, kind: clipId === "begone" ? "begone" : "special" });
      if (actorId === "yama-judge" && clipId === "attack") run.judge ??= t;
    }
    for (const event of events) if (event.type === "voidflare_exploded") run.blasts.push(t);
    if (run.phase === null && full.phase !== startPhase) run.phase = { t, phase: full.phase };
  }
  const at = `${name} ${T}`;
  const kindAt = (t) => {
    const anims = fight.anims.get(t) ?? [];
    const spots = fight.spots.get(t) ?? [];
    if (anims.includes(R.seqs.p1special) || anims.includes(R.seqs.p2special)) return { kind: "special" };
    if (anims.includes(R.seqs.melee)) return { kind: "auto", style: "melee" };
    if (anims.includes(R.seqs.auto)) {
      const style = spots.map((id) => R.autoSpots[id]).find(Boolean);
      return style ? { kind: "auto", style } : { kind: "flares" };
    }
    if (anims.includes(R.seqs.begone)) return { kind: "begone" };
    return null;
  };
  const within = (t) => t !== undefined && t !== null && t > start && t <= Math.min(start + 20, last - 1);
  if (startPhase === "p1" || startPhase === "p2") {
    let game = null;
    for (let t = start + 1; within(t) && !game; t++) if (kindAt(t)) game = { t, ...kindAt(t) };
    const mine = run.acts.sort((a, b) => a.t - b.t)[0];
    if (game && (game.kind !== "begone" || pastMark))
      count("act", mine?.t === game.t && mine.kind === game.kind && (game.kind !== "auto" || game.style === "melee" || mine.style === "melee" || mine.style === game.style), `${at}: game ${game.t} ${game.kind} ${game.style ?? ""}, run ${mine?.t} ${mine?.kind} ${mine?.style ?? ""}`);
  }
  // The game's next change of phase: "Begone", a Judge, his death, the return; counted where no hit decides it.
  const back = (judge) => fight.teleports.map(([t]) => t).find((t) => judge.death !== null && t > judge.death);
  const changes = [...fight.begones.map((t) => [t, pastMark]), ...fight.judges.flatMap((judge) => [[judge.spawn, true], [judge.death, false], [back(judge), true]])].filter(([t]) => within(t)).sort((a, b) => a[0] - b[0]);
  if (changes.length && changes[0][1]) count("phase", run.phase?.t === changes[0][0], `${at}: game ${changes[0][0]}, run ${run.phase?.t} ${run.phase?.phase ?? ""}`);
  const judge = fight.judges.find((one) => one.spawn <= start && (one.death === null || one.death > start));
  const next = judge?.attacks.find(([t]) => t > start)?.[0];
  if (judge && within(next) && (judge.death === null || next < judge.death)) count("judge", run.judge === next, `${at}: game ${next}, run ${run.judge}`);
  if (startPhase === "p3") {
    let game = null;
    for (let t = start + 1; within(t) && !game; t++) if (kindAt(t)?.kind === "auto") game = { t, ...kindAt(t) };
    if (game && game.style !== "melee") count("attack", run.attack?.t === game.t && run.attack.style === game.style, `${at}: game ${game.t} ${game.style}, run ${run.attack?.t} ${run.attack?.style}`);
  }
  for (const flare of fight.flares.values()) {
    const blast = recording.lines.find((line) => line.e === "anim" && line.who?.id === R.ids.flare && line.a === R.seqs.flareBlast && line.t >= flare.spawn && line.t <= flare.spawn + 30 && fight.flares.get(line.who.i) === flare)?.t;
    if (flare.spawn <= start && within(blast)) count("flare", run.blasts.includes(blast), `${at}: game ${blast}, run ${run.blasts}`);
  }
}

// The Mad Angel taken over at T: her first turn, the cleaves of a sweep under way, the ball in flight and a smite's
// strikes in the run, against what the game did.
function checkMadAngel(recording, T, taken, name) {
  const rules = madAngelTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const fight = readMadAngelFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  if (fight.wake !== null && fight.wake > start) return; // she woke again (a trip): another fight
  const last = Math.min(recording.lastTick, start + 20, fight.dead ?? Infinity);
  const angleOf = { S: 0, W: 512, N: 1024, E: 1536 }; // encounter.js facingAngles
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const run = { turns: [], cleaves: new Map(), landings: new Map(), strikes: [] };
  let facing = engine.encounter.special?.facing ?? null;
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    for (const event of engine.getLastTickEvents()) {
      if (event.type === "overhead_text" && event.overheadText === rules.enrageText) run.turns.push({ t, turn: "enrage" });
      if (event.type !== "inferno_visual") continue;
      for (const { actorId, clipId } of event.animations ?? []) {
        if (actorId !== "mad-angel" || !clipId) continue;
        const turn = clipId === "melee" ? "swing" : clipId === "blast" ? "blast" : clipId.startsWith("smite") ? "smite" : clipId.endsWith("_draw") ? "sweep" : null;
        if (turn) run.turns.push({ t, turn });
        const step = /^sweep_.+_(cleave|across|reset)$/.exec(clipId)?.[1];
        if (step) run.cleaves.set(t, { facing });
      }
      if (event.graphics?.some((graphic) => graphic.spotAnimId === rules.spots.explosion)) run.landings.set(t, "explosion");
      if (event.projectiles?.some((projectile) => projectile.spotAnimId === rules.spots.ball && projectile.target?.kind === "actor")) run.landings.set(t, "bounce");
      if (event.graphics?.some((graphic) => graphic.spotAnimId === rules.spots.smiteImpact)) run.strikes.push(t + 1);
    }
    facing = engine.encounter.special?.facing ?? null;
  }
  const at = `${name} ${T}`;
  const specialOf = (turn) => (["blast", "sweep", "smite"].includes(turn) ? "special" : turn);
  const game = fight.turns.find((turn) => turn.t > start && turn.t <= last);
  const mine = run.turns[0];
  if (game) {
    count("turn", mine?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${mine?.t} ${mine?.turn}`);
    const unhurt = !fight.hits.some(([t, , type]) => t > start && t <= game.t && type !== healHitsplatType);
    if (mine && ((game.turn === "enrage") === (mine.turn === "enrage") || unhurt)) {
      const byName = specialOf(game.turn) === "special" && takeover.round.length === 1;
      count("kind", byName ? mine.turn === game.turn : specialOf(mine.turn) === specialOf(game.turn), `${at}: game ${game.turn}, run ${mine.turn}`);
    }
  }
  if (takeover.special?.name === "sweep") {
    // The cleaves of the sweep under way: up to her next sweep's draw, in the game and in the run.
    const until = (turns) => turns.find((turn) => turn.t > start && turn.turn === "sweep")?.t ?? Infinity;
    const gameCleaves = [...fight.cleaves.keys()].filter((t) => t > start && t <= last && t < until(fight.turns)).sort((a, b) => a - b);
    const runCleaves = [...run.cleaves.keys()].filter((t) => t < until(run.turns));
    count("cleave", String(gameCleaves) === String(runCleaves), `${at}: game ${gameCleaves}, run ${runCleaves}`);
    for (const t of gameCleaves.filter((t) => run.cleaves.has(t))) {
      const o = fight.cleaves.get(t).facing;
      const way = run.cleaves.get(t).facing;
      if (o !== null) count("way", angleOf[way] === o, `${at}: ${t} game ${o}, run ${way}`);
    }
  }
  if (takeover.special?.name === "blast" && takeover.special.ball) {
    const lands = start + takeover.special.ball.landsAt;
    if (lands <= last) count("landing", run.landings.get(lands) === fight.landings.get(lands), `${at}: ${lands} game ${fight.landings.get(lands)}, run ${run.landings.get(lands)}`);
  }
  if (takeover.special?.name === "smite") {
    const impacts = recording.lines.filter((line) => line.e === "spot" && line.who?.k === "me" && line.spot?.some((spot) => spot.id === rules.spots.smiteImpact)).map((line) => line.t + 1);
    // From the tick after the first the run can show (an impact shown on the tick taken over is not drawn again) to her
    // last strike.
    const inWindow = (t) => t > start + 1 && t <= Math.min(last, start + Math.max(...takeover.special.strikes));
    const gameStrikes = impacts.filter(inWindow);
    if (gameStrikes.length) count("strike", String(gameStrikes) === String(run.strikes.filter(inWindow)), `${at}: game ${gameStrikes}, run ${run.strikes}`);
  }
}

// The Archive Guardian taken over at T: its first turn, its flight, landing and rise, the vines and a Hyper Beam in
// the run, against what the game did.
function checkArchiveGuardian(recording, T, taken, name) {
  const rules = archiveGuardianTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const index = readArchiveGuardianFight(recording, start, rules, toLocal).index;
  const fight = readArchiveGuardianFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  if (fight.index !== index) return; // another raid's Guardian within the window
  const last = Math.min(recording.lastTick, start + 20, (fight.dead ?? Infinity) - 1);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const encounter = engine.encounter;
  const run = { turns: [], chases: [], fly: null, land: null, rise: null, vines: [], beam: null };
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    const was = encounter.phase;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    for (const clip of engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations ?? [])) {
      if (clip.actorId === "archive-guardian" && ["rocks", "slam", "mushrooms", "beam"].includes(clip.clipId)) run.turns.push({ t, turn: clip.clipId });
      if (clip.actorId === "archive-guardian" && clip.clipId === "chase") run.chases.push(t);
      if (clip.actorId.startsWith("archive-guardian-vine") && clip.clipId === "spawn") run.vines.push(t);
    }
    if (was === "waking" && encounter.phase === "flying") run.fly ??= t;
    if (was === "falling" && encounter.phase === "grounded") run.land ??= t;
    if (was === "grounded" && encounter.phase === "flying") run.rise ??= t;
    if (engine.damageHistory.some((hit) => hit.tick === n && hit.source === "Hyper Beam")) run.beam ??= t;
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const nextLand = fight.lands.find((t) => t > start);
  const nextRise = fight.rises.find((t) => t > start);
  const game = fight.turns.find(({ t, turn }) => t > start && turn !== "chase");
  // The run's player is alone: where its Guardian chased him and the game's did not (its target another raider, nearer
  // it), the chase puts its turn off (chaseAttackDelay), and the turn is not counted.
  const ranAfter = run.chases.some((t) => t <= (run.turns[0]?.t ?? Infinity)) && !fight.turns.some(({ t, turn }) => turn === "chase" && t > start && t < (game?.t ?? -Infinity));
  if (game && within(game.t) && !(nextLand < game.t) && !(nextRise < game.t) && ranAfter) refused["turn-after-run-chase"] = (refused["turn-after-run-chase"] ?? 0) + 1;
  else if (game && within(game.t) && !(nextLand < game.t) && !(nextRise < game.t)) {
    const mine = run.turns[0];
    count("turn", mine?.t === game.t, `${at}: game ${game.t} ${game.turn}, run ${mine?.t} ${mine?.turn}`);
    if (takeover.enraged && mine) count("kind", mine.turn === game.turn, `${at}: game ${game.turn}, run ${mine.turn}`);
  }
  if (takeover.phase === "waking" && within(fight.fly)) count("fly", run.fly === fight.fly, `${at}: game ${fight.fly}, run ${run.fly}`);
  if (takeover.phase === "falling" && within(nextLand)) count("land", run.land === nextLand, `${at}: game ${nextLand}, run ${run.land}`);
  if (takeover.phase === "grounded" && !takeover.enraged && within(nextRise)) {
    const landed = start + takeover.landedAt;
    const enragedRise = nextRise < landed + rules.groundedTicks;
    if (!enragedRise) count("rise", run.rise === nextRise, `${at}: game ${nextRise}, run ${run.rise}`);
    const end = enragedRise ? nextRise : Math.min(last, run.rise ?? Infinity);
    const gameVines = [...new Set([...fight.vines.values()].map(({ born }) => born).filter((t) => t > start && t <= end))].sort((a, b) => a - b);
    if (!enragedRise) count("vine", String(gameVines) === String(run.vines.filter((t) => t <= end)), `${at}: game ${gameVines}, run ${run.vines}`);
  }
  if (takeover.beam) {
    const lands = start + takeover.beam.landsAt;
    const hit = recording.lines.some((line) => line.e === "hit" && line.who?.k === "me" && line.t === lands);
    if (within(lands) && hit) count("beam", run.beam === lands, `${at}: game ${lands}, run ${run.beam}`);
  }
}

// Zulrah taken over at T: its actions, its surfacing, and what was in the air, against what the game did.
function checkZulrah(recording, T, taken, name) {
  const rules = zulrahTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const index = readZulrahFight(recording, start, rules, toLocal).index;
  const fight = readZulrahFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  if (fight.index !== index) return; // another kill within the window
  const last = Math.min(recording.lastTick, start + 20, (fight.dead ?? Infinity) - 1);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const encounter = engine.encounter;
  const kindOfShot = { [rules.spots.ranged]: "attack", [rules.spots.magic]: "attack", [rules.spots.cloud]: "venom", [rules.spots.egg]: "snakeling" };
  const run = { acts: [], emerge: null, clouds: new Map(), hatches: new Map(), shots: new Set() };
  const seen = new Set(engine.worldState.actors.keys());
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    const before = new Set(encounter.activeClouds.map(({ x, y }) => x + "," + y));
    engine.advanceTick(meAt(t) ?? engine.player().position);
    // A shot's kind is its projectiles', sent apart from its sequence.
    const visuals = engine.getLastTickEvents().filter((each) => each.type === "inferno_visual");
    const shot = visuals.flatMap((event) => event.projectiles ?? []).map((p) => kindOfShot[p.spotAnimId]).find(Boolean) ?? "attack";
    for (const clip of visuals.flatMap((event) => event.animations ?? [])) {
      if (clip.actorId !== "zulrah") continue;
      if (clip.clipId === "shoot") run.acts.push({ t, kind: shot });
      else if (clip.clipId === "meleeFocus" || clip.clipId === "meleeAttack") run.acts.push({ t, kind: "melee" });
      else if (clip.clipId === "submerge") run.acts.push({ t, kind: "dive" });
      else if (clip.clipId === "emerge" && !run.emerge) run.emerge = { t, phase: encounter.getCurrentPhase() };
    }
    for (const { x, y } of encounter.activeClouds) if (!before.has(x + "," + y)) run.clouds.set(x + "," + y, t);
    for (const [id, actor] of engine.worldState.actors) {
      // the first on its tile: a later egg on the same tile is another snakeling
      if (!seen.has(id) && id.startsWith("snakeling") && !run.hatches.has(actor.position.join(","))) run.hatches.set(actor.position.join(","), t);
      seen.add(id);
    }
    if (engine.damageHistory.some((hit) => hit.tick === n && hit.source === "Zulrah")) run.shots.add(t);
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const phase = fight.phases.filter((each) => each.t <= start).at(-1);
  const game = [...(phase?.acts ?? []).filter(({ t }) => t > start), ...(phase?.dive > start ? [{ t: phase.dive, kind: "dive" }] : [])].sort((a, b) => a.t - b.t)[0];
  if (game && within(game.t)) {
    const mine = run.acts[0];
    count("act", mine?.t === game.t, `${at}: game ${game.t} ${game.kind}, run ${mine?.t} ${mine?.kind}`);
    if (mine) count("kind", mine.kind === game.kind, `${at}: game ${game.kind}, run ${mine.kind}`);
  }
  // Its surfacing where its dive is what comes next, or under way (after another action the run's timing is the
  // simulator's).
  const next = fight.phases.find((each) => each.t > start && each.clip === "emerge");
  if (next && within(next.t) && takeover.nextKind === "dive") {
    count("emerge", run.emerge?.t === next.t, `${at}: game ${next.t}, run ${run.emerge?.t}`);
    const known = takeover.candidates.length === 1 || new Set(takeover.candidates.map(({ rotation }) => rotation)).size === 1;
    const form = { serpentine: 2042, magma: 2043, tanzanite: 2044 }[run.emerge?.phase.form];
    if (known && run.emerge) count("place", form === next.form && run.emerge.phase.spot === next.spot, `${at}: game ${next.form} ${next.spot}, run ${form} ${run.emerge.phase.spot}`);
  }
  for (const { tile, landsAt } of takeover.cloudsFlying) {
    const lands = start + landsAt;
    if (within(lands)) count("cloud", run.clouds.get(tile.join(",")) === lands, `${at}: ${tile} game ${lands}, run ${run.clouds.get(tile.join(","))}`);
  }
  for (const { tile, hatchAt } of takeover.eggs) {
    const hatch = start + hatchAt;
    const gameHatch = [...fight.snakelings.values()].find(({ born, tile: at }) => born !== null && born >= hatch - 1 && String(at) === String(tile))?.born;
    if (within(hatch) && gameHatch !== undefined) count("hatch", run.hatches.get(tile.join(",")) === gameHatch, `${at}: ${tile} game ${gameHatch}, run ${run.hatches.get(tile.join(","))}`);
  }
  for (const { landsAt } of takeover.shots) {
    const lands = start + landsAt;
    const hit = recording.lines.some((line) => line.e === "hit" && line.who?.k === "me" && line.t === lands);
    if (within(lands) && hit) count("shot", run.shots.has(lands), `${at}: game ${lands}, run ${[...run.shots]}`);
  }
}

// Phosani's Nightmare taken over at T: her turns, her forms, her blast, her claws' runs, her curse and her parasite,
// against what the game did.
function checkPhosani(recording, T, taken, name) {
  const rules = phosanisTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun || takeover.stage === "asleep") return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const end = Math.min(recording.lastTick, start + 20);
  const index = readPhosaniFight(recording, start, rules, toLocal).index;
  const fight = readPhosaniFight(recording, end, rules, toLocal);
  if (fight.index !== index) return; // another kill within the window
  const last = Math.min(end, (fight.dead ?? Infinity) - 1);
  let later = null;
  try {
    later = takeOverRecording(recording, last);
  } catch {
    // Her death or the end of the recording: the turns are read from the fight alone.
  }
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const encounter = engine.encounter;
  const turnClips = new Set(Object.keys(rules.turnSeqs));
  const boss = () => engine.worldState.actors.get("phosanis-nightmare");
  const run = { turns: [], forms: [], blast: null, clawEnd: null, uncursed: null, burst: null };
  let form = boss()?.npcTypeId;
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    const tickEvents = engine.getLastTickEvents();
    for (const clip of tickEvents.filter((each) => each.type === "inferno_visual").flatMap((event) => event.animations ?? [])) {
      if (clip.actorId !== "phosanis-nightmare") continue;
      if (turnClips.has(clip.clipId) && encounter.stage !== "blast") {
        const state = encounter.getSnapshot({ tick: engine.worldState.tick }).state;
        run.turns.push({ t, kind: clip.clipId === "leave" ? (state.flowers ? "flowers" : state.surge ? "surge" : "leave") : clip.clipId });
      } else if (clip.clipId === "blast") run.blast ??= t;
      else if (clip.clipId === "clawRunEnd") run.clawEnd ??= t;
    }
    const texts = tickEvents.filter((each) => each.type === "game_message").map((event) => event.segments.map(({ text }) => text).join(""));
    if (texts.includes(rules.messages.uncursed)) run.uncursed ??= t;
    if (texts.some((text) => text.startsWith("The parasite bursts out of you"))) run.burst ??= t;
    const now = boss()?.npcTypeId;
    if (now !== undefined && now !== form) run.forms.push({ t, id: now });
    form = now;
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  // Her turns as the game had them (read where the window ends), in the phase under way.
  if (later?.kind === rules.kind && ["shield", "totems"].includes(takeover.stage)) {
    const then = later.config.encounterConfig.options.takeover;
    const samePhase = then.phase === takeover.phase && then.phaseAt !== null && takeover.phaseAt !== null && last + then.phaseAt === start + takeover.phaseAt;
    const game = samePhase ? then.turns.map((turn) => ({ ...turn, t: last + turn.t })).find(({ t }) => t > start) : null;
    if (game && within(game.t)) {
      const mine = run.turns[0];
      count("turn", mine?.t === game.t, `${at}: game ${game.t} ${game.kind}, run ${mine?.t} ${mine?.kind}`);
      // A standard attack's style is the simulator's draw (her melee where the player is beside her): only an attack
      // against a special, and which special, is counted.
      const sort = (kind) => (["melee", "magic", "range"].includes(kind) ? "attack" : kind === "flowers" || kind === "surge" ? (game.kind === "leave" ? "leave" : kind) : kind);
      if (mine) count("kind", sort(mine.kind) === sort(game.kind), `${at}: game ${game.kind}, run ${mine.kind}`);
    }
  }
  // Her forms, where the totems are charged or her blast is under way (else the player's hits decide them).
  // In her blast form her blast waits on the sleepwalkers, whom the player kills: counted once they are up and none
  // is walking.
  const walking = takeover.walkers.length === 0 || takeover.walkers.some(({ died, absorbedAt }) => died === null && absorbedAt === null);
  if ((takeover.stage === "blast" && (takeover.blastAt !== null || !walking)) || takeover.stage === "desperate" || (takeover.stage === "totems" && takeover.chargedAt !== null)) {
    const forms = [...rules.ids.forms, rules.ids.blast, rules.ids.desperation];
    const game = fight.changes.find(({ t, id }) => t > start && forms.includes(id));
    if (game && within(game.t)) count("form", run.forms[0]?.t === game.t && run.forms[0]?.id === game.id, `${at}: game ${game.t} ${game.id}, run ${run.forms[0]?.t} ${run.forms[0]?.id}`);
  }
  if (takeover.stage === "blast" && !walking) {
    const game = fight.anims.find(({ t, a }) => t > start && a === rules.seqs.blast)?.t;
    if (within(game)) count("blast", run.blast === game, `${at}: game ${game}, run ${run.blast}`);
  }
  const clawEnd = fight.anims.find(({ t, a }) => t > start && a === phosaniSeqs.clawRunEnd)?.t;
  if (within(clawEnd) && encounter.stage !== "desperate") count("clawend", run.clawEnd === clawEnd, `${at}: game ${clawEnd}, run ${run.clawEnd}`);
  if (takeover.cursedSince !== null) {
    const game = fight.messages.find(({ t, text }) => t > start && text.includes(rules.messages.uncursed))?.t;
    if (within(game)) count("curse", run.uncursed === game, `${at}: game ${game}, run ${run.uncursed}`);
  }
  // Her parasite, where the player's cure is not still to come (21 ticks weakened, 20 not).
  const cured = fight.messages.some(({ t, text }) => t > start && text.includes(rules.messages.weakened));
  if (takeover.infection && !cured) {
    const game = [...fight.minions.values()].find(({ id, born }) => rules.ids.parasites.includes(id) && born > start)?.born;
    if (within(game)) count("burst", run.burst === game, `${at}: game ${game}, run ${run.burst}`);
  }
}

// The Corrupted Hunllef taken over at T: his attacks, his switches, his tornadoes and the floor, against what the game did.
function checkHunllef(recording, T, taken, name) {
  const rules = corruptedHunllefTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(rules.kind).mapSquare);
  const ticks = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, line]));
  const meAt = (t) => toLocal(ticks.get(t)?.me?.tile);
  const start = taken.tick;
  const fight = readHunllefFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  const last = Math.min(recording.lastTick, start + 20, (fight.dead ?? Infinity) - 1);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const encounter = engine.encounter;
  const kindOfShot = { [rules.projectiles.range]: "range", [rules.projectiles.magic]: "magic", [rules.projectiles.disable]: "disable" };
  const run = { attacks: [], switches: [], born: [], gone: [], burn: null, clear: null };
  const seen = new Set(engine.worldState.actors.keys());
  const floorKeys = () => new Set(encounter.floor.keys());
  let before = { keys: floorKeys(), damage: [...encounter.floor.values()].some(({ state }) => state === "damage") };
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    engine.advanceTick(meAt(t) ?? engine.player().position);
    const visuals = engine.getLastTickEvents().filter((each) => each.type === "inferno_visual");
    const shot = visuals.flatMap((event) => event.projectiles ?? []).map((p) => kindOfShot[p.spotAnimId]).find(Boolean);
    for (const clip of visuals.flatMap((event) => event.animations ?? [])) {
      if (clip.actorId !== "corrupted-hunllef") continue;
      if (clip.clipId === "attack") run.attacks.push({ t, kind: shot ?? null });
      else if (clip.clipId === "tornado") run.attacks.push({ t, kind: "tornado" });
      else if (clip.clipId === "switchMagic" || clip.clipId === "switchRange") run.switches.push({ t, to: clip.clipId === "switchMagic" ? "magic" : "range" });
    }
    for (const id of engine.worldState.actors.keys()) if (!seen.has(id) && id.startsWith("hunllef-tornado-")) run.born.push(t);
    for (const id of seen) if (id.startsWith("hunllef-tornado-") && !engine.worldState.actors.has(id)) run.gone.push(t);
    seen.clear();
    for (const id of engine.worldState.actors.keys()) seen.add(id);
    const damage = [...encounter.floor.values()].some(({ state }) => state === "damage");
    const keys = floorKeys();
    if (!before.damage && damage) run.burn ??= t;
    if (before.damage && [...before.keys].some((key) => !keys.has(key) || encounter.floor.get(key).state === "warning")) run.clear ??= t;
    before = { keys, damage };
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const game = fight.attacks.find(({ t }) => t > start);
  if (game && within(game.t)) {
    const mine = run.attacks[0];
    count("attack", mine?.t === game.t, `${at}: game ${game.t} ${game.kind}, run ${mine?.t} ${mine?.kind}`);
    // The prayer-disabling magic is the simulator's draw: magic either way is counted as magic.
    const style = (kind) => (kind === "disable" ? "magic" : kind);
    if (mine) count("kind", style(mine.kind) === style(game.kind), `${at}: game ${game.kind}, run ${mine.kind}`);
  }
  // His switch where it is under way (after his fourth): after one of the run's own, the timing is the simulator's.
  const gameSwitch = fight.switches.find(({ t }) => t > start);
  if (gameSwitch && within(gameSwitch.t) && takeover.switchAt !== null) count("switch", run.switches[0]?.t === gameSwitch.t && run.switches[0]?.to === gameSwitch.to, `${at}: game ${gameSwitch.t} ${gameSwitch.to}, run ${run.switches[0]?.t} ${run.switches[0]?.to}`);
  // His tornadoes summoned or out at T: their coming and going.
  const born = [...fight.tornadoes.values()].map(({ born }) => born).filter((t) => t > start).sort((a, b) => a - b)[0];
  if (within(born) && takeover.summonAt !== null) count("tornado", run.born[0] === born, `${at}: came game ${born}, run ${run.born[0]}`);
  const gone = [...fight.tornadoes.values()].filter(({ born: b }) => b <= start).map(({ gone: g }) => g).filter((t) => t !== null && t > start).sort((a, b) => a - b)[0];
  if (within(gone)) count("tornado", run.gone[0] === gone, `${at}: went game ${gone}, run ${run.gone[0]}`);
  // The floor's pattern under way: its burning and its clearing, where his hitpoints stay in their third (the player's
  // hits, which the run does not have, change its lengths).
  const hpAt = (t) => rules.hitpoints - fight.hits.filter((hit) => hit.t <= t).reduce((sum, { amount }) => sum + amount, 0);
  const third = (t) => rules.phaseShares.filter((share) => hpAt(t) / rules.hitpoints <= share).length;
  const steady = (t) => third(t) === third(start);
  const burn = fight.patterns.find(({ t, state }) => t > start && state === "damage")?.t;
  if (within(burn) && steady(burn) && takeover.floor.some(({ state }) => state === "warning")) count("floor", run.burn === burn, `${at}: burns game ${burn}, run ${run.burn}`);
  const clear = fight.patterns.find(({ t, state }) => t > start && state === "warning")?.t;
  if (within(clear) && steady(clear) && takeover.floor.some(({ state }) => state === "damage")) count("floor", run.clear === clear, `${at}: clears game ${clear}, run ${run.clear}`);
}

// The Doom of Mokhaiotl taken over at T: his next turn, his shockwaves, a burrow's eyes and surfacing, what is in the
// air landing, his larvae crawling, against what the game did.
function checkDoom(recording, T, taken, name) {
  const rules = doomTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const start = taken.tick;
  // The delve taken over, to the end of the window or the next delve.
  let fight = readDoomRun(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  if (fight.delve?.delve !== takeover.delve || fight.delve.at > start) fight = readDoomRun(recording, fight.delve.at - 1, rules, toLocal);
  const d = fight.delve;
  const last = Math.min(recording.lastTick, start + 20, (d.dead ?? Infinity) - 1);
  const atStart = readDoomRun(recording, start, rules, toLocal).delve;
  const larvae = [...atStart.larvae.entries()].filter(([, { born, dead, gone }]) => born <= start && (dead === null || dead > start) && (gone === null || gone > start));
  const larvaTiles = new Map(larvae.map(([i]) => [i, new Map()]));
  for (const line of recording.lines) {
    if (line.e !== "tick" || line.t <= start || line.t > last) continue;
    for (const npc of line.npcs ?? []) if (larvaTiles.has(npc.who?.i) && npc.tile) larvaTiles.get(npc.who.i).set(line.t, String(toLocalOf(npc.tile)));
  }
  function toLocalOf(point) {
    const square = rules.squares.find(({ x, y }) => point.x >= x * 64 && point.x < x * 64 + 64 && point.y >= y * 64 && point.y < y * 64 + 64);
    return square ? [point.x - square.x * 64, point.y - square.y * 64] : toLocal(point);
  }
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const encounter = engine.encounter;
  const kindOfClip = { orb: "orb", rockThrow: "rock", tongue: "tongue" };
  const run = { turns: [], slams: [], returns: [], eyes: [], surfaced: [], hits: new Set(), rocks: new Map(), steps: new Map() };
  const larvaAt = (n) => engine.worldState.actors.get("doom-larva-" + n)?.position;
  const larvaFrom = larvae.map((_, n) => String(larvaAt(n)));
  let phase = encounter.phase;
  let wave = encounter.shockwave.active !== null;
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    engine.advanceTick(fight.me.get(t) ?? engine.player().position);
    const visuals = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual");
    for (const clip of visuals.flatMap((event) => event.animations ?? [])) {
      if (clip.actorId !== "doom") continue;
      if (kindOfClip[clip.clipId]) run.turns.push({ t, kind: kindOfClip[clip.clipId] });
      if (clip.clipId === "areaSlam") run.slams.push(t);
      if (clip.clipId === "areaReturn") run.returns.push(t);
      if (clip.clipId === "emerge") run.surfaced.push(t);
    }
    if (visuals.some((event) => (event.graphics ?? []).some((graphic) => graphic.spotAnimId === rules.graphics.eye))) run.eyes.push(t);
    if (phase === "attacks" && encounter.phase === "raising") run.turns.push({ t, kind: "shield" });
    // Delves 1-4: his turn for the earth, which comes up the tick after (from delve 5 it comes as he surfaces).
    if (!wave && encounter.shockwave.active !== null && !rules.delves[d.delve - 1].burrows) run.turns.push({ t: t - 1, kind: "earth" });
    phase = encounter.phase;
    wave = encounter.shockwave.active !== null;
    for (const hit of engine.damageHistory.filter((hit) => hit.tick === n)) run.hits.add(t);
    for (const key of encounter.rocks.standing) if (!run.rocks.has(key)) run.rocks.set(key, t);
    larvae.forEach((_, index) => {
      if (!run.steps.has(index) && String(larvaAt(index)) !== larvaFrom[index]) run.steps.set(index, t);
    });
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const turns = replayDoomTurns(d, last, rules, rules.delves[d.delve - 1]).turns;
  const game = turns.find(({ t }) => t > start);
  if (takeover.phase === "attacks" && !takeover.charge && takeover.chargeMaybeAt === null && game && within(game.t)) {
    const mine = run.turns[0];
    count("turn", mine?.t === game.t, `${at}: game ${game.t} ${game.kind}, run ${mine?.t} ${mine?.kind}`);
    if (mine?.t === game.t) count("kind", mine.kind === game.kind, `${at}: game ${game.kind}, run ${mine.kind}`);
  }
  if (takeover.shockwave?.active) {
    const slam = d.anims.find(({ t, a }) => t > start && a === rules.seqs.areaSlam)?.t;
    if (within(slam)) count("wave", run.slams[0] === slam, `${at}: slam game ${slam}, run ${run.slams[0]}`);
    const end = d.anims.find(({ t, a }) => t > start && a === rules.seqs.areaReturn)?.t;
    if (within(end)) count("wave", run.returns[0] === end, `${at}: ends game ${end}, run ${run.returns[0]}`);
  }
  if (takeover.burrow) {
    const eye = d.eyes.find(({ t }) => t > start)?.t;
    if (within(eye)) count("eye", run.eyes[0] === eye, `${at}: game ${eye}, run ${run.eyes[0]}`);
    const surfaced = d.changes.find(({ t, from, to }) => t > start && from === rules.ids.burrowed && to === rules.ids.doom)?.t;
    if (within(surfaced)) count("surface", run.surfaced[0] === surfaced, `${at}: game ${surfaced}, run ${run.surfaced[0]}`);
  }
  for (const { landsAt } of takeover.shots) {
    const t = start + landsAt;
    if (within(t)) count("shot", run.hits.has(t) === d.meHits.some((hit) => hit.t === t), `${at}: lands ${t}, game ${d.meHits.some((hit) => hit.t === t)}, run ${run.hits.has(t)}`);
  }
  const rocksLanding = [...takeover.landings.map(({ landAt }) => start + landAt), ...takeover.throws.map(({ burstAt }) => start + burstAt + 3)];
  for (const t of rocksLanding) {
    if (!within(t)) continue;
    const standing = recording.lines.filter((line) => line.t === t && line.e === "obj" && line.id === rules.locs.rock).map((line) => String(toLocalOf(line)));
    const ran = [...run.rocks].filter(([, when]) => when === t).map(([key]) => key);
    count("rock", standing.some((key) => ran.includes(key)), `${at}: on ${t}, game ${standing.join(" ")}, run ${ran.join(" ")}`);
  }
  larvae.forEach(([i], index) => {
    const first = [...larvaTiles.get(i)].find(([, tile]) => tile !== String(atStart.larvae.get(i).tile))?.[0];
    if (within(first)) count("larva", run.steps.get(index) === first, `${at}: larva ${i}, game ${first}, run ${run.steps.get(index)}`);
  });
}

// Duke Sucellus taken over at T: his next action, a slam and a gaze under way, the spits to come and the gas, against
// what the game did.
function checkDuke(recording, T, taken, name) {
  const rules = dukeTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const start = taken.tick;
  const { kill, me } = readDukeFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  const last = Math.min(recording.lastTick, start + 20, (kill.dead ?? Infinity) - 1);
  const version = rules.kinds[taken.kind];
  const wakeAt = kill.wakeAt ?? kill.wakingAt + rules.wakeDelayTicks - rules.poisonTicks;
  const game = replayDukeActions({ ...kill, wakeAt }, last, rules, version).actions;
  const meHits = recording.lines.filter((line) => line.e === "hit" && line.who?.k === "me" && line.t > start && line.t <= last);
  const gone = recording.lines.filter((line) => line.e === "spot" && line.who?.id !== rules.ids.boss && line.t > start && line.t <= last && (line.spot ?? []).some(({ id }) => id === 2433)).map((line) => line.t);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const kindOfClip = { melee: "auto", magic: "auto", gaze: "gaze" };
  const run = { actions: [], spits: [], gasEnds: [] };
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    engine.advanceTick(me.get(t) ?? engine.player().position);
    const visuals = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual");
    for (const clip of visuals.flatMap((event) => event.animations ?? [])) {
      if (clip.actorId !== "duke-sucellus") continue;
      if (kindOfClip[clip.clipId]) run.actions.push({ t, kind: kindOfClip[clip.clipId] });
      if (clip.clipId === "gas") run.spits.push(t);
    }
    if (visuals.some((event) => (event.graphics ?? []).some((graphic) => graphic.spotAnimId === 2433))) run.gasEnds.push(t);
  }
  // A spit that starts his gas is an action; the further ones of it (the run's, or those to come at the takeover) are
  // not.
  const further = (t) => takeover.spits.some((spit) => start + spit.at === t)
    || run.actions.some((action) => action.kind === "gas" && t > action.t && (t - action.t) % rules.spitTicks === 0 && t - action.t < 4 * rules.spitTicks);
  for (const t of run.spits) if (!further(t)) run.actions.push({ t, kind: "gas" });
  run.actions.sort((a, b) => a.t - b.t);
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const next = game.find(({ t }) => t > start);
  if (next && within(next.t)) {
    const mine = run.actions[0];
    const kind = next.kind === "melee" || next.kind === "magic" ? "auto" : next.kind;
    count("act", mine?.t === next.t, `${at}: game ${next.t} ${kind}, run ${mine?.t} ${mine?.kind}`);
    if (mine?.t === next.t) count("kind", mine.kind === kind, `${at}: game ${kind}, run ${mine.kind}`);
  }
  const hitsAt = (t, source) => engine.damageHistory.some((hit) => hit.tick === t - start && hit.source === source);
  for (const slamAt of takeover.slams) {
    const t = start + slamAt;
    if (within(t)) count("slam", hitsAt(t, "Duke Sucellus' slam") === meHits.some((hit) => hit.t === t), `${at}: on ${t}, game ${meHits.some((hit) => hit.t === t)}, run ${hitsAt(t, "Duke Sucellus' slam")}`);
  }
  if (takeover.gaze && takeover.gaze.checkAt <= 0) {
    const t = start + takeover.gaze.hitAt;
    if (within(t)) count("gaze", hitsAt(t, "Duke Sucellus' gaze") === takeover.gaze.hit, `${at}: on ${t}, game ${takeover.gaze.hit}, run ${hitsAt(t, "Duke Sucellus' gaze")}`);
  }
  for (const spit of takeover.spits) {
    const t = start + spit.at;
    if (within(t)) count("spit", run.spits.includes(t) && kill.spits.some((each) => each.t === t), `${at}: on ${t}, run ${run.spits.includes(t)}`);
  }
  for (const cloud of takeover.clouds) {
    const t = start + cloud.endAt;
    if (within(t)) count("gas", run.gasEnds.includes(t) === gone.includes(t), `${at}: ends ${t}, game ${gone.includes(t)}, run ${run.gasEnds.includes(t)}`);
  }
}

// Vorkath taken over at T: her turns, the acid's rapid fire, the spawn and her attacks in the air, against the game's.
function checkVorkath(recording, T, taken, name) {
  const rules = vorkathTakeoverRules;
  const takeover = taken.config.encounterConfig.options.takeover;
  if (!takeover.begun) return;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const start = taken.tick;
  const { kill, me } = readVorkathFight(recording, Math.min(recording.lastTick, start + 20), rules, toLocal);
  const died = recording.lines.find((line) => line.e === "death" && line.who?.k === "me" && line.t > start)?.t ?? Infinity;
  const last = Math.min(recording.lastTick, start + 20, (kill.dead ?? Infinity) - 1, died - 1);
  const meHits = recording.lines.filter((line) => line.e === "hit" && line.who?.k === "me" && line.t > start && line.t <= last).map((line) => line.t);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const run = { turns: [], rapid: [], freeze: null, spawn: null, spawnGone: null };
  let frozen = takeover.frozenUntil > 0;
  for (let n = 1; start + n <= last; n++) {
    const t = start + n;
    engine.advanceTick(me.get(t) ?? engine.player().position);
    const visuals = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual");
    const projectiles = visuals.flatMap((event) => event.projectiles ?? []).map((projectile) => projectile.spotAnimId);
    for (const clip of visuals.flatMap((event) => event.animations ?? [])) {
      if (clip.actorId !== "vorkath") continue;
      if (clip.clipId === "acid") run.turns.push({ t, kind: "acid" });
      else if (clip.clipId === "breath") run.turns.push({ t, kind: projectiles.includes(rules.spots.ice) ? "ice" : "standard" });
      else if (clip.clipId === "melee" || clip.clipId === "high") run.turns.push({ t, kind: "standard" });
    }
    if (projectiles.includes(rules.spots.rapid)) run.rapid.push(t);
    const state = engine.encounter.getSnapshot().state;
    if (!frozen && state.frozen && run.freeze === null) run.freeze = t;
    frozen = state.frozen;
    if (run.spawn === null && engine.worldState.actors.get("vorkath-spawn")?.alive && !takeover.spawn) run.spawn = t;
    if (run.spawnGone === null && (run.spawn !== null || takeover.spawn) && !state.spawnAlive && state.phase !== "spawn") run.spawnGone = t;
  }
  const at = `${name} ${T}`;
  const within = (t) => t !== undefined && t !== null && t > start && t <= last;
  const kindOf = (turn) => (turn.kind === "acid" || turn.kind === "ice" ? turn.kind : "standard");
  // Under way at the takeover, the spawn goes as the player kills it or it reaches them: the run's player does not
  // attack, so her next turn is counted only where the spawn is gone already, or going.
  const spawnDecided = takeover.phase !== "spawn" || takeover.spawnGoneAt !== null || takeover.spawn?.exploding;
  const next = kill.turns.find(({ t }) => t > start);
  if (next && within(next.t) && spawnDecided) {
    const mine = run.turns[0];
    count("turn", mine?.t === next.t, `${at}: game ${next.t} ${kindOf(next)}, run ${mine?.t} ${mine?.kind}`);
    const special = kindOf(next) !== "standard" || mine?.kind !== "standard";
    if (mine?.t === next.t && !(special && takeover.nextSpecial === null)) count("kind", mine.kind === kindOf(next), `${at}: game ${kindOf(next)}, run ${mine.kind}`);
  }
  if (takeover.acid) {
    const game = kill.rapid.filter(({ t }) => t > start && t <= last).map(({ t }) => t);
    count("rapid", String(game) === String(run.rapid), `${at}: game ${game}, run ${run.rapid}`);
  }
  if (takeover.freezeAt !== null) {
    const game = kill.frozen.find((t) => t > start);
    if (within(game)) count("freeze", run.freeze === game, `${at}: game ${game}, run ${run.freeze}`);
  }
  if (takeover.spawnLanding || takeover.freezeAt !== null) {
    const game = kill.spawns.find((spawn) => spawn.at > start)?.at;
    if (within(game)) count("spawn", run.spawn === game, `${at}: game ${game}, run ${run.spawn}`);
  }
  if (takeover.phase === "spawn" && spawnDecided) {
    const game = kill.turns.find(({ t }) => t > start)?.t;
    if (within(game)) count("resume", run.turns[0]?.t === game, `${at}: game ${game}, run ${run.turns[0]?.t}`);
  }
  const runHit = (t) => engine.damageHistory.some((hit) => hit.tick === t - start);
  for (const each of [...takeover.shots, ...takeover.breaths]) {
    const t = start + each.landsAt;
    if (within(t)) count("landing", runHit(t) && meHits.includes(t), `${at}: ${each.kind} on ${t}, game ${meHits.includes(t)}, run ${runHit(t)}`);
  }
  for (const fireball of takeover.fireballs) {
    const t = start + fireball.landsAt;
    const near = (tile) => tile && Math.max(Math.abs(tile[0] - fireball.tile[0]), Math.abs(tile[1] - fireball.tile[1])) <= 1;
    // The game's player on or beside its tile the tick before (encounter.js, landFireball) is hit; the run's walks there.
    const fired = engine.damageHistory.some((hit) => hit.tick === t - start && hit.source === "Fireball");
    const game = near(me.get(t - 1)) && meHits.includes(t);
    if (within(t)) count("landing", fired === game, `${at}: fireball on ${t}, game ${game}, run ${fired}`);
  }
}

for (const [name, { same, all, differ }] of Object.entries(totals)) {
  console.log(`${name.padEnd(7)} ${same} of ${all} the same`);
  if (verbose) for (const line of differ) console.log("        " + line);
}
console.log("refused " + (Object.entries(refused).map(([reason, n]) => `${reason} ${n}`).join(", ") || "none"));
