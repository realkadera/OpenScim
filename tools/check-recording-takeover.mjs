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
// and for a wave taken over in the middle, for 20 ticks or until the game's next death, freeze or arrival (the run's
// player does not attack):
//   tile <kind>     each monster on the game's tile on every one of those ticks
//   attack <kind>   its first attack on the game's tick
//   orbs            the order of the orbs of a manticore that charges the game's
//   hits            what was on its way to the player lands on the ticks the game's hitsplats came
//
// For Sol Heredit, played on for up to 20 ticks or until his next phase in the recording:
//   attack      his next attack on the game's tick
//   tile        he stands on the game's tile until then
//   ground      a spear or shield under way hits the game's tiles
//   triple      a hitsplat on the player on each tick a triple attack under way hits
//   crystals, charge, beam  the crystals on the game's tiles and their next charge on its tick, until the attack after
//               his next (what it is, the run draws); a charge's beams on their tick
//   orbs        Solarflare's orbs on the game's tiles
//   enrage sand the next single strike of the last phase on a tick the run strikes on too (one on burning sand shows
//               nothing)
//
// For Ocellus, every 10th tick too (--every=N), played on for up to 20 ticks, by the stage of his fight the run catches
// up from (travel, blade, void, island: encounters/ocellus/rehearsal.js):
//   <stage> <sequence>  each of his sequences in the game and in the run, on the same tick in both
//   <stage> insolence   each tick a band of Insolence shows
//   travel tile         he stands on the game's tile on every tick until he charges
// His throws and swings are not compared: the game sends no sequence that goes on into the same one.
//
// For Zebak, every 10th tick too (--every=N), played on for up to 20 ticks, the run's player walking where the recording
// has them and not attacking:
//   attack, attack in the waves, attack after a roar  his next spit, bite or special on the game's tick
//   special     the special that was due is the game's, on its tick
//   roar        a roar under way comes on the game's tick
//   crests      the waves on the game's tiles on every tick (those risen by then, and the gaps of those to come)
//   flight      a spit on its way lands on a tick the game has a hitsplat of the player's on
//   blood       his next blood spell on the game's tick, and the game's of the two (before his next special)
//   jug         a pushed jug's tiles
//   cloud       a cloud's hitpoints run out on the game's tick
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
// For TzTok-Jad, every 10th tick too (--every=N), played on for up to 20 ticks (not past his death):
//   attack   the ticks of his attacks, the game's
//   healed   the ticks his Yt-HurKot heal him on, where the player turned none of them in the game meanwhile (the
//            run's player does not attack)
//   healers  each of them on the game's tile until then, or until the first of them turns back to Jad in the run
//   swings   the ticks the ones on the player swing at him, over the same ticks
//   landing  an attack released before the takeover hitting the player on the game's tick
//
// For General Graardor, every 10th tick too (--every=N), played on for up to 20 ticks (not past his death):
//   attack   his first attack in the run on the game's tick
//   place    him on the game's tile at each tick to then
//   guards   each attack of his bodyguards at the player on the game's tick, for the ones that shoot
//   landing  each shot in the air hitting the player on the game's tick, for what the game's player took
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { cacheZip, loadEnvironment } from "./determinism/harness.mjs";
import { installHooks } from "./determinism/node-hooks.mjs";

