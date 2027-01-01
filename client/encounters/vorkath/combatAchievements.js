// Vorkath's own judges of her combat achievements (her descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Her 11 tasks are the wiki's (client/combatAchievements/tasks.js); the kill
// counts, the speed tasks and Extended Encounter are judged by the shared judges (client/combatAchievements/
// judges.js), the other six here. How each is judged:
// - her special attacks are the acid (its rapid fire, "Rapid fire", and its pools, "Acid") and the zombified spawn
//   (its explosion, "Zombified spawn"), as encounter.js names their hits; the fireball is one of her standard
//   attacks (WIKI: Vorkath/Strategies). Any hit of a special fails Dodging the Dragon, whatever it dealt (WIKI:
//   Dodging the Dragon: "regardless of the amount of damage it deals");
// - The Walk is judged per acid special: 12 of the player's attacks on her while it lasts, any attack, whether it
//   hits or not, and no hit of its rapid fire or pools (WIKI: The Walk). inferred: the game completes it as the
//   special ends; here it is completed with the kill, as every task is;
// - Zombie Destroyer: a spawn killed by the player's hits (its 38 hitpoints dealt: TABLE, WIKI) with no Crumble
//   Undead cast at it. inferred: as The Walk, completed with the kill;
// - "only your fists": every attack of the player's without a weapon or a spell; "melee weapons only": every attack a
//   melee one, fists among them (WIKI, both tasks' Strategy: each "can be completed simultaneously along with" the
//   other). Both need such an attack at least. Crumble Undead cast at the spawn fails neither, with no magic or
//   ranged weapon in hand (WIKI, Stick 'em With the Pointy End: "just use the Crumble Undead spell on it without a
//   magic weapon equipped"; The Fremennik Way: it "must be manually cast on the spawn - equipping a slayer staff or
//   casting a spell on Vorkath himself will fail"). inferred: for the melee task, the weapon in hand at that cast
//   is a melee one if the fight has a melee attack made with it, or it is none;
// - a ring's recoil fails The Fremennik Way (WIKI, its Strategy: "Recoil damage will fail the achievement", a ring of
//   suffering's "recoil effect must be toggled off"). She is immune to recoil (TABLE, WIKI: Category:Monsters immune
//   to recoil), so no hit of it lands here. inferred: the ring recoils, and the task fails, when a hit damages the
//   player with a ring of recoil or a charged ring of suffering on. Not a pulse of poison or venom, which nobody
//   deals and no ring answers (inferred, as the engine's own recoil: CombatSystem.applyDamage, an attacker's hits
//   only). The engine tells a pulse by the hitsplat it shows straight after the hit ("poison", "venom");
// - "without losing any prayer points": the player's prayer points never went down (WIKI: Faithless Encounter: a
//   flick that drains none keeps it).
import { hitsFrom, unless, inARowUnless } from "../../combatAchievements/judges.js";

// Her actors' ids, as encounter.js gives them (bossActorId, spawnActorId); not imported, as encounter.js imports this.
const bossActorId = "vorkath";
const spawnActorId = "vorkath-spawn";

const theWalkAttacks = 12; // WIKI: The Walk
const spawnHitpoints = 38; // TABLE, WIKI (Zombified Spawn)
const acidHits = (run) => hitsFrom(run, "Rapid fire") + hitsFrom(run, "Acid");
const specialHits = (run) => acidHits(run) + hitsFrom(run, "Zombified spawn");

// TABLE, WIKI: the ring of recoil and the charged rings of suffering, whose recoil is on (CombatSystem.js has the same).
const recoilRings = new Set([2550, 20655, 20657, 25248, 26762]);
// The hitsplat the engine shows straight after a pulse's hit (SimulationEngine.applyDirectDamageToPlayer).
const isDamageOverTime = (next) => next?.type === "hitsplat_spawned" && next.targetId === "player" && (next.hitsplatType === "poison" || next.hitsplatType === "venom");
const meleeOnly = (facts) => (facts.meleeWeapons ?? []).length > 0 && !facts.notMelee;
const notFists = (facts) => Boolean(facts.notFists) || (facts.crumbleWeapons ?? []).some((weapon) => weapon !== "none");

