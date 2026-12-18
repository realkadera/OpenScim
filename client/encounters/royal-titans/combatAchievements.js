// The Royal Titans' own judges of their combat achievements (the descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Their 11 tasks are the wiki's (client/combatAchievements/tasks.js); the two
// kill counts, the speed task and the 15 kills in a row are judged by the shared judges, the other seven here.
// - Perfect Royal Titans: no damage from a stomp or an elemental's hit ("Melee attacks"), an elemental's explosion, a
//   wall forming under the player ("Icicle or fire spawn damage") or an Elemental Blast ("pulse attacks"); a titan's
//   landing on the player is counted with them (inferred). The hits are told apart by the names encounter.js gives
//   them.
// - One by one: no attack on either titan while the other, attacked before, still lives. inferred: the titan killed
//   second may be attacked once the first is dead, and only then.
// - Elemental Company: no attack of the player's on an elemental. inferred: a spell that strikes the elementals beside
//   its target is an attack on those too, but its target was one already.
// - I need room: no wall went on its own (the snapshot's `wallsFaded`). A wall taken by a wall of the other element,
//   or by a titan landing on its row, did not "dissipate naturally" (inferred).
// - No time to pray: the player's prayer points never went down (the run's `prayerLost`).
// - Let them fight: ten elementals killed by the titans' walls forming on them (the snapshot's
//   `elementalsKilledByWalls`), the one way the titans kill them here.
// - It takes too long: both titans dead between the charge of one Elemental Blast and its last burst (inferred: the
//   "charging phase" lasts until the blast is over).
import { unless } from "../../combatAchievements/judges.js";

// The titans' ids and their hits' names, as encounter.js gives them; not imported, as encounter.js imports this.
const titans = ["branda", "eldric"];
const avoidableSources = ["Branda the Fire Queen", "Eldric the Ice King", "Fire elemental", "Ice elemental", "Fire", "Icicles", "Elemental Blast"];
const elementalsToKill = 10; // WIKI

const avoidable = (run) => avoidableSources.some((source) => (run.hits[source]?.damaged ?? 0) > 0);

export const royalTitansCombatAchievements = {
  observe(state, facts, { events, engine }) {
    const tick = engine.getState().currentTick;
    const npcs = engine.worldState?.getNpcs?.() ?? [];
    const alive = Object.fromEntries(titans.map((id) => [id, npcs.find((npc) => npc.id === id)?.alive === true]));
    facts.attacked ??= {};
    for (const event of events) {
      if (event.type !== "attack_started" || event.sourceId !== "player") continue;
      if (String(event.targetId).includes("-elemental-")) facts.attackedElemental = true;
      if (!titans.includes(event.targetId)) continue;
      const other = titans.find((id) => id !== event.targetId);
      if (facts.attacked[other] && alive[other]) facts.attackedBoth = true;
      facts.attacked[event.targetId] = true;
    }
    facts.wallsFaded = state.wallsFaded ?? 0;
    facts.elementalsKilledByWalls = state.elementalsKilledByWalls ?? 0;
    // The blast being charged or released as each titan dies.
    facts.diedIn ??= {};
    for (const id of titans) {
      if (alive[id] || id in facts.diedIn || !npcs.some((npc) => npc.id === id)) continue;
      const blast = state.blast;
      facts.diedIn[id] = blast && tick <= blast.hitsAt[blast.hitsAt.length - 1] ? blast.chargedAt : null;
    }
  },
  judges: {
    "Perfect Royal Titans": unless(avoidable, "You took avoidable damage."),
    "One by one": unless((run) => Boolean(run.facts.attackedBoth), "You attacked both titans while both lived."),
    "Elemental Company": unless((run) => Boolean(run.facts.attackedElemental), "You attacked an elemental."),
    "I need room": unless((run) => (run.facts.wallsFaded ?? 0) > 0, "A wall went on its own."),
    "No time to pray": unless((run) => run.prayerLost, "You lost prayer points."),
    "Let them fight": {
      check: (run) => (run.facts.elementalsKilledByWalls ?? 0) >= elementalsToKill,
    },
    "It takes too long": {
      check: (run) => {
        const { branda, eldric } = run.facts.diedIn ?? {};
        return branda !== null && branda !== undefined && branda === eldric;
      },
    },
  },
};