installHooks();
globalThis.self ??= globalThis;
globalThis.location ??= { pathname: "/" };
const { buildSimulationEngine } = await import("../client/engine/createSimulationEngine.js");
const { parseRecording, healHitsplatType } = await import("../client/engine/gameRecording.js");
const { takeOverRecording, localTileOf } = await import("../client/engine/recordingTakeover.js");
const { encounterRegistry } = await import("../client/encounters/registry.js");
const { colosseumTakeoverRules } = await import("../client/encounters/colosseum/ColosseumEncounter.js");
const { readWave } = await import("../client/encounters/colosseum/waveTakeover.js");
const { readSolFight } = await import("../client/encounters/sol-heredit/takeover.js");
const { solPhases } = await import("../client/encounters/sol-heredit/phases.js");
const { colosseumSpotAnimIds } = await import("../client/encounters/sol-heredit/constants.js");
const { modifierNpcTypeIds } = await import("../client/encounters/colosseum/constants.js");
const ocellusIds = await import("../client/encounters/ocellus/ids.js");
const { readOcellusFight } = await import("../client/encounters/ocellus/takeover.js");
const { readZebakFight } = await import("../client/toa/zebak/takeover.js");
const { jadTakeoverRules } = await import("../client/encounters/fight-caves-jad/encounter.js");
const { readJadFight } = await import("../client/encounters/fight-caves-jad/takeover.js");
const { graardorTakeoverRules } = await import("../client/encounters/general-graardor/encounter.js");
const { readGraardorFight } = await import("../client/encounters/general-graardor/takeover.js");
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
// A raid's recording is long: each fight of Ocellus in one is read once.
const ocellusFights = new Map(), zebakFights = new Map();
// The monsters of the Colosseum walk round its pillars and lose sight of the player behind them, and Zebak's jugs and
// clouds keep to his platform (Jad's healers walk round the cave's rocks): these arenas come from the game cache, where `npm run assets` has left one.
if (existsSync(cacheZip)) for (const kind of ["colosseum", "zebak", jadTakeoverRules.kind, graardorTakeoverRules.kind]) await (await loadEnvironment()).prepareArena(kind);
else console.error("no game cache: the Colosseum's pillars, Zebak's platform and the Fight Caves' rocks are not there");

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
  const ocellus = lines.some((line) => line.e === "npc_spawn" && line.who?.id === ocellusIds.npcTypeIds.dormant);
  for (let T = recording.firstTick; T <= recording.lastTick - window; T += colosseum || ocellus || maggotKing || araxxor || leviathan || yama || madAngel || archiveGuardian || zulrah ? every : 1) {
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
    if (taken.kind === colosseumTakeoverRules.sol.kind) {
      checkSol(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "ocellus") {
      checkOcellus(recording, T, taken, name);
      continue;
    }
    if (taken.kind === "zebak") {
      checkZebak(recording, T, taken, name);
      continue;
    }
    if (taken.kind === jadTakeoverRules.kind) {
      checkJad(recording, T, taken, name);
      continue;
    }
    if (taken.kind === graardorTakeoverRules.kind) {
      checkGraardor(recording, T, taken, name);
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
  if (takeover.phase === "fight") {
    checkColosseumFight(recording, T, taken, at, toLocal, ticks);
  } else if (takeover.spawns) {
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

// A wave of the Colosseum taken over in the middle: where its monsters go and when they attack.
function checkColosseumFight(recording, T, taken, at, toLocal, ticks) {
  const { fight } = taken.config.encounterConfig.options.takeover;
  const start = taken.tick;
  const rules = colosseumTakeoverRules;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const changes = (line) => ["death", "npc_gone", "npc_spawn"].includes(line.e) || (line.e === "spot" && line.spot?.some((spot) => spot.id === rules.freezeSpot));
  const changed = recording.lines.find((line) => line.t > start && changes(line) && rules.kindOfNpc[line.who?.id])?.t ?? recording.lastTick;
  const last = Math.min(start + 20, recording.lastTick, changed - 1);
  // Each monster of the run by the game's index: the same kind on the same tile as the run begins.
  const monsters = [...engine.worldState.actors.values()].filter((actor) => engine.encounter.monsters.has(actor.id)).map((actor) => {
    const kind = engine.encounter.monsters.get(actor.id);
    const npc = ticks.get(start).npcs.find((candidate) => rules.kindOfNpc[candidate.who.id] === kind && String(toLocal(candidate.tile)) === String(actor.position));
    return { id: actor.id, kind, from: [...actor.position], index: npc?.who.i, off: null, attack: null };
  });
  const recorded = readWave(recording, start + fight.placeTick, last, { toLocal }, rules).monsters;
  for (let n = 1; start + n <= last; n++) {
    const tick = ticks.get(start + n);
    engine.advanceTick(toLocal(tick?.me?.tile) ?? engine.player().position);
    const attacked = new Set(engine.getLastTickEvents().flatMap((event) => (event.type === "inferno_visual" || event.type === "colosseum_visual" ? event.animations : [])).filter(({ clipId }) => ["attack", "throw", "throwHigh", "heal"].includes(clipId)).map(({ actorId }) => actorId));
    for (const monster of monsters) {
      const npc = tick?.npcs.find((candidate) => candidate.who.i === monster.index);
      const actor = engine.worldState.actors.get(monster.id);
      if (monster.off === null && npc && String(toLocal(npc.tile)) !== String(actor?.position)) monster.off = { t: start + n, game: toLocal(npc.tile), run: actor?.position };
      if (monster.attack === null && attacked.has(monster.id)) monster.attack = start + n;
    }
  }
  const splats = new Set(recording.lines.filter((line) => line.e === "hit" && line.who?.k === "me" && rules.attackHitsplatTypes.includes(line.type)).map((line) => line.t));
  for (const { tick, kind } of fight.hits) count("hits", splats.has(start + tick), `${at}: ${kind} at ${start + tick}`);
  for (const { kind, index, from, off, attack, id } of monsters) {
    count(`tile ${kind}`, off === null, `${at}: ${kind} at ${off?.t} game ${off?.game}, run ${off?.run}`);
    if (!rules.monsterKinds.includes(kind)) continue;
    const { attacks, throws, orbs } = recorded.find((monster) => monster.index === index);
    const game = (kind === "manticore" ? throws : attacks).find((t) => t > start && t <= last) ?? null;
    count(`attack ${kind}`, game === attack, `${at}: ${kind} game ${game}, run ${attack}`);
    const order = engine.worldState.actors.get(id)?.state?.orbOrder;
    const read = fight.monsters.find((monster) => monster.kind === kind && String(monster.position) === String(from));
    for (const [place, [, style]] of orbs) if (read.charging) count("orbs", order[place] === style, `${at}: orb ${place} game ${style}, run ${order}`);
  }
}

// Sol Heredit taken over at T, until he changes phase or dies in the recording (the run's player does not attack).
function checkSol(recording, T, taken, name) {
  const { takeover } = taken.config.encounterConfig.options;
  const at = `${name} ${T}`;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const { boss, says, launches, charges, fires, crystals, strikes, playerTiles, deathTick } = readSolFight(recording, T + takeover.landedTick, toLocal, colosseumTakeoverRules.sol);
  const taunts = solPhases.map(({ taunt }) => taunt);
  const last = Math.min(T + 20, Math.max(...boss.tiles.keys()), (deathTick ?? Infinity) - 1, (says.find(({ t, text }) => t > T && taunts.includes(text))?.t ?? Infinity) - 1);
  const orbs = recording.lines.filter((line) => line.e === "tick" && line.t > T && line.t <= last).map((line) => [line.t, line.npcs.filter((npc) => npc.who.id === modifierNpcTypeIds.solarflare).map((npc) => String(toLocal(npc.tile))).sort().join(" ")]);
  const landed = new Map();
  for (const line of recording.lines) if (line.e === "gfx" && colosseumSpotAnimIds.solMelee.includes(line.id) && line.t > T && line.t <= last) (landed.get(line.t) ?? landed.set(line.t, new Set()).get(line.t)).add(String(toLocal(line)));
  const pending = engine.encounter.boss.state.scheduler.pendingGround;
  const triples = engine.encounter.boss.state.scheduler.pendingTriple.map((hit) => T + hit.tick);
  // What his next attack is, the run draws: his tile is compared until it, the crystals until the one after.
  const [next = Infinity, afterNext = Infinity] = launches.map(({ t }) => t).filter((t) => t > T);
  const isCrystalToCome = engine.encounter.pendingTransitions.some(({ kind }) => kind === "crystal");
  const run = { launches: [], charges: [], fires: [], ground: null, off: null, orbsOff: null, crystalsOff: null };
  for (let t = T + 1; t <= last; t++) {
    engine.advanceTick(playerTiles.get(t) ?? engine.player().position);
    const visuals = engine.getLastTickEvents().filter((event) => event.type === "colosseum_visual");
    const clips = visuals.flatMap((event) => event.animations.map((animation) => `${animation.actorId.replace(/_\d$/, "")} ${animation.clipId}`));
    const launch = clips.find((clip) => /^sol_heredit (spear|shield|grapple|triple|tripleShort)$/.test(clip));
    if (launch) run.launches.push(t);
    const isAlike = t < Math.min(afterNext, run.launches[1] ?? Infinity);
    if (isAlike && clips.includes("sol_crystal charge")) run.charges.push(t);
    if (clips.includes("sol_crystal attack")) run.fires.push(t);
    const graphics = visuals.flatMap((event) => event.graphics);
    const ground = graphics.filter(({ spotAnimId }) => colosseumSpotAnimIds.solMelee.includes(spotAnimId)).map((graphic) => String(graphic.position));
    if (ground.length > 0) run.ground ??= { t, tiles: ground.sort().join(" ") };
    if (t <= next && String(engine.encounter.boss.position) !== String(boss.tiles.get(t))) run.off ??= `${t}: game ${boss.tiles.get(t)}, run ${engine.encounter.boss.position}`;
    const orbTiles = engine.encounter.modifierEffects.orbs(engine.worldState).map((orb) => String(orb.position)).sort().join(" ");
    const game = orbs.find(([tick]) => tick === t)?.[1];
    if (orbTiles !== game) run.orbsOff ??= `${t}: game ${game}, run ${orbTiles}`;
    const crystalTiles = (tiles) => tiles.filter(Boolean).map(String).sort().join(" ");
    const theirs = crystalTiles([...crystals.values()].map((crystal) => crystal.tiles.get(t)));
    const ours = crystalTiles(engine.worldState.getNpcs().filter((npc) => npc.id.startsWith("sol_crystal")).map((npc) => npc.position));
    if (isAlike) run.alikeTill = t;
    if (isAlike && theirs !== ours) run.crystalsOff ??= `${t}: game ${theirs}, run ${ours}`;
  }
  const within = (ticks) => ticks.find((t) => t > T && t <= last) ?? null;
  const launched = within(launches.map(({ t }) => t));
  count("attack", launched === (run.launches[0] ?? null), `${at}: game ${launched}, run ${run.launches[0]}`);
  count("tile", run.off === null, `${at}: ${run.off}`);
  if (pending && T + pending.resolveTick <= last) count("ground", run.ground?.tiles === [...(landed.get(T + pending.resolveTick) ?? [])].sort().join(" "), `${at}: on ${T + pending.resolveTick}`);
  if (takeover.crystals.length > 0 && !isCrystalToCome) count("crystals", run.crystalsOff === null, `${at}: ${run.crystalsOff}`);
  const charge = charges.find((t) => t > T && t <= run.alikeTill) ?? null;
  if (takeover.crystals.length > 0) count("charge", charge === (run.charges[0] ?? null), `${at}: game ${charge}, run ${run.charges[0]}`);
  if (takeover.beams.round && T + takeover.beams.round.chargeTick + takeover.beams.round.chargeTicks <= last) count("beam", within(fires) === (run.fires[0] ?? null), `${at}: game ${within(fires)}, run ${run.fires[0]}`);
  if (takeover.modifiers.solarflare) count("orbs", run.orbsOff === null, `${at}: ${run.orbsOff}`);
  const strike = within(strikes.map(({ t }) => t).filter((t) => t >= T + takeover.enrageSandTick));
  if (takeover.enrageSandTick !== null && strike !== null) count("enrage sand", (strike - T - takeover.enrageSandTick) % colosseumTakeoverRules.sol.enrageSandIntervalTicks === 0, `${at}: game ${strike}, run ${T + takeover.enrageSandTick}`);
  const splats = new Set(recording.lines.filter((line) => line.e === "hit" && line.who?.k === "me" && colosseumTakeoverRules.attackHitsplatTypes.includes(line.type)).map((line) => line.t));
  for (const t of triples.filter((tick) => tick <= last)) count("triple", splats.has(t), `${at}: ${t}`);
}

// Ocellus taken over at T: each sequence of his in the 20 ticks after it, and his tile in his first phase. The run's
// player does not attack: the ticks he charges on, and the one his shield breaks on, are given the run as the recording
// has them. (OBS, 48 charges and 71 Obliterations: the game takes a threshold as passed at 66.99 or 75.99 of a hundred,
// and on the tick the hit lands; the simulator at 66.67 or 75, and a tick after.)
function checkOcellus(recording, T, taken, name) {
  const at = `${name} ${T}`;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const fight = ocellusFight(recording, T, toLocal);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const { encounter } = engine;
  const { stage } = taken.config.encounterConfig.options.takeover;
  const seqs = { ...ocellusIds.seqIds, ...ocellusIds.voidSeqs, ...ocellusIds.curseSeqs };
  const compared = ["slam", "charge", "teleport", "release", "phase2Start", "enough", "phase3Start", "sweep", "spin", "untether", "obliterate", "destroy", "curseFloat", "curseLand", "curseBlast", "curseSiphon", "curseRelease"];
  const last = Math.min(T + 20, recording.lastTick, (fight.dead ?? Infinity) - 1);
  const run = new Set();
  let off = null, now = T;
  const charges = { charge: fight.charges, obliterate: fight.obliterations };
  encounter.choose = (what, draw) => (charges[what] ? charges[what].includes(now) : draw());
  // His shield breaks as the player's hit lands, before his turn of the tick.
  const bossTurn = encounter.bossTurn.bind(encounter);
  encounter.bossTurn = (boss, context) => {
    if (now === fight.broken) encounter.breakShield(boss, context);
    return bossTurn(boss, context);
  };
  if (fight.startedAt === null || fight.startedAt > T) return; // before the challenge starts the run starts it at once
  for (let t = T + 1; t <= last; t++) {
    now = t;
    engine.advanceTick(fight.ticks.get(t)?.player ?? engine.player().position);
    for (const event of engine.getLastTickEvents()) if (event.type === "inferno_visual") for (const { actorId, clipId } of event.animations) if (actorId === "ocellus" && compared.includes(clipId)) run.add(`${t} ${clipId}`);
    if (engine.getLastTickEvents().some((event) => event.type === "inferno_visual" && event.graphics.some(({ spotAnimId }) => spotAnimId === ocellusIds.voidSpots.insolence))) run.add(`${t} insolence`);
    const boss = engine.worldState.getNpc("ocellus");
    const seen = fight.ticks.get(t);
    // (As he charges he stands where he was, OBS; the simulator's takes his step of that tick.)
    if (stage === "travel" && t < (fight.broken ?? Infinity) && !fight.charges.some((charge) => t >= charge && t < charge + 4) && seen && String(seen.boss) !== String(boss.position)) off ??= `${t}: game ${seen.boss}, run ${boss.position}`;
  }
  const game = new Set(fight.sequences.filter(({ t }) => t > T && t <= last).flatMap(({ t, a }) => compared.filter((clip) => seqs[clip] === a).map((clip) => `${t} ${clip}`)));
  for (const [t, graphics] of fight.graphics) if (t > T && t <= last && graphics.some(({ id }) => id === ocellusIds.voidSpots.insolence)) game.add(`${t} insolence`);
  for (const each of new Set([...game, ...run])) count(`${stage} ${each.split(" ")[1]}`, game.has(each) && run.has(each), `${at}: ${each} ${game.has(each) ? "game" : "run"} only`);
  if (stage === "travel") count("travel tile", off === null, `${at}: ${off}`);
}
function ocellusFight(recording, T, toLocal) {
  const known = (ocellusFights.get(recording) ?? []).find((fight) => fight.ticks.has(T));
  if (known) return known;
  const fight = readOcellusFight(recording, T, toLocal);
  fight.sequences = recording.lines.filter((line) => line.e === "anim" && line.who?.k === "npc" && line.who.i === fight.index).map(({ t, a }) => ({ t, a }));
  ocellusFights.set(recording, [...(ocellusFights.get(recording) ?? []), fight]);
  return fight;
}

// Zebak taken over at T: his next turn, and what was under way, for 20 ticks or until he is enraged in the recording.
function checkZebak(recording, T, taken, name) {
  if (T % every) return;
  const at = `${name} ${T}`;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const fight = zebakFight(recording, T, toLocal);
  const { takeover } = taken.config.encounterConfig.options;
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const { encounter } = engine;
  const { phases } = encounter;
  const last = Math.min(T + 20, recording.lastTick, (fight.deadAt ?? Infinity) - 1, fight.enragedAt > T ? fight.enragedAt - 1 : Infinity);
  const run = { turn: null, special: null, roar: null, cast: null, crests: new Map(), jugs: new Map() };
  const jugs = phases.of("jug").filter(({ step }) => step), clouds = phases.of("cloud").filter(({ diedTick }) => diedTick === undefined);
  const jugTiles = jugs.map(({ actor }) => String(actor.position));
  const hits = new Set();
  for (let t = T + 1; t <= last; t++) {
    const { active, autoCount } = { active: phases.active, autoCount: encounter.autoCount };
    const spellIndex = encounter.bloodSpellIndex, attackTick = encounter.attackTick;
    engine.advanceTick(fight.ticks.get(t)?.player ?? engine.player().position);
    if (phases.active && phases.active !== active) run.special ??= { t, kind: phases.active.kind };
    if (encounter.attackTick !== attackTick) run.turn ??= t;
    if (encounter.autoCount < autoCount) run.cast ??= { t, clouds: spellIndex === 0 };
    const visuals = engine.getLastTickEvents().filter(({ type }) => type === "inferno_visual");
    if (visuals.some(({ greatRoarStart }) => greatRoarStart)) run.roar ??= t;
    for (const hit of engine.damageHistory) if (hit.targetId === "player" && hit.tick === engine.currentTick && hit.source === "Zebak") hits.add(t);
    run.crests.set(t, new Set(phases.waveFronts.filter(({ startTick }) => startTick <= 0).flatMap(({ actors }) => actors.map(({ actor }) => String(actor.position)))));
    run.jugs.set(t, jugs.map(({ actor }) => String(actor.position)));
  }
  const special = fight.specials.find(({ start }) => start > T);
  const turn = Math.min(fight.spits.find(({ t }) => t > T)?.t ?? Infinity, special?.start ?? Infinity);
  const { active, queue } = takeover.specials;
  const during = active ? (active.kind === "roar" ? " after a roar" : " in the waves") : takeover.enraged ? " enraged" : "";
  if (turn <= last) count(`attack${during}`, run.turn === turn, `${at}: game ${turn}, run ${run.turn}, path ${takeover.mechanics.path}`);
  if (queue.length > 0 && special?.start <= last) count("special", run.special?.t === special.start && run.special.kind === special.kind, `${at}: game ${special.start} ${special.kind}, run ${run.special?.t} ${run.special?.kind}`);
  const roar = active?.kind === "roar" ? fight.roars.find((t) => t > T) : undefined;
  if (roar <= last) count("roar", run.roar === roar, `${at}: game ${roar}, run ${run.roar}`);
  const cast = fight.casts.find(({ t }) => t > T);
  if (cast?.t <= last && cast.clouds !== null && !(special?.start <= cast.t && queue.length === 0)) count("blood", run.cast?.t === cast.t && run.cast.clouds === cast.clouds, `${at}: game ${cast.t} ${cast.clouds}, run ${run.cast?.t} ${run.cast?.clouds}`);
  for (const { lands } of takeover.flights) if (T + lands <= last) count("flight", hits.has(T + lands) === fight.hits.has(T + lands), `${at}: ${T + lands}, run ${hits.has(T + lands)}`);
  const standing = (kind, t) => fight.npcs.filter((npc) => npc.kind === kind && npc.at <= T && npc.track.has(t)).map((npc) => String(npc.track.get(t).tile));
  if (takeover.crests.length > 0) {
    let off = null;
    for (let t = T + 1; t <= last; t++) if (String(standing("wave", t).sort()) !== String([...run.crests.get(t)].sort())) off ??= t;
    count("crests", off === null, `${at}: ${off} game ${off && standing("wave", off).length}, run ${off && run.crests.get(off).size}`);
  }
  // Until the game's meets something, or the player's team breaks it.
  for (const [i, jug] of jugs.entries()) {
    const game = fight.npcs.find((npc) => npc.kind === "jug" && npc.at <= T && String(npc.track.get(T)?.tile) === jugTiles[i]);
    let off = null;
    for (let t = T + 1; t <= Math.min(last, T + 8) && game.track.has(t) && !(game.brokenAt <= t); t++) {
      if (run.jugs.get(t)[i] !== String(game.track.get(t).tile)) off ??= `${t} run ${run.jugs.get(t)[i]}, game ${game.track.get(t).tile}`;
    }
    count("jug", off === null, `${at}: ${off}`);
  }
  for (const [i, cloud] of clouds.entries()) {
    const game = fight.npcs.filter((npc) => npc.kind === "cloud" && npc.at <= T && npc.track.has(T) && !(npc.goneAt <= T) && npc.lost.at(-1)?.t > T)[i]?.lost.at(-1).t;
    if (game <= last) count("cloud", cloud.diedTick + T === game, `${at}: game ${game}, run ${cloud.diedTick + T}`);
  }
}
function zebakFight(recording, T, toLocal) {
  const known = (zebakFights.get(recording) ?? []).find((fight) => fight.ticks.has(T));
  if (known) return known;
  const fight = readZebakFight(recording, T, toLocal);
  zebakFights.set(recording, [...(zebakFights.get(recording) ?? []), fight]);
  return fight;
}

// The Maggot King taken over at T: his first turn in the run, and the bile under way, against what the game did.
// TzTok-Jad taken over at T: his attacks, and his healers for as long as the run's player, who does not attack, leaves
// them as the game's did.
function checkJad(recording, T, taken, name) {
  const { takeover } = taken.config.encounterConfig.options;
  const at = `${name} ${T}`;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const { attacks, healers, playerTiles, playerHits, deathTick } = readJadFight(recording, T, toLocal, jadTakeoverRules);
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const last = Math.min(T + 20, recording.lastTick, (deathTick ?? Infinity) - 1);
  const firstAfter = (ticks) => Math.min(...ticks.filter((t) => t > T), Infinity);
  const called = healers.filter(({ spawnTick }) => spawnTick <= T);
  // The first of them to be hit, or to come, after the takeover: the run's go on otherwise from there.
  const alikeTill = Math.min(last, firstAfter(healers.flatMap(({ hits, spawnTick }) => [spawnTick, ...hits.map(([t]) => t)])) - 1);
  const run = { attacks: [], heals: [], swings: [], off: null, gaveUp: null };
  const areaOf = (healer) => takeover.healers.find((each) => String(each.position) === String(healer.tiles.get(T)))?.area;
  for (let t = T + 1; t <= last; t++) {
    engine.advanceTick(playerTiles.get(t) ?? engine.player().position);
    const clips = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations);
    if (clips.some(({ actorId, clipId }) => actorId === "tztok-jad" && ["magic", "range", "melee"].includes(clipId))) run.attacks.push(t);
    const theirs = engine.worldState.getNpcs().filter((npc) => npc.id.startsWith("yt-hurkot"));
    if (takeover.healers.some(({ fighting }, n) => fighting && theirs[n]?.combat.targetId === null)) run.gaveUp ??= t;
    if (t > alikeTill || run.gaveUp !== null) continue;
    run.alikeTill = t;
    if (clips.some(({ actorId, clipId }) => clipId === "heal" && theirs.find((npc) => npc.id === actorId)?.combat.targetId === null)) run.heals.push(t);
    run.swings.push(...clips.filter(({ actorId, clipId }) => actorId.startsWith("yt-hurkot") && clipId === "attack").map(({ actorId }) => `${t} ${actorId.at(-1)}`));
    for (const healer of called) {
      const ours = theirs.find((npc) => npc.id.endsWith(`-${areaOf(healer)}`))?.position;
      const game = healer.tiles.get(t);
      if (game && String(ours) !== String(game)) run.off ??= `${t}: game ${game}, run ${ours}`;
    }
  }
  const theirAttacks = attacks.map(({ t }) => t).filter((t) => t > T && t <= last);
  count("attack", String(theirAttacks) === String(run.attacks), `${at}: game ${theirAttacks}, run ${run.attacks}`);
  for (const { tick, damage } of takeover.landing) count("landing", playerHits.get(T + tick)?.includes(damage) ?? false, `${at}: ${T + tick} ${damage}`);
  if (called.length === 0 || run.alikeTill === undefined) return;
  const within = (ticks) => ticks.filter((t) => t > T && t <= run.alikeTill);
  const heals = [...new Set(within(called.flatMap((healer) => healer.heals)))].sort((one, other) => one - other);
  count("healed", String(heals) === String(run.heals), `${at}: game ${heals}, run ${run.heals}`);
  count("healers", run.off === null, `${at}: ${run.off}`);
  const swings = called.flatMap((healer) => within(healer.swings).map((t) => `${t} ${areaOf(healer)}`)).sort();
  if (takeover.healers.some(({ fighting }) => fighting)) count("swings", String(swings) === String(run.swings.sort()), `${at}: game ${swings}, run ${run.swings}`);
}

// General Graardor taken over at T. The run's player does not attack.
function checkGraardor(recording, T, taken, name) {
  const { takeover } = taken.config.encounterConfig.options;
  const at = `${name} ${T}`;
  const toLocal = localTileOf(encounterRegistry.getDescriptorOfKindOrVariant(taken.kind).mapSquare);
  const { actors, playerHits } = readGraardorFight(recording, T, toLocal, graardorTakeoverRules);
  const playerTiles = new Map(recording.lines.filter((line) => line.e === "tick").map((line) => [line.t, toLocal(line.me.tile)]));
  const engine = buildSimulationEngine({ ...taken.config, objTypeLoader, combatSeed: T }, { encounterSeed: T });
  engine.setMechanicsConfig({ ...engine.mechanicsConfig, infiniteHealth: true });
  const last = Math.min(T + 20, recording.lastTick, (actors.graardor.goneTick ?? Infinity) - 1);
  const first = actors.graardor.attacks.find((t) => t > T && t <= last);
  const run = { attack: undefined, off: null, steelwill: [], grimspike: [] };
  for (let t = T + 1; t <= last; t++) {
    engine.advanceTick(playerTiles.get(t) ?? engine.player().position);
    const clips = engine.getLastTickEvents().filter((event) => event.type === "inferno_visual").flatMap((event) => event.animations);
    if (clips.some(({ actorId, clipId }) => actorId === "general_graardor" && ["melee", "ranged"].includes(clipId))) run.attack ??= t;
    for (const role of ["steelwill", "grimspike"]) if (clips.some(({ actorId, clipId }) => actorId === `sergeant_${role}` && clipId === "attack")) run[role].push(t);
    const position = engine.worldState.getNpc("general_graardor")?.position;
    if (t <= (first ?? last) && String(position) !== String(actors.graardor.tiles.get(t))) run.off ??= `${t}: game ${actors.graardor.tiles.get(t)}, run ${position}`;
  }
  count("attack", run.attack === first, `${at}: game ${first}, run ${run.attack}`);
  count("place", run.off === null, `${at}: ${run.off}`);
  for (const role of ["steelwill", "grimspike"]) {
    const game = (actors[role]?.attacks ?? []).filter((t) => t > T && t <= last);
    count("guards", String(game) === String(run[role]), `${at}: ${role}, game ${game}, run ${run[role]}`);
  }
  for (const { tick, damage } of takeover.landing) count("landing", damage === 0 || (playerHits.get(T + tick)?.includes(damage) ?? false), `${at}: ${T + tick} ${damage}`);
}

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

for (const [name, { same, all, differ }] of Object.entries(totals)) {
  console.log(`${name.padEnd(7)} ${same} of ${all} the same`);
  if (verbose) for (const line of differ) console.log("        " + line);
}
console.log("refused " + (Object.entries(refused).map(([reason, n]) => `${reason} ${n}`).join(", ") || "none"));
