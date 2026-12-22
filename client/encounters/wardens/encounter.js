import { createSeededRandom } from "../../engine/random.js";
import { setArenaConfig } from "../../engine/arena.js";
import { combatPhase, fightReport, roomJudges } from "./report.js";
import { tombsSupplies, supplyTimers } from "../../toa/supplies.js";
import { getMonsterHitpoints } from "../../engine/monsterStats.js";
import { activeOutcome, healNpc } from "../shared/npcHelpers.js";
import {
  adjustShieldHit,
  coreDamage,
  exposeCore,
  nextSiphonThreshold,
  shieldHitRange,
  soloHp,
  usesDivine,
} from "./combatRules.js";
import {
  actor,
  initial,
  registry,
  ids,
  other,
  name,
  starts,
  statues,
  playerStart,
  finalStart,
  finalTile,
  obeliskTile,
  cue,
  say,
} from "./actors.js";
import {
  charge,
  plinth,
  fallingPillar,
  shield,
  slam,
  slams,
  phantoms,
  enrage,
  impacts,
  queue,
  shockwave,
} from "./attacks.js";
import { shieldFloor, finalFloor, layouts, trough, displaceFromSkulls, supported } from "./floor.js";
import {
  aura,
  auras,
  debris,
  effect,
  graphic,
  enrageEffects,
  pillarEffects,
  recoilDebris,
  siphon,
  siphonShockwave,
} from "./effects.js";
import { loadouts } from "./loadouts.js";

const kind = "wardens";
// WIKI raid levels 0-600. Presets scale stats independently of practice toggles.
const levels = [0, 150, 300, 350, 400, 450, 500, 540, 600];
const distanceSquared = ([x, y], [a, b]) => (x - a) ** 2 + (y - b) ** 2;
export const mapSquare = { x: 59, y: 80 }; // CACHE 15184
const defaults = {
  wardenStart: "obelisk",
  lastLightning: "normal",
  lastPhantoms: "normal",
  wardenLevel: "0",
  wardenRoute: "west",
  wardenSpeed: "standard",
  wardenHints: false,
  wardenMarkers: false,
  ancientHaste: false,
  acceleration: false,
  penetration: false,
  stayVigilant: false,
  aerialAssault: false,
};
const startChoices = ["obelisk", "shield", "final", "lastRow"];
const toggles = [
  {
    key: "wardenStart",
    label: "Start at",
    wrap: true, // long labels take rows of their own width
    choices: [
      ["obelisk", "Phase 1"],
      ["shield", "Phase 2"],
      ["final", "Phase 3"],
      ["lastRow", "Last row"],
    ],
  },
  {
    key: "lastLightning",
    label: "Last row drill · Lightning",
    choices: [
      ["light", "Light"],
      ["normal", "Normal"],
      ["heavy", "Heavy"],
      ["off", "Off"],
    ],
  },
  {
    key: "lastPhantoms",
    label: "Last row drill · Phantoms",
    wrap: true, // long labels take rows of their own width
    choices: [
      ["slow", "Slow (8 ticks)"],
      ["normal", "Normal (5 ticks)"],
      ["off", "Off"],
    ],
  },
  {
    key: "wardenLevel",
    label: "Raid level",
    // Inferred solo progression. WIKI invocation effects, not fixed
    // raid-wide lists. Insanity includes both Overclocked tiers.
    presets: {
      label: "Invocation presets",
      info: "Sets raid level, Wardens invocations and phantom attacks. Adjust any setting below to customise.",
      choices: [150, 300, 400, 450, 500].map((level) => ({
        value: String(level),
        label: String(level),
        settings: {
          wardenLevel: String(level),
          wardenSpeed: level >= 400 ? "insanity" : level >= 300 ? "double" : "overclocked",
          ancientHaste: level >= 300,
          acceleration: level >= 300,
          penetration: level >= 300,
          stayVigilant: level >= 450,
          aerialAssault: level >= 500,
        },
      })),
    },
    choices: levels.map((n) => [String(n), String(n)]),
  },
  {
    key: "wardenRoute",
    label: "Phase 2 on tie or practice",
    choices: [
      ["west", "Elidinis"],
      ["east", "Tumeken"],
    ],
  },
  {
    key: "wardenSpeed",
    label: "Floor slams",
    wrap: true, // long labels take rows of their own width
    choices: [
      ["standard", "Standard"],
      ["overclocked", "Overclocked"],
      ["double", "Overclocked 2"],
      ["insanity", "Insanity"],
    ],
  },
  ...Object.entries({
    wardenMarkers: "Practice markers",
    wardenHints: "Overhead hints",
    ancientHaste: "Ancient Haste",
    acceleration: "Acceleration",
    penetration: "Penetration",
    stayVigilant: "Stay Vigilant",
    aerialAssault: "Aerial Assault",
  }).map(([key, label]) => ({ key, label })),
].map(({ choices, ...item }) => ({
  ...item,
  setup: true,
  ...(choices ? { choices: choices.map(([value, label]) => ({ value, label })) } : {}),
}));