export const vorkathCombatAchievements = {
  observe(state, facts, { events, run, engine }) {
    // The Fremennik Way: a recoil ring on as a hit damages the player, a pulse of poison or venom apart.
    if (recoilRings.has(engine?.player?.()?.equipment?.ring) && events.some((event, index) => event.type === "hit_applied" && event.targetId === "player" && event.damage > 0 && !isDamageOverTime(events[index + 1]))) facts.recoiled = true;
    // The two weapon tasks: the player's attacks, Crumble Undead at the spawn apart (the weapon in hand at it kept).
    for (const event of events) {
      if (event.type !== "attack_started" || event.sourceId !== "player") continue;
      const weapon = event.weaponId ?? "none";
      if (event.spellId === "Crumble Undead" && event.targetId === spawnActorId) {
        facts.crumbleWeapons = [...new Set([...(facts.crumbleWeapons ?? []), weapon])];
        continue;
      }
      if (event.style === "melee" && !event.spellId) facts.meleeWeapons = [...new Set([...(facts.meleeWeapons ?? []), weapon])];
      else facts.notMelee = true;
      if (weapon === "none" && !event.spellId) facts.fists = true;
      else facts.notFists = true;
    }
    // The Walk: the acid special now running, its attacks and the hits of it so far.
    if (state.phase === "acid") {
      facts.acid ??= { attacks: 0, hitsBefore: acidHits(run) };
      for (const event of events) if (event.type === "attack_started" && event.sourceId === "player" && event.targetId === bossActorId) facts.acid.attacks++;
      if (acidHits(run) > facts.acid.hitsBefore) facts.acid.hit = true;
    } else if (facts.acid) {
      if (facts.acid.attacks >= theWalkAttacks && !facts.acid.hit && acidHits(run) === facts.acid.hitsBefore) facts.walked = true;
      facts.acid = null;
    }
    // Zombie Destroyer: the spawn now up, the damage dealt to it and whether Crumble Undead was cast at it.
    // The hit that kills it lands on the tick its death is flushed (encounter.js, onNpcDefeated), when the snapshot
    // has it gone already: the tick's hits on it are counted before it is let go.
    const spawnHit = events.some((event) => event.type === "hit_applied" && event.targetId === spawnActorId);
    if (state.spawnAlive || spawnHit) facts.spawn ??= { damage: 0, crumbled: false };
    if (facts.spawn) {
      for (const event of events) {
        if (event.type === "hit_applied" && event.targetId === spawnActorId) facts.spawn.damage += event.damage ?? 0;
        if (event.type === "attack_started" && event.sourceId === "player" && event.targetId === spawnActorId && event.spellId === "Crumble Undead") facts.spawn.crumbled = true;
      }
      if (facts.spawn.damage >= spawnHitpoints && !facts.spawn.crumbled) facts.zombieDestroyed = true;
      if (!state.spawnAlive) facts.spawn = null;
    }
  },
  judges: {
    "The Walk": { check: (run) => Boolean(run.facts.walked) },
    "Zombie Destroyer": { check: (run) => Boolean(run.facts.zombieDestroyed) },
    "Dodging the Dragon": inARowUnless(5, (run) => specialHits(run) > 0, "You were hit by a special attack."),
    "Stick 'em With the Pointy End": {
      check: (run) => meleeOnly(run.facts) && (run.facts.crumbleWeapons ?? []).every((weapon) => weapon === "none" || run.facts.meleeWeapons.includes(weapon)),
      failed: (run) => Boolean(run.facts.notMelee) && "You attacked with a weapon other than a melee one.",
    },
    "The Fremennik Way": {
      check: (run) => Boolean(run.facts.fists) && !notFists(run.facts) && !run.facts.recoiled,
      failed: (run) => (notFists(run.facts) && "You attacked with something other than your fists.") || (Boolean(run.facts.recoiled) && "Your ring recoiled."),
    },
    "Faithless Encounter": unless((run) => run.prayerLost, "You lost prayer points."),
  },
};