export class WardensEncounter {
  kind = kind;
  runStartMechanicsKeys = Object.keys(defaults);
  constructor() {
    this.definitions = registry(this);
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? (Math.floor(Math.random() * 4294967296) >>> 0 || 1);
    this.random = createSeededRandom(this.seed);
    this.outcome = activeOutcome;
    this.config = { ...defaults };
    this.configureRunStart({});
  }
  configureRunStart(mechanics, ctx) {
    const previous = this.config;
    this.config = Object.fromEntries(Object.keys(defaults).map((k) => [k, mechanics[k] ?? defaults[k]]));
    // A start saved before the list was cut back begins the full fight.
    if (!startChoices.includes(this.config.wardenStart)) this.config.wardenStart = defaults.wardenStart;
    this.raid = levels.includes(Number(this.config.wardenLevel)) ? Number(this.config.wardenLevel) : 0;
    this.config.wardenLevel = String(this.raid);
    const changed =
      previous.wardenLevel !== this.config.wardenLevel ||
      previous.wardenStart !== this.config.wardenStart ||
      // A preset can change the opening clocks even at the same level.
      previous.wardenSpeed !== this.config.wardenSpeed ||
      previous.acceleration !== this.config.acceleration ||
      (this.config.wardenStart === "lastRow" &&
        (previous.lastLightning !== this.config.lastLightning ||
          previous.lastPhantoms !== this.config.lastPhantoms)) ||
      previous.wardenRoute !== this.config.wardenRoute;
    // WIKI slam periods in ticks.
    this.interval = { standard: 7, overclocked: 6, double: 4, insanity: 3 }[this.config.wardenSpeed];
    if (ctx && !changed && this.phase) return;
    this.tick = 0;
    this.phaseTicks = {};
    this.attackTime = {};
    this.coreWindows = [];
    this.side = this.config.wardenRoute;
    this.lastRow = this.config.wardenStart === "lastRow";
    this.phase = this.lastRow ? "enrage" : this.config.wardenStart;
    this.pending = [];
    this.strikes = [];
    this.boundUntil = 0;
    const feed = () => ({ power: 0, blocks: 0, shot: false, packets: [], launched: 0, resume: 0, next: 0, dronesAt: null });
    this.feed = { east: feed(), west: feed() };
    this.patternIndex = null;
    this.shot = null;
    this.skullAt = null;
    this.skullCount = 0;
    this.lastSkull = null;
    this.specialAt = null;
    this.approaching = false;
    this.shieldPosition = [...starts[this.side]];
    this.coreTile = null;
    this.downs = 0;
    this.waves = this.phase === "enrage" ? 4 : 0;
    this.slamIndex = 0;
    this.casts = this.phantomShots = 0;
    this.akkhaStyle = "range";
    this.zebakStyle = null;
    this.brokenAt = null;
    this.dormantAt = this.defeatedAt = this.backdropAt = null;
    // A full fight puts the statue to sleep 15 ticks before the shield
    // forms (waking deadline - 15), so its 2217 glow is already running.
    if (this.phase === "shield") this.dormantAt = -15;
    this.castStyle = null;
    this.lastSlamAt = null;
    this.slamGap = this.interval;
    this.resumeAt = null;
    this.fireball = null;
    const hp = soloHp(getMonsterHitpoints(ids[this.side].down), this.raid, true);
    this.core = { hp, maxHp: hp };
    this.window = null;
    this.edge = this.lastRow ? 37 : 45; // CACHE southern and northern rows
    this.fall = null;
    this.siphonAt = null;
    this.spawnAt = null;
    this.returnAt = null;
    this.recent = [];
    this.lastLightningHit = null;
    this.reverseMarkers = false;
    this.markers = [];
    this.skulls = [];
    this.turning = [];
    this.waveHistory = [];
    this.skipped = 0;
    this.dodged = 0;
    this.waveEnd = null;
    this.waveHit = false;
    this.activeSkulls = [];
    this.bursts = [];
    this.arrivalAt = null;
    this.lastShieldHit = 0;
    this.deadline = 0;
    this.attackAt = this.phase === "shield" ? 8 : this.openingDelay();
    this.pillarClips = [];
    this.chargeOnRise = false;
    this.beamAt = this.config.acceleration ? 15 : 23; // OBS first warning after movement begins, both vary by one tick
    this.spellAt = this.phase === "enrage" ? 1 : 5;
    this.bombAt = this.phase === "enrage" ? 1 : 7;
    this.lightningAt = 1;
    this.collapseAt = this.lightningAt + 1; // OBS first row begins one tick after the warning
    // The engine applies the arena before the run start is known, so a
    // Phase 3 or Last row start must replace the Phase 1/2 floor here.
    if (ctx) setArenaConfig(this.getArenaConfig());
    if (changed && ctx?.world.getNpcs().length) {
      for (const n of [...ctx.world.getNpcs()]) ctx.despawnNpc(n.id);
      ctx.placePlayer(this.getDefaultPlayerStart(this.config));
      for (const n of this.createNpcs()) ctx.spawnNpc(n);
    }
  }
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getNpcDefinitions() {
    return this.definitions;
  }
  openingDelay() {
    // OBS 11762 to its first slam: six ticks at Standard (one raid) and on
    // the four-tick cycle, four on Insanity (one raid). Overclocked and
    // the alternate route inferred.
    return this.interval === 3 ? 4 : 6;
  }
  getDefaultMechanicsConfig() {
    return { ...defaults };
  }
  getDefaultPlayerStart(m = {}) {
    if (m.wardenStart === "lastRow") return [32, 37]; // CACHE middle of the last row
    return [...(m.wardenStart === "final" ? finalStart : playerStart)];
  }
  getIntroConfig() {
    return null;
  }
  getArenaConfig() {
    // OBS phases one and two share the room's open rectangle (x 21-43,
    // y 22-46) less the obelisk, in all 12 recorded collision maps;
    // players stood at x21 and (32, 46) in phase one. CACHE 45747 is the
    // placeholder for the live obelisk and is removed with it.
    const final = ["final", "enrage", "siphons"].includes(this.phase);
    const tiles = final
      ? finalFloor.filter((p) => supported(p, this))
      : shieldFloor.filter(
          ([x, y]) => Math.abs(x - 32) > 1 || Math.abs(y - 34) > 1,
        );
    return {
      bounds:
        final ? { minX: 22, maxX: 42, minY: 23, maxY: 45 } : { minX: 21, maxX: 43, minY: 22, maxY: 46 },
      collisionMap: null,
      walkableTiles: new Set(tiles.map((p) => p.join(","))),
    };
  }
  getOutcome() {
    return this.outcome;
  }
  getAutoMarkers() {
    return this.markers.slice();
  }
  mark(label) {
    this.markers.push({ id: "wardens-" + this.markers.length, label });
  }
  get fast() {
    return this.phase === "enrage" && this.interval === 3;
  } // WIKI Insanity
  get style() {
    return (this.side === "west") === (this.downs % 2 === 0) ? "magic" : "range";
  } // WIKI opening, inferred alternation
  getEngineRules() {
    return {
      multiCombat: true,
      isTombsOfAmascut: true,
      consumables: tombsSupplies,
      specialAttacks: {
        fractionalCost: true,
        // WIKI Liquid adrenaline. The engine uses this for instant specials too.
        energyCostMultiplier: ({ player }) =>
          player.activeEffects.some((effect) => effect.type === "liquid_adrenaline") ? 0.5 : 1,
      },
      playerHitRange: shieldHitRange,
      adjustPlannedPlayerHit: adjustShieldHit,
      targetTile: true,
      playerMovementLocked: ({ tick }) => tick < this.boundUntil,
      modifyPlayerCombatParams: (params, { player }) =>
        player.attackTarget?.startsWith("skull-") ? { ...params, attackSpeed: 1 } : params, // WIKI
      isPlayerAttackProtected: (style, target) => target.id === "shield" && style !== this.style,
      playerDamageOnNpc: (damage, { target, attack }) => {
        if (target.id === "restored" && this.phase !== "enrage") {
          // OBS hits launched before a channel still land, up to six ticks
          // into it (70 hits in all 12 raids); the channel only stops new ones.
          if (this.phase !== "final" && this.phase !== "siphons") return 0;
          // OBS the hit that crosses 5% keeps its overkill: the heal left
          // 32-34 of 140 in 6 of 12 raids. Inferred: none kills before enrage.
          return Math.min(damage, target.vitals.hp - 1);
        }
        if (target.untargetable) return 0;
        if (target.id === "shield") {
          if (attack.protectedByNpcPrayer || attack.style !== this.style) return 0;
          if (damage > 0) this.lastShieldHit = this.tick;
          return damage;
        }
        if (target.id === "core") {
          // The engine already rolls each melee splat at its maximum (actors.js).
          return coreDamage(this.window, this.tick, target.vitals.hp, {
            attackKind: attack.attackKind ?? attack.style,
            maxHit: damage,
            damage,
          });
        }
        if (target.id.startsWith("skull-")) return attack.style === "melee" ? 1 : 0;
        return damage;
      },
    };
  }
  shieldNpc() {
    const n = actor("shield", ids[this.side].shield[this.downs % 2], this.shieldPosition, {
      role: "boss",
      raid: this.raid,
      // WIKI Tumeken pursues to melee. OBS Elidinis keeps her target within
      // four tiles of her edge: 18 steps in 8 raids each ended at 4, and she
      // never stood farther for more than two ticks (2,400 ticks, 13 raids).
      range: this.side === "east" ? 1 : 4,
    });
    n.overheadPrayers = ["melee", this.style === "magic" ? "range" : "magic"];
    n.combat.attackSpeed = this.config.acceleration ? 6 : 7; // OBS match the P2 cast clock
    return n;
  }
  restored() {
    const n = actor("restored", ids[other(this.side)].final, finalTile, { role: "boss", raid: this.raid });
    if (this.phase === "enrage") {
      n.vitals.hp = Math.floor(n.vitals.maxHp * 0.25); // WIKI 5% plus 20%
      n.formulaStats.levels.defence = 180; // WIKI
    }
    return n;
  }
  dormant() {
    const side = other(this.side);
    // CACHE dormant pair, OBS east statue during Elidinis P2.
    return actor("dormant", side === "east" ? 11760 : 11759, statues[side], { decor: true });
  }
  backdrop(enraged = false) {
    // OBS 11767 behind the arena. This figure never launches attacks.
    const n = actor(enraged ? "phantom-enraged" : "phantom", enraged ? 11768 : 11767, [28, 7], {
      size: 8,
      decor: true,
    });
    n.facing = 1030;
    return n;
  }
  phantom(i) {
    const side = other(this.side);
    const id = side === "east" ? ["Zebak", "Ba-Ba"][i] : ["Akkha", "Kephri"][i];
    // OBS nC5KYKvTjgglNMFMhjRfQQ and 0BroP9WsrWeD8xn5aRj1Lg.
    // Face inward across the platform. Opposite pair inferred.
    const phantom = actor(id, ids[side].phantoms[i], i ? [21, 33] : [39, 33], { decor: true });
    phantom.facing = phantom.lockedFacing = i ? 1345 : 703;
    return phantom;
  }
  createNpcs() {
    if (this.phase === "obelisk") {
      return initial(this.raid);
    }
    if (this.phase === "shield") {
      return [this.shieldNpc(), this.pillar(), this.dormant()];
    }
    const show = !this.lastRow || this.config.lastPhantoms !== "off";
    return [
      this.restored(),
      this.backdrop(this.phase === "enrage"),

      ...(show && this.waves >= 2 ? [this.phantom(0)] : []),
      ...(show && this.waves >= 3 ? [this.phantom(1)] : []),
    ];
  }
  pillar() {
    return actor("pillar", ids.broken, obeliskTile, { size: 3, decor: true });
  } // CACHE
  processNpcTick(npc, c) {
    return this.definitions.tick(npc, c);
  }
  getNpcDamageSourceLabel(id) {
    return id === "shield" ? name(this.side) + "'s Warden" : id;
  }
  resolveHazards(c) {
    this.tick = c.tick;
    this.bursts = [];
    if (this.outcome.phase !== "active") return [];
    if (this.phase === "core" && c.tick >= this.window.closesAt) this.closeCore(c);
    // Starts past Phase 1 open with what the full fight cues on arrival.
    if (!this.markers.length && this.phase === "shield") {
      cue(c, "pillar", "charge");
      this.mark("Phase 2");
    }
    if (!this.markers.length && this.phase === "final") this.mark("Phase 3");
    if (this.phase === "waking" && c.tick === this.deadline - 15) {
      // OBS broken obelisk to powered Warden is two ticks. Leave the
      // statue in view through the wake animation before it moves.
      // OBS 9663 and 9669 begin together two ticks after the pillar breaks.
      cue(c, this.side, "awaken");
      c.despawnNpc(other(this.side));
      c.spawnNpc(this.dormant());
      this.dormantAt = c.tick;
      cue(c, "dormant", "sleep");
      cue(c, "pillar", "charge");
      effect(c, { wardenSound: "awaken" });
      if (this.config.wardenHints) say(c, this.side, name(this.side) + " awakens!");
    }
    // OBS both duos. Build 9725 at activation +9, before shield
    // movement finishes. Standard +10 in cd96OVMmCrNFZgFdwVULBQ.
    if (this.phase === "waking" && c.tick === this.deadline - (this.config.acceleration ? 6 : 5))
      cue(c, "pillar", "build");
    if (this.phase === "falling") {
      fallingPillar(this, c);
      if (c.tick === this.deadline - 2) cue(c, "kneeling", null, 2240, 2, this.coreTile);
      if (c.tick >= this.deadline) this.landCore(c);
    }
    if (this.phase === "rising" && c.tick >= this.deadline) {
      c.despawnNpc("kneeling");
      this.startShield(c);
    }
    if (this.phase === "defeated" && c.tick >= this.deadline) {
      this.phase = "restoring";
      if (this.config.wardenHints) say(c, "player", name(other(this.side)) + " is restored!");
      this.deadline = c.tick + 15; // OBS restoration message to first definition
    }
    // OBS 9734 starts nine ticks after the restoration message and six
    // before the restored form (13 of 13 Outside recordings).
    if (this.phase === "restoring" && c.tick === this.deadline - 6) cue(c, "pillar", "collapse");
    if (this.phase === "restoring" && c.tick >= this.deadline) {
      c.despawnNpc("kneeling");
      c.despawnNpc("pillar");
      c.despawnNpc("dormant");
      this.phase = "final";
      this.arrivalAt = c.tick;
      setArenaConfig(this.getArenaConfig());
      c.teleportPlayer(finalStart, 0);
      c.spawnNpc(this.restored());
      c.spawnNpc(this.backdrop());
      this.attackAt = c.tick + this.openingDelay();
      this.mark("Phase 3");
    }
    if (this.phase === "obelisk" && this.brokenAt === null) {
      charge(this, c);
    }
    if (this.phase === "shield") shield(this, c);
    if (["shield", "falling", "core"].includes(this.phase)) pillarEffects(this, c);
    if (this.phase === "siphons" && c.tick === this.siphonAt) this.launchWave(c);
    if (this.returnAt !== null && c.tick <= this.returnAt + 2) {
      const boss = c.world.getNpc("restored");
      if (c.tick === this.returnAt + 1) {
        this.resumeFinal(boss);
        cue(c, "restored", "recoil"); // OBS 9680
        recoilDebris(c);
      }
      // OBS 47 of 48 returns hit two ticks after launch, matching the
      // 58-cycle flight. OBS reflection 100 at 2,080 health (solo) up to
      // 280 at 5,420: five percent in steps of 20, the same every wave.
      if (c.tick === this.returnAt + 2) {
        const reflected = Math.min(boss.vitals.hp - 1, Math.round((boss.vitals.maxHp * 0.05) / 20) * 20);
        boss.vitals.hp -= reflected;
        this.waveHistory.at(-1).reflected = reflected;
        if (reflected > 0)
          c.tickEvents.emit({ type: "hitsplat_spawned", targetId: boss.id, amount: reflected, hitsplatType: "damage" });
      }
    }
    if (this.resumeAt === c.tick) {
      this.resumeAt = null;
      this.resumeFinal(c.world.getNpc("restored"));
    }
    if (this.phase === "final") slam(this, c);
    if (this.phase === "enrage") {
      // OBS background form changes four ticks after the first warning.
      if (c.tick === this.lightningAt + 4 && c.world.getNpc("phantom")) {
        c.despawnNpc("phantom");
        c.spawnNpc(this.backdrop(true));
        this.backdropAt = c.tick;
      }
      if (enrage(this, c)) setArenaConfig(this.getArenaConfig());
      enrageEffects(this, c);
    }
    if (["final", "siphons", "enrage"].includes(this.phase)) phantoms(this, c);
    auras(this, c);
    debris(this, c);
    for (const h of this.pending) {
      if (h.source === "Kephri impact" && h.due === c.tick) effect(c, { graphics: [graphic(2148, h.center)] }); // OBS Kephri, inferred phantom
      if (h.source === "Trough discharge" && h.due === c.tick)
        effect(c, { graphics: h.tiles.map((p) => graphic(2196, p)) }); // OBS 2196
    }
    this.strikes = this.pending.filter(
      (h) => h.due === c.tick && h.tiles.length && ["final", "siphons", "enrage"].includes(this.phase),
    );
    const phase = combatPhase(this.phase);
    this.phaseTicks[phase] = (this.phaseTicks[phase] ?? 0) + 1;
    const hits = impacts(this, c);
    if (this.waveEnd === c.tick) {
      if (!this.waveHit) this.dodged++;
      this.waveHistory.at(-1).result = this.waveHit ? "Hit" : "Skipped";
      this.mark(this.waveHit ? "Shockwave hit" : "Skull skip");
      this.waveEnd = null;
    }
    // WIKI imprisonment stops new attacks without cancelling shots in flight.
    if (this.tick < this.boundUntil && c.getPlayerWeaponState().cooldown === 0) c.delayNextAttack("player", 1);
    return hits;
  }
  startShield(c) {
    this.phase = "shield";
    this.pillarClips = [];
    c.spawnNpc(this.shieldNpc());
    if (!c.world.getNpc("pillar")) c.spawnNpc(this.pillar());
    // OBS first attack at activation +23 (+15 before movement), then
    // four ticks after reformation. The special count carries on.
    this.attackAt = c.tick + (this.downs ? 4 : 8);
    if (this.downs) cue(c, "shield", "rise");
    if (this.downs && this.chargeOnRise) cue(c, "pillar", "charge");
    this.chargeOnRise = false;
    if (!this.downs) {
      this.beamAt = c.tick + (this.config.acceleration ? 15 : 23);
    } else this.beamAt = c.tick + this.beamRemaining;
    this.lastShieldHit = c.tick;
    if (this.config.wardenHints) say(c, "shield", "Use " + this.style);
    if (!this.downs) this.mark("Phase 2");
  }
  openCore(c, n) {
    // OBS 9670 on shield break, 2240 at +5, 11771 at +7.
    this.phase = "falling";
    this.downs++;
    this.deadline = c.tick + 7;
    this.approaching = false;
    this.shieldPosition = [...n.position];
    this.shot = null;
    this.skullAt = null;
    this.skullCount = 0;
    // OBS xxu3uGr2SMplZGVEySOUUw +323 break, +363 rise, +368
    // windmill. A charging pillar keeps advancing for about four ticks.
    // An interrupted windmill resumes after 20 ticks (+196/+228/+248).
    // Inferred cap for other interruptions and the alternate route.
    const fast = this.config.acceleration;
    const remaining = this.beamAt - c.tick;
    const interrupted = this.pillarClips.some(([at, clip]) => clip === "cool" && at >= c.tick);
    // OBS from rise to beam after an interruption, by the next pattern.
    // Fast: 21-25 before a windmill (6 downs), 20-24 otherwise (9).
    // Standard: 31 and 33 before a windmill, 28-29 before converging beams
    // (3) and 31 before skulls.
    const recharge = fast ? (this.patternIndex === 1 ? 23 : 20) : [29, 32, 31][this.patternIndex];
    // OBS HZBO722IUL1TfbDWUIzAYA's first down left five ticks and the
    // beam fired one tick after reformation: floor at one. OBS the charge
    // runs on in steps of two: of 15 downs that left a charge running
    // (12 raids), the 12 with an odd count lost four ticks and the three
    // with an even count six (nC5K +288, uim YHu +278, vaerric +252).
    const ran = remaining % 2 === 0 ? 6 : 4;
    this.beamRemaining = interrupted ? recharge : Math.min(fast ? 25 : 31, Math.max(1, remaining - ran));
    // OBS the next charge animation can still play in the first four
    // ticks of a down, e.g. +290 and +324 in the duos; so do a cooldown
    // and recharge already due (0BroP +64, Y3k7 +182).
    const soon = (at) => at > c.tick && at <= c.tick + 4;
    this.pillarClips = this.pillarClips.filter(([at, clip]) => ["cool", "charge"].includes(clip) && soon(at));
    const build = this.beamAt - (fast ? 16 : 22);
    const peak = this.beamAt - (fast ? 8 : 10);
    if (soon(build)) this.pillarClips.push([build, "build"]);
    if (soon(peak)) this.pillarClips.push([peak, "peak"]);
    // OBS an interrupted special cools 0-2 ticks into the down (median 1)
    // and recharges as the shield rises or a tick later (6 of 8 raids).
    if (interrupted && !this.pillarClips.some(([, clip]) => clip === "cool")) this.pillarClips.push([c.tick + 1, "cool"]);
    this.chargeOnRise = interrupted && !this.pillarClips.some(([, clip]) => clip === "charge");
    // OBS airborne skulls still burst. In xxu3uGr2SMplZGVEySOUUw
    // the +194 windmill warning lands at +197 despite the +196 down.
    // Retain committed sectors only. Damage on impact is inferred.
    this.pending = this.pending.filter(
      (h) =>
        !h.source.startsWith("Obelisk") ||
        h.source === "Obelisk skull" ||
        (h.source === "Obelisk windmill" && h.due - c.tick <= 3),
    );
    c.despawnNpc("shield");
    c.spawnNpc(actor("kneeling", ids[this.side].down, n.position, { decor: true }));
    cue(c, "kneeling", "kneel");
    // OBS ejection follows the octant faced by the Warden (36 of 36 downs
    // in 12 raids). She faces her target, here the player. Centre plus
    // three tiles gives the recorded diagonal and cardinal drops.
    const [px, py] = c.world.getPlayer().position;
    const cx = n.position[0] + 2,
      cy = n.position[1] + 2;
    const direction = (Math.round((Math.atan2(py - cy, px - cx) * 4) / Math.PI) * Math.PI) / 4;
    const intended = [cx + 3 * Math.round(Math.cos(direction)), cy + 3 * Math.round(Math.sin(direction))];
    // Inferred for Tumeken against a wall or the pillar. Keep the drop
    // on the perimeter even if the closest free tile is across an obstacle.
    const walkable = this.getArenaConfig().walkableTiles;
    this.coreTile = shieldFloor
      .filter(
        ([a, b]) =>
          walkable.has(a + "," + b) &&
          Math.max(Math.abs(a - cx), Math.abs(b - cy)) === 3,
      )
      .sort((a, b) => distanceSquared(a, intended) - distanceSquared(b, intended) ||
        distanceSquared(a, [px, py]) - distanceSquared(b, [px, py]))[0];
  }
  landCore(c) {
    this.phase = "core";
    // OBS first damage at break +9, last first-down hits at +29.
    // WIKI 21/29/37 ticks. The two landing ticks precede this window.
    this.window = exposeCore(this.core, c.tick + 2);
    this.coreWindows.push({ ...this.window, down: this.downs, maxHp: this.core.maxHp });
    c.spawnNpc(
      actor("core", ids[this.side].core, this.coreTile, {
        size: 1,
        role: "boss",
        hp: this.core.hp,
        maximum: this.core.maxHp,
      }),
    );
    if (this.config.wardenHints) say(c, "kneeling", "Core exposed!");
    effect(c, { wardenSound: "core", soundTiles: [this.coreTile] });
    this.mark("Core " + this.downs);
  }
  closeCore(c) {
    const core = c.world.getNpc("core");
    if (core) this.core.hp = core.vitals.hp;
    c.despawnNpc("core");
    this.window = null;
    if (this.core.hp > 0) {
      this.phase = "rising";
      this.deadline = c.tick + 2; // OBS one or two ticks from despawn to reformation
      return;
    }
    this.phase = "defeated";
    cue(c, "kneeling", "collapse");
    cue(c, "dormant", "restore"); // OBS 9664 at final core defeat
    aura(c, "dormant", 2218, 120); // OBS 2218 with it, 120 cycles late
    this.defeatedAt = c.tick;
    this.pending = [];
    this.boundUntil = 0;
    // OBS the restoration message follows the killing hit on the Warden
    // 11755, which dies on that tick, by one tick in 9 of 12 raids and
    // on the same tick in 3. This core leaves on the killing tick.
    this.deadline = c.tick + 1;
  }
  // OBS each channel begins one tick before the next slam would: three
  // ticks after the last on the four-tick cycle (every recorded wave),
  // two on Insanity (4 of 4, one raid), six then five at Standard as its
  // slams quicken (4 of 4, one raid). A later crossing waits for the next
  // slam. A practice start before any slam begins at once.
  waveReady(c) {
    const n = c.world.getNpc("restored");
    if (!n || nextSiphonThreshold(n.vitals, this.waves) === null) return false;
    return this.lastSlamAt === null || c.tick - this.lastSlamAt === this.slamGap - 1;
  }
  beginWave(c, n) {
    // OBS 9682 and form 11764 precede 1447 and 2226 by two ticks
    // across 44 waves. Mirror the timing for Elidinis by inference.
    this.siphonAt = c.tick + 2;
    n.npcTypeId = ids[other(this.side)].channel;
    cue(c, "restored", "siphon");
    this.phase = "siphons";
    n.untargetable = true;
    n.overheadPrayers = ["melee", "range", "magic"]; // WIKI Energy Siphon
    const positions = layouts[this.waves++];
    this.returnAt = null;
    // OBS 1447 marks spawns four ticks before 11772 becomes available.
    this.spawnAt = this.siphonAt + 4;
    // OBS vaerric uPPI1QZxPR73oSvGR9_CAQ, solo Insanity: untouched waves of
    // 4 and 5 skulls burst 7 and 8 ticks after landing. The other speeds'
    // margin is inferred; none of their waves was missed.
    const count = positions.length;
    this.deadline = this.spawnAt + count + (this.interval === 3 ? 3 : 15);
    this.waveHistory.push({ wave: this.waves, total: positions.length, reversed: 0, result: "Channeling" });
    this.mark("Siphons " + this.waves);
  }
  launchWave(c) {
    const positions = layouts[this.waves - 1];
    // Inferred practice numbering. Choose the closer end once, before
    // landing, so the order stays stable as the player crosses the room.
    const player = c.world.getPlayer().position;
    this.reverseMarkers = distanceSquared(player, positions.at(-1)) < distanceSquared(player, positions[0]);
    if (this.waves === 2) {
      c.spawnNpc(this.phantom(0));
      this.spellAt = c.tick + 5;
    }
    if (this.waves === 3) {
      c.spawnNpc(this.phantom(1));
      this.bombAt = this.spellAt;
    }
    // OBS 0BroP9WsrWeD8xn5aRj1Lg and eight other clears. Relative to
    // 1447, Zebak starts at +8, +4, +5. Ba-Ba joins at +8 then +5.
    if (this.side === "west" && this.waves >= 2) {
      // On Insanity (one raid) they come sooner.
      const quick = this.interval === 3;
      this.spellAt = c.tick + (quick ? [7, 3, 1] : [8, 4, 5])[this.waves - 2];
      if (this.waves >= 3) this.bombAt = c.tick + (quick ? [7, 3] : [8, 5])[this.waves - 3];
    }
    siphon(c, positions, "launch");
    if (this.config.wardenHints) say(c, "restored", "Destroy the siphons!");
  }
  resumeFinal(n) {
    n.npcTypeId = ids[other(this.side)].final;
    n.untargetable = false;
    n.overheadPrayers = [];
    this.phase = "final";
  }
  finishWave(c, n) {
    if (c.tick < this.spawnAt) return;
    const record = this.waveHistory.at(-1);
    const positions = layouts[this.waves - 1];
    if (c.tick === this.spawnAt) {
      record.result = "Active";
      const player = c.world.getPlayer();
      const moved = displaceFromSkulls(player.position, positions);
      if (moved) c.teleportPlayer(moved, player.facing);
      this.activeSkulls = positions;
      effect(c, { wardenSound: "landing", soundTiles: positions });
      this.skulls = positions.map((p, i) => {
        const id = "skull-" + this.waves + "-" + i;
        const skull = actor(id, ids.skull, p, { size: 1, hp: 1 }); // WIKI solo
        skull.facing = skull.lockedFacing = 1024; // OBS all active 11772 face away from the Warden.
        c.spawnNpc(skull);
        return id;
      });
      return;
    }
    // OBS 11772 turns into untargetable 11773 one tick after a hit.
    // Keep reversed skulls visible until the entire set flies back. OBS
    // the last skull of a clear leaves as 11772 without turning (laie
    // 1aBHM8OC wave 1: dies at +124, gone at +125 unreversed).
    if (record.clearTicks != null) {
      this.returnAt = c.tick;
      siphon(c, positions, "clear");
      record.result = "Cleared";
      this.endWave(c);
      return;
    }
    for (const i of this.turning) {
      const id = "spent-" + this.waves + "-" + i;
      const spent = actor(id, ids.spent, positions[i], { size: 1, decor: true });
      // OBS 0BroP9WsrWeD8xn5aRj1Lg and eight other clears. 11773
      // starts one turn step past north, then rotates back to the boss.
      spent.facing = 1056;
      spent.actionFacing = 0;
      c.spawnNpc(spent);
    }
    this.turning = [];
    const previous = this.activeSkulls;
    this.activeSkulls = this.skulls
      .map((id) => c.world.getNpc(id))
      .filter((n) => n?.alive)
      .map((n) => [...n.position]);
    const remaining = this.activeSkulls.length;
    this.bursts = previous.filter((p) => !this.activeSkulls.some((q) => distanceSquared(p, q) === 0));
    record.reversed = positions.length - remaining;
    // OBS all 11 clears keep a single two-tick cadence across waves.
    // Both parities occur. Infer the initial offset from the encounter seed.
    if (c.tick < this.deadline && c.tick % 2 === (this.seed & 1)) siphon(c, positions, "pulse");
    if (remaining && c.tick < this.deadline) {
      this.turning = this.bursts.map((p) => positions.findIndex((q) => distanceSquared(p, q) === 0));
      return;
    }
    if (remaining) {
      this.bursts = previous;
      this.skipped++;
      shockwave(this, c, remaining);
      siphonShockwave(
        c,
        finalFloor.filter((p) => supported(p, this) && !previous.some((q) => distanceSquared(p, q) === 0)),
      );
      cue(c, "restored", "burst"); // OBS 9681
      record.result = "Shockwave";
      this.endWave(c);
      // OBS the Warden keeps its channel form for five more ticks (2 of 2).
      this.phase = "final";
      this.resumeAt = c.tick + 5;
    } else {
      // OBS all 44 waves launch 2226 one tick after the final hit.
      record.result = "Returning";
      record.clearTicks = c.tick - this.spawnAt;
    }
  }
  endWave(c) {
    for (const [i, id] of this.skulls.entries()) {
      const spent = "spent-" + this.waves + "-" + i;
      if (c.world.getNpc(id)) c.despawnNpc(id);
      if (c.world.getNpc(spent)) c.despawnNpc(spent);
    }
    this.skulls = [];
    this.activeSkulls = [];
    if (this.interval !== 3) this.slamIndex = 0; // WIKI Insanity resumes cycle
    // OBS the next slam comes ten ticks after 2226 returns at all three
    // recorded speeds, and nine after a shockwave (Insanity, 2 of 2).
    this.attackAt = c.tick + (this.returnAt !== null ? 10 : 9);
  }
  processPostTick(c) {
    // OBS nC5KYKvTjgglNMFMhjRfQQ and xxu3uGr2SMplZGVEySOUUw:
    // attacking phantoms vanish at +3, ruins at +22, backdrop at +25.
    // Alternate route mirrored by inference.
    if (this.outcome.phase === "resolving") {
      const elapsed = c.tick - this.outcome.decisiveTick;
      const remove = (id) => {
        if (c.world.getNpc(id)) c.despawnNpc(id);
      };
      // OBS 2229 runs on until the end, 21 or 22 ticks after the kill.
      if (elapsed < 22 && (c.tick - (this.backdropAt ?? 0)) % 2 === 0) aura(c, "phantom-enraged", 2229);
      if (elapsed === 3) for (const id of ["Zebak", "Ba-Ba", "Akkha", "Kephri"]) remove(id);
      if (elapsed === 22) {
        for (const id of this.outcome.completionActorIds) remove(id);
        cue(c, "phantom-enraged", "end");
        aura(c, "phantom-enraged", 2232, 30); // OBS with 9719
      }
      if (elapsed === 25) remove("phantom-enraged");
    }
    if (this.outcome.phase === "resolving" && c.tick >= this.outcome.completionTick)
      this.outcome = { ...this.outcome, phase: "victory" };
    if (this.outcome.phase !== "active") return [];
    // After player attacks, a ready weapon means this tick passed unused.
    // Count movement and switching, but exclude binds, skulls, transitions,
    // the two core landing ticks (OBS), and untargetable practice dummies.
    const targetId = { obelisk: "obelisk", shield: "shield", core: "core", final: "restored", enrage: "restored" }[
      this.phase
    ];
    const active = targetId && c.world.getNpc(targetId);
    if (
      active && !active.untargetable && c.tick >= this.boundUntil &&
      (targetId !== "core" || c.tick >= this.window.opensAt) && c.world.getPlayer().alive
    ) {
      const label = targetId === "core" ? "Core " + this.downs : combatPhase(this.phase);
      const previous = this.attackTime[label];
      const idle = active.alive && c.getPlayerWeaponState().cooldown === 0;
      // Replace entries so earlier replay snapshots keep their own totals.
      this.attackTime[label] = {
        ticks: (previous?.ticks ?? 0) + 1,
        idle: (previous?.idle ?? 0) + Number(idle),
      };
    }
    // Swap forms after the statue's second step. A newly spawned NPC
    // doesn't move on the tick it joins the world.
    if (this.phase === "waking" && c.tick >= this.deadline) {
      this.shieldPosition = [...c.world.getNpc(this.side).position];
      this.approaching = true;
      c.despawnNpc(this.side);
      this.startShield(c);
    }
    const npc = (id) => c.world.getNpc(id);
    // WIKI both P3 forms share the same drain floor. The obelisk can
    // lose 40 of its 100 base Defence, independent of raid level.
    const target = npc("restored") ?? npc("obelisk");
    if (target) {
      const levels = target.formulaStats.levels;
      levels.defence = Math.max(target.id === "restored" ? 120 : 60, levels.defence);
    }
    if (this.phase === "obelisk" && !npc("obelisk")?.alive && this.brokenAt === null) {
      // OBS the killing hit lands a tick before 11752 appears (4 of 4
      // raids that record it).
      this.brokenAt = c.tick;
      const diff = this.feed.east.blocks - this.feed.west.blocks;
      if (diff) this.side = diff > 0 ? "west" : "east";
      this.pending = this.pending.filter((h) => h.source.includes("charged shot") && h.due - c.tick <= 5); // WIKI ~3s
      for (const [side, line] of Object.entries(this.feed)) {
        for (const packet of line.packets) c.despawnNpc(packet.id);
        line.packets = [];
        line.dronesAt = null;
        const statue = c.world.getNpc(side);
        if (statue) statue.chargeBar = undefined;
      }
      // OBS 2196 shows on 22 tiles of the east trough, not its mouth, as
      // 11752 appears: 12 of 12 raids, every one with east blocked more,
      // so the blocked side is inferred. Damage unrecorded.
      const blocked = this.side === "west" ? "east" : "west";
      const tiles = trough(blocked).filter(([x, y]) => Math.abs(x - 32) > 2 || y !== 34);
      queue(this, c, 1, "Trough discharge", [12, 24], tiles);
    } else if (this.phase === "obelisk" && this.brokenAt !== null) {
      c.despawnNpc("obelisk");
      c.spawnNpc(this.pillar());
      this.phase = "waking";
      setArenaConfig(this.getArenaConfig());
      this.deadline = c.tick + 17; // OBS +2 to transform, then +14 to first step
    } else if (this.phase === "shield" && npc("shield") && !npc("shield").alive) this.openCore(c, npc("shield"));
    else if (this.phase === "core") {
      this.core.hp = npc("core")?.vitals.hp ?? 0;
      if (!this.core.hp) this.closeCore(c);
      else if (c.tick === this.window.closesAt - 1) {
        // OBS returning 2240 at +172 and +270. It reaches 11755
        // three ticks later, on the same tick as shield reformation.
        cue(c, "core", null, 2240, 3, npc("kneeling"));
      }
    }
    const n = npc("restored");
    if (!n?.alive) return [];
    if (this.phase === "siphons") this.finishWave(c, n);
    if (this.phase === "final") {
      if (this.waveEnd != null || this.resumeAt !== null || (this.returnAt !== null && c.tick < this.returnAt + 2)) return [];
      if (nextSiphonThreshold(n.vitals, this.waves) !== null) {
        if (this.waveReady(c)) this.beginWave(c, n);
      } else if (n.vitals.hp <= n.vitals.maxHp * 0.05) {
        // WIKI
        this.phase = "enrage";
        this.mark("Enrage");
        this.pending = this.pending.filter((h) => h.source !== "Floor slam");
        n.formulaStats.levels.defence = 180;
        healNpc(n, Math.floor(n.vitals.maxHp * 0.2), c.tickEvents);
        // OBS 9684 to 1446, at every recorded speed.
        this.lightningAt = c.tick + 5;
        this.collapseAt = this.lightningAt + 1; // OBS
        cue(c, "restored", "enrage");
        cue(c, "phantom", "enrage");
        aura(c, "phantom", 2231); // OBS with 9718
      }
    }
    return [];
  }
  onNpcDefeated(defeat, c, ownership) {
    if (defeat.npcId !== "restored" || ownership !== "encounter-owned") return;
    this.pending = [];
    this.strikes = [];
    effect(c, { wardenSound: "defeat" });
    // OBS five successive sections of Tumeken's destruction are animated
    // together to +21 or +22 and the figure behind is last seen at +24, in
    // all 12 recorded kills. Alternate route inferred.
    const sections = [];
    c.despawnNpc("restored");
    for (let i = 0; i < 5; i++) {
      const id = "ruin-" + i;
      sections.push(id);
      const part = actor(id, this.side === "west" ? 11765 : 11766, [30, 32 - 5 * i], { decor: true });
      part.facing = 1024;
      c.spawnNpc(part);
      cue(c, id, "break" + i);
    }
    this.outcome = {
      phase: "resolving",
      decisiveTick: defeat.tick,
      completionTick: defeat.tick + 25, // OBS Tumeken, inferred Elidinis
      primaryActorId: "restored",
      completionActorIds: sections,
    };
  }
  getSnapshot(ctx) {
    const timers = supplyTimers(ctx?.world?.getPlayer()?.activeEffects, ctx?.tick ?? this.tick);
    const packets = this.phase === "obelisk" ? Object.values(this.feed).flatMap((line) => line.packets) : [];
    return {
      kind,
      state: {
        tick: this.tick,
        ...(timers.length ? { infoboxes: timers } : {}),
        phase: this.phase,
        side: this.side,
        style: this.style,
        coreHp: this.core.hp,
        phaseTicks: { ...this.phaseTicks },
        attackTime: { ...this.attackTime },
        coreWindows: this.coreWindows.slice(),
        energy: packets.map((p) => p.tile),
        ...(this.phase === "obelisk"
          ? {
              plinths: { west: plinth(this, "west"), east: plinth(this, "east") },
              // OBS the drone objects show from four ticks before their strike
              // to four after it (all 23 recordings).
              droneStrikes: Object.fromEntries(
                Object.entries(this.feed)
                  .filter(([, line]) => line.dronesAt != null && this.tick <= line.dronesAt + 4)
                  .map(([side, line]) => [side, line.dronesAt]),
              ),
            }
          : {}),
        ...(packets.length ? { energyFrom: packets.map((p) => p.from) } : {}),
        ...(this.bursts.length ? { bursts: this.bursts } : {}),
        ...(this.arrivalAt !== null && this.tick <= this.arrivalAt + 2 ? { arrivalAt: this.arrivalAt } : {}),
        ...(this.outcome.decisiveTick != null ? { defeatAt: this.outcome.decisiveTick } : {}),
        coreTile: this.phase === "falling" ? this.coreTile : null,
        downs: this.downs,
        waves: this.waves,
        deadline: this.phase === "core" ? this.window.closesAt : this.deadline,
        edge: this.edge,
        fall: this.fall,
        siphonAt: this.siphonAt,
        spawnAt: this.spawnAt,
        returnAt: this.returnAt,
        skullTiles: this.siphonAt === null || this.tick < this.siphonAt ? [] : layouts[this.waves - 1],
        ...(this.config.wardenMarkers && this.phase === "siphons" && this.tick >= this.siphonAt &&
          this.reverseMarkers ? { reverseMarkers: true } : {}),
        waveHistory: this.waveHistory.map((record) => ({ ...record })),
        strikes: this.strikes,
        collapseAt: this.phase === "enrage" && this.edge > 37 ? this.collapseAt : null,
        warnings: this.pending.filter(
          (h) => h.tiles.length && (h.due <= this.tick + 3 || h.source.endsWith(" drones")),
        ),
        slam: this.pending.find((h) => h.source === "Floor slam")?.side ?? slams[this.slamIndex],
        incoming: this.pending.find(
          (h) => h.attackType !== "typeless" || h.bind || h.source.endsWith(" charged shot"),
        ),
        skipped: this.skipped,
        dodged: this.dodged,
        activeSkulls: this.activeSkulls,
        waveEnd: this.waveEnd ?? null,
        full: this.config.wardenStart === "obelisk",
        ...(this.outcome.phase === "victory" ? { won: true } : {}),
        config: this.config,
      },
      visuals: {},
    };
  }
}

const combatAchievements = {
  observe(state, facts) {
    Object.assign(facts, { full: state.full, downs: state.downs, side: state.side, options: state.config });
  },
  judges: roomJudges,
};
export const definition = {
  kind,
  factory: () => new WardensEncounter(),
  descriptor: {
    kind,
    displayName: "The Wardens",
    description: "Block the obelisk, break the shield and survive the restored Warden.",
    mapSquare,
    floorLevel: 0, // CACHE the platform and energy feeds are on the lower plane.
    playerStart,
    loadsMapLocs: true,
    collision: { mode: "custom" }, // CACHE
    loadouts,
    consumables: tombsSupplies,
    fightReport,
    combatAchievements,
    isWorkInProgress: true,
    victory: { title: "VICTORY", narrative: "THE WARDENS DEFEATED", accent: "gold" },
  },
  controls: { defaultMechanicsConfig: defaults, mechanicsToggles: toggles, debugActions: [] },
};
export const order = 90;
