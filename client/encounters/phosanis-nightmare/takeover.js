// Phosani's Nightmare read back from a game recording (engine/gameRecording.js) at one of its ticks, for a run that
// takes it over there (engine/recordingTakeover.js). encounter.js restores it (PhosanisNightmareEncounter.restore) and
// hands this module its numbers (`rules`), so that this one imports nothing of it.
//
// Every tick here is the run's: the recording's tick T is the run's tick 0, so a tick t of the recording is t - T.
// Tiles are the map square's (toLocal). The dream is an instance; an Outside recording gives its template's tiles.
//
// What the recording shows, and is read back (OBS, the lines of two Outside recordings of a kill, outside.wiki):
//   the dream       the countdown's messages ("... in 10 seconds!" 3 ticks after the player arrives) and her waking
//   her forms       each change of her NPC: her first form out of her sleep (9423), each weakened form as her shield
//                   fails, her blast form (9422), her desperation (11154) and her dying (9424)
//   her shield      the hitsplats on her while it is up (18, the player's and his thrall's; 400 a phase, every phase)
//   the totems      each totem's changes (dormant, ready, charged) and the charge it took (22, 46 at its most; a
//                   parasite's drain 25 takes it back)
//   her turns       each animation that is one (her attacks 8594 to 8596, her specials), and what each special left:
//                   the portals of her claws (graphic 1767), her flowers (the safe and berry objects), the lane of her
//                   surge (where she came back), her spores (the objects, and each as it bursts)
//   what outlasts   the messages of her curse, the spores' drowsiness and her parasite, as they begin and end
//   her minions     each husk, parasite and sleepwalker: where it rose, its hitsplats, its attacks, its end
//   her blasts      the totems' blast (17, 1,066) and her blast animation (8604)
//   her hitpoints   3,200 less her blasts', then 150 less the hits of her desperation
//
// The run is the encounter's own from the moment the fight began to that tick, replayed quietly (encounter.js): her
// phase as it began, each of her turns of it as the recording had them (a special's own choices too: the quadrant
// her flowers spared, the lane of her surge, the layout of her spores), her shield failing, the totems charged, her
// blast. Then what the recording shows is put over it: her shield, the totems, where she stands, the portals coming
// up, the spores left, the curse, the drowsiness, the parasite, her minions. Her choices from then on are the
// simulator's: which special next and when (the run counts the attacks since her last), where her minions rise.
//
// Where the game differs from the simulator (OBS (Outside): the two public kills, outside.wiki, 12/2026; not changed):
//   her specials come round her form's three in order (6 phases of 6, as the simulator has it), but after her
//   spores or her flowers (their claws running 30 ticks and more) the next comes after 0 or 1 attacks (7 of 7; the
//   simulator draws 1 to 5); after her claws her next special came straight away 5 times of 11 (the simulator puts
//   an attack between); twice 6 attacks came between two specials (the simulator's most is 5)
//   her curse wore off 5 ticks after her fifth turn (3 of 5) or as the totems' blast landed (1); once, after her spores,
//   the start of their claws counted as her fifth turn (the curse off 5 ticks after it)
//   her turns after each special (claws 9, curse, husks and parasite 6, surge 11, spores 42, flowers 45, a surge her
//   failing shield nulled 9) are the simulator's, every time
import { RecordingError, healHitsplatType } from "../../engine/gameRecording.js";

const npcOf = (who) => (who?.k === "npc" ? who : null);
const keyOf = ([x, y]) => x + "," + y;
const same = (a, b) => Boolean(a && b) && a[0] === b[0] && a[1] === b[1];

/** The kind a recording is a fight of: Phosani's Nightmare's once she has been in sight (the Nightmare's own fight is
 * in the same dream, with NPCs of its own). */
export function phosanisKindOf(observation, asked, rules) {
  const seen = Object.values(observation.npcHistory ?? {}).some((history) => rules.ids.boss.includes(history.id));
  return seen ? rules.kind : null;
}

// What the recording says of the fight up to `tick`, in one pass over its lines. Another NPC of hers is a fight of
// its own (OBS: a scene of the next kill). (tools/check-recording-takeover.mjs reads her turns with it too.)
export function readPhosaniFight(recording, tick, rules, toLocal) {
  const { ids, seqs } = rules;
  const local = (point) => toLocal({ x: point.x, y: point.y });
  const turnKinds = new Map(Object.entries(rules.turnSeqs).map(([kind, seq]) => [seq, kind]));
  const totemCorner = new Map();
  for (const [corner, list] of Object.entries(ids.totems)) list.forEach((id, stage) => totemCorner.set(id, { corner, stage }));
  let fight;
  const reset = (index) => {
    fight = {
      index,
      arrival: null, // the tick the player arrived in the dream (the countdown's first message, less its ticks)
      changes: [], // her NPC: { t, id }
      anims: [], // { t, a }: every animation of hers
      hits: [], // { t, amount, type }
      tiles: new Map(), // tick -> { tile, facing }: where she stood, and her orientation, after it
      dead: null,
      totems: new Map(), // corner -> { stages: [{ t, stage }], hits: [{ t, amount, type }] }
      claws: new Map(), // tick -> the tiles of a set of portals
      spores: [], // { t, tiles, bursts: Map(key -> tick) }
      flowers: [], // { t, safe: tiles }
      messages: [], // { t, text }
      minions: new Map(), // NPC index -> { id, born, tile, hits, anims, died, gone }
    };
  };
  reset(null);
  const me = new Map();
  const arrivedBy = (t, ticks) => {
    if (fight.arrival === null) fight.arrival = t - ticks;
  };
  for (const line of recording.lines) {
    if (line.t > tick) break;
    const t = line.t;
    const who = npcOf(line.who);
    const boss = who && ids.boss.includes(who.id);
    switch (line.e) {
      case "npc_spawn":
        if (boss) {
          // OBS: a scene's reload sends every NPC in sight again; the same index is the same fight.
          if (who.i === fight.index) break;
          const arrival = fight.index === null ? fight.arrival : null;
          reset(who.i);
          fight.arrival = arrival;
          fight.changes.push({ t, id: who.id });
          if (who.id === ids.asleep && !line.init) arrivedBy(t, 0);
        } else if (who && ids.minions.includes(who.id)) {
          const known = fight.minions.get(who.i);
          if (!known || known.gone !== null) {
            fight.minions.set(who.i, { id: who.id, born: line.init ? null : t, tile: local(line.tile ?? line), hits: [], anims: [], died: null, gone: null });
          }
        } else if (who && totemCorner.has(who.id)) {
          const { corner, stage } = totemCorner.get(who.id);
          const totem = (fight.totems.get(corner) ?? fight.totems.set(corner, { stages: [], hits: [] }).get(corner));
          if (totem.stages.at(-1)?.stage !== stage) totem.stages.push({ t, stage });
        }
        break;
      case "npc_changed":
        if (boss && who.i === fight.index) fight.changes.push({ t, id: who.id });
        else if (who && totemCorner.has(who.id)) {
          const { corner, stage } = totemCorner.get(who.id);
          const totem = (fight.totems.get(corner) ?? fight.totems.set(corner, { stages: [], hits: [] }).get(corner));
          totem.stages.push({ t, stage });
        }
        break;
      case "anim":
        if (boss && who.i === fight.index) {
          if (line.a >= 0) fight.anims.push({ t, a: line.a });
          if (line.a === seqs.wake) arrivedBy(t, rules.wakeTimes.awoken);
        } else if (who && fight.minions.has(who.i) && line.a >= 0) fight.minions.get(who.i).anims.push({ t, a: line.a });
        break;
      case "hit":
        if (boss && who.i === fight.index) fight.hits.push({ t, amount: line.amount, type: line.type });
        else if (who && totemCorner.has(who.id)) {
          const { corner } = totemCorner.get(who.id);
          (fight.totems.get(corner) ?? fight.totems.set(corner, { stages: [], hits: [] }).get(corner)).hits.push({ t, amount: line.amount, type: line.type });
        } else if (who && fight.minions.has(who.i)) fight.minions.get(who.i).hits.push({ t, amount: line.amount, type: line.type });
        break;
      case "death":
        if (boss && who.i === fight.index) fight.dead ??= t;
        else if (who && fight.minions.has(who.i)) fight.minions.get(who.i).died ??= t;
        break;
      case "npc_gone":
        if (who && fight.minions.has(who.i)) fight.minions.get(who.i).gone ??= t;
        break;
      case "gfx":
        if (line.id === rules.spots.claw) {
          const tiles = fight.claws.get(t) ?? fight.claws.set(t, []).get(t);
          tiles.push(local(line));
        }
        break;
      case "obj":
        if (line.id === rules.locs.spore) {
          const tile = local(line);
          let spores = fight.spores.at(-1);
          if (!spores || spores.t !== t) fight.spores.push((spores = { t, tiles: [], bursts: new Map() }));
          spores.tiles.push(tile);
        } else if (line.id === rules.locs.flowerSafe) {
          const tile = local(line);
          let flowers = fight.flowers.at(-1);
          if (!flowers || flowers.t !== t) fight.flowers.push((flowers = { t, safe: [] }));
          flowers.safe.push(tile);
        }
        break;
      case "obj_anim":
        if (line.id === rules.locs.sporeArmed && line.anim === seqs.sporeBurst) {
          const spores = fight.spores.at(-1);
          const key = keyOf(local(line));
          if (spores && !spores.bursts.has(key)) spores.bursts.set(key, t);
        }
        break;
      case "chat":
        if (line.type === "GAMEMESSAGE" && typeof line.text === "string") {
          fight.messages.push({ t, text: line.text });
          if (line.text.includes(rules.messages.tenSeconds)) arrivedBy(t, rules.wakeTimes.tenSeconds);
          else if (line.text.includes(rules.messages.fiveSeconds)) arrivedBy(t, rules.wakeTimes.fiveSeconds);
        }
        break;
      case "tick":
        if (line.me?.tile) me.set(t, toLocal(line.me.tile));
        for (const npc of line.npcs ?? []) {
          if (npc.who?.i === fight.index && npc.tile) fight.tiles.set(t, { tile: toLocal(npc.tile), facing: npc.o ?? 0 });
          else if (fight.minions.has(npc.who?.i) && npc.tile) fight.minions.get(npc.who.i).tile = toLocal(npc.tile);
        }
        break;
    }
  }
  // Her first form, out of her sleep 27 ticks after the player arrived.
  const woke = fight.changes.find((change, n) => n > 0 && fight.changes[n - 1].id === ids.asleep);
  if (woke) arrivedBy(woke.t, rules.wakeTimes.form);
  fight.me = me;
  fight.turnKindOf = (a) => turnKinds.get(a) ?? null;
  return fight;
}

// Which of her forms she is in, and what that form is: her shield up, the totems, her blast form, her desperation.
function stageOf(id, ids) {
  if (id === ids.asleep) return "asleep";
  if (ids.forms.includes(id)) return "shield";
  if (Object.values(ids.weakened).includes(id)) return "totems";
  if (id === ids.blast) return "blast";
  if (id === ids.desperation) return "desperate";
  return "dead";
}
const formOf = (id, ids) => (ids.forms.includes(id) ? id : Number(Object.keys(ids.weakened).find((form) => ids.weakened[form] === id)) || null);

export function readPhosaniTakeover(observation, { toLocal, recording }, rules) {
  const T = observation.tick;
  const { ids } = rules;
  const fight = readPhosaniFight(recording, T, rules, toLocal);
  const notes = [];
  const rel = (t) => (t === null || t === undefined ? null : t - T);
  if (fight.index === null) {
    // In the dream before she is in sight: the run's fight from its start.
    notes.push("fight-not-begun");
    return { at: T, notes, takeover: { begun: false } };
  }
  const id = fight.changes.at(-1).id;
  const stageNow = stageOf(id, ids);
  if (fight.dead !== null || stageNow === "dead") throw new RecordingError("boss-dead", { tick: T });

  // Her forms: her first out of her sleep, and the two after it round their cycle.
  const formChanges = fight.changes.filter((change) => ids.forms.includes(change.id));
  const first = formChanges[0] ?? null;
  const firstWoke = first && fight.changes[fight.changes.indexOf(first) - 1]?.id === ids.asleep;
  let forms = null;
  if (first) {
    const start = ids.forms.indexOf(first.id);
    // The phase her first form seen is: her first where she woke into it, else counted back by the blasts seen.
    const blastsBefore = firstWoke ? 0 : fight.changes.filter((change) => change.id === ids.blast && change.t < first.t).length + 1;
    if (!firstWoke) notes.push("phase-guessed");
    forms = [0, 1, 2].map((n) => ids.forms[(start - blastsBefore + n + 3 * ids.forms.length) % ids.forms.length]);
  } else if (stageNow !== "asleep") {
    // Seen only weakened, or later: her form now names the cycle where it can.
    const form = formOf(id, ids);
    if (form) forms = [0, 1, 2].map((n) => ids.forms[(ids.forms.indexOf(form) + n) % ids.forms.length]);
    notes.push("phase-guessed");
  }

  const blasts = fight.hits.filter((hit) => hit.type === rules.hits.blast && hit.amount > 0);
  const lastChangeTo = (test) => [...fight.changes].reverse().find((change) => test(change.id)) ?? null;
  const takeover = {
    begun: true,
    arrivedAt: rel(fight.arrival),
    forms,
    phase: 1,
    stage: stageNow,
    phaseAt: null, // the tick her form of this phase came
    brokeAt: null, // her shield failed
    chargedAt: null, // the last totem charged
    blastAt: null, // her blast animation (the sleepwalkers' end)
    desperateAt: null,
    hp: rules.hitpoints,
    shield: rules.shieldMax,
    totems: rules.corners.map(() => ({ charge: 0, charged: false })),
    boss: { tile: fight.tiles.get(T)?.tile ?? null, facing: fight.tiles.get(T)?.facing ?? 0, npcTypeId: id },
    turns: [],
    order: { last: null, attacksSince: 0, afterSpecial: false },
    clawSets: [],
    sporeTiles: null,
    drowsySince: null,
    cursedSince: null,
    infection: null,
    husks: [],
    parasites: [],
    walkers: [],
  };
  if (!takeover.boss.tile) throw new RecordingError("boss-not-in-sight", { tick: T });
  if (stageNow === "asleep") return { notes, takeover };

  // Her phase: the form she is in, or was in before her blast form; her desperation is her third's end.
  const desperate = stageNow === "desperate" ? lastChangeTo((each) => each === ids.desperation) : null;
  const formChange = lastChangeTo((each) => ids.forms.includes(each));
  const form = stageNow === "desperate" ? forms?.[2] ?? null : formOf(lastChangeTo((each) => formOf(each, ids) !== null)?.id, ids);
  takeover.phase = stageNow === "desperate" ? rules.phases : forms && form ? forms.indexOf(form) + 1 : 1;
  if (takeover.phase < 1) takeover.phase = 1;
  if (desperate) takeover.desperateAt = rel(desperate.t);
  const phaseStart = desperate ? desperate.t : formChange?.t ?? recording.firstTick;
  if (!formChange && !desperate) notes.push("phase-begun-before-recording");
  else if (!desperate) takeover.phaseAt = rel(formChange.t);

  // Her hitpoints: 3,200 less each blast of the totems (the last leaves her 1), then her desperation's 150 less what
  // was dealt in it.
  if (desperate) {
    const dealt = fight.hits.filter((hit) => hit.t >= desperate.t && hit.type !== healHitsplatType && hit.type !== rules.hits.blast).reduce((sum, hit) => sum + hit.amount, 0);
    takeover.hp = Math.max(1, rules.desperationHp - dealt);
  } else {
    takeover.hp = blasts.length >= rules.phases ? 1 : rules.hitpoints - rules.blastShare * blasts.length;
  }

  // Her shield: 400 less what was dealt on it this phase, a heal on it put back; where it reached nothing, it failed
  // then (OBS: her weakened form a tick later 4 times of 6, the same tick twice).
  if (!desperate) {
    let shield = rules.shieldMax;
    for (const hit of fight.hits) {
      if (hit.t < phaseStart || hit.type === rules.hits.blast) continue;
      if (takeover.brokeAt !== null) break;
      shield += hit.type === healHitsplatType ? hit.amount : -hit.amount;
      shield = Math.min(rules.shieldMax, shield);
      if (shield <= 0) takeover.brokeAt = rel(hit.t);
    }
    const weakened = fight.changes.find((change) => change.t >= phaseStart && Object.values(ids.weakened).includes(change.id));
    if (weakened && (takeover.brokeAt === null || weakened.t < takeover.brokeAt + T)) takeover.brokeAt = rel(weakened.t);
    takeover.shield = takeover.brokeAt !== null ? 0 : Math.max(0, shield);
    if (stageNow === "shield" && takeover.brokeAt !== null) takeover.stage = "totems";
  }

  // The totems: each one's charge since her shield failed (a drain takes it back), and whether it is charged; all four
  // charged, the blast is on its way (it puts them to sleep 3 ticks on).
  if (takeover.brokeAt !== null && !desperate) {
    const woke = takeover.brokeAt + T;
    const chargedTicks = [];
    rules.corners.forEach((corner, index) => {
      const totem = fight.totems.get(corner);
      if (!totem) return;
      let charge = 0;
      let full = null;
      for (const hit of totem.hits) {
        if (hit.t < woke) continue;
        charge += hit.type === rules.hits.drain ? -hit.amount : hit.amount;
        charge = Math.max(0, Math.min(rules.totemCharge, charge));
        if (charge >= rules.totemCharge) full ??= hit.t;
      }
      const stages = totem.stages.filter((each) => each.t >= woke);
      const chargedAt = stages.find((each) => each.stage === 2)?.t ?? full;
      const now = stages.at(-1)?.stage ?? 1;
      if (chargedAt !== null) chargedTicks.push(chargedAt);
      takeover.totems[index] = now === 0 ? { charge: 0, charged: false } : { charge: chargedAt !== null ? rules.totemCharge : charge, charged: chargedAt !== null };
    });
    if (chargedTicks.length === rules.corners.length) {
      takeover.chargedAt = rel(Math.max(...chargedTicks));
      if (takeover.stage === "totems") takeover.stage = "blast";
    }
    if (stageNow === "blast" && takeover.chargedAt === null) {
      // Her blast form with the totems seen charged no longer (a recording begun late): its tick less the blast's.
      const blastForm = lastChangeTo((each) => each === ids.blast);
      takeover.chargedAt = rel(blastForm.t - rules.totemBlast.blastForm);
      notes.push("totems-not-seen");
    }
  }
  if (takeover.stage === "blast") {
    const blast = fight.anims.find((anim) => anim.a === rules.seqs.blast && anim.t >= takeover.chargedAt + T);
    if (blast) takeover.blastAt = rel(blast.t);
  }

  // Her turns this phase, in order, with what each special chose; in her desperation they are her claws' alone.
  const until = takeover.chargedAt !== null ? takeover.chargedAt + T : T;
  let attacksSince = 0;
  for (const { t, a } of fight.anims) {
    if (t < phaseStart || t > until || desperate) continue;
    const kind = fight.turnKindOf(a);
    if (!kind) continue;
    if (kind === "leave" && takeover.chargedAt !== null && t >= takeover.chargedAt + T) continue; // the blast's own
    const turn = { t: rel(t), kind };
    if (kind === "melee") turn.target = fight.me.get(t - 1) ?? fight.me.get(t) ?? null;
    if (kind === "spores") {
      const planted = fight.spores.find((spores) => spores.t === t + rules.sporePlantedTicks);
      const layout = planted ? rules.sporeLayouts.findIndex((tiles) => tiles.length === planted.tiles.length && tiles.every((tile) => planted.tiles.some((each) => same(each, tile)))) : -1;
      if (layout >= 0) turn.layout = layout;
    }
    if (kind === "leave") {
      // Her flowers bring her back to the middle; her surge to one end of a lane, and she crosses it.
      // A tile off the lane's end counts: her shield failing as she lands there frees her to walk that tick (OBS (Outside): once
      // in two kills, a tile from the end of a lane; the ends are 3 tiles and more apart, 7 and more from the middle).
      const back = fight.tiles.get(t + rules.leaveTicks)?.tile;
      const near = (end) => Boolean(back) && Math.max(Math.abs(end[0] - back[0]), Math.abs(end[1] - back[1])) <= 1;
      const lane = back ? rules.surgeLanes.find(([from, to]) => near(from) || near(to)) : null;
      if (fight.anims.some((anim) => anim.a === rules.seqs.flowers && anim.t > t && anim.t <= t + rules.flowerSegmentTicks) || same(back, rules.bossStart)) {
        turn.kind = "flowers";
        const planted = fight.flowers.find((flowers) => flowers.t > t && flowers.t <= t + rules.flowerPlantedTicks);
        if (planted) turn.safe = quadrantOf(planted.safe, rules.flowerCross);
      } else if (lane || fight.anims.some((anim) => anim.a === rules.seqs.surge && anim.t > t && anim.t <= t + rules.surgeCrossTicks)) {
        turn.kind = "surge";
        if (lane) turn.way = near(lane[0]) ? [lane[0], lane[1]] : [lane[1], lane[0]];
      } else {
        // Not yet told apart: her form's one of the two, where it has one.
        const either = ["flowers", "surge"].filter((name) => rules.formSpecials[form]?.includes(name));
        if (either.length === 1) turn.kind = either[0];
      }
    }
    takeover.turns.push(turn);
    if (rules.styles.includes(turn.kind)) attacksSince++;
    else {
      attacksSince = 0;
      takeover.order.afterSpecial = true;
      if (rules.formSpecials[form]?.includes(turn.kind)) takeover.order.last = turn.kind;
    }
  }
  takeover.order.attacksSince = attacksSince;
  const lastTurn = takeover.turns.at(-1);
  if (lastTurn?.kind === "leave") notes.push("special-guessed");

  // The portals coming up: each set's tiles, 4 ticks after it opened.
  for (const [t, tiles] of fight.claws) {
    if (t + rules.clawHitTicks > T) takeover.clawSets.push({ at: rel(t + rules.clawHitTicks), tiles: tiles.map((tile) => [...tile]) });
  }
  // The spores still there: those planted last, but those burst.
  const spores = fight.spores.at(-1);
  if (spores && spores.t >= phaseStart - rules.sporeEndTicks) {
    takeover.sporeTiles = spores.tiles.filter((tile) => !spores.bursts.has(keyOf(tile))).map((tile) => [...tile]);
  }

  // What outlasts her turn: the messages that say so.
  const lastOf = (texts) => [...fight.messages].reverse().find(({ text }) => texts.some((each) => text.includes(each))) ?? null;
  const drowsy = lastOf([rules.messages.infected, rules.messages.reinfected, rules.messages.worn]);
  if (drowsy && !drowsy.text.includes(rules.messages.worn) && drowsy.t + rules.drowsyTicks > T) takeover.drowsySince = rel(drowsy.t);
  const curse = lastOf([rules.messages.cursed, rules.messages.uncursed]);
  if (curse && curse.text.includes(rules.messages.cursed)) takeover.cursedSince = rel(curse.t);
  const infection = lastOf([rules.messages.impregnated]);
  if (infection) {
    const burst = [...fight.minions.values()].some((minion) => ids.parasites.includes(minion.id) && minion.born !== null && minion.born >= infection.t);
    const weak = fight.messages.some(({ t, text }) => t >= infection.t && text.includes(rules.messages.weakened));
    if (!burst) takeover.infection = { since: rel(infection.t), weak };
  }

  // Her minions out now: husks and parasites alive, and the sleepwalkers of her blast form or her desperation, those
  // gone too (they count to her blast, and one taken in still hits the player).
  const walkersFrom = desperate ? desperate.t : takeover.stage === "blast" ? takeover.chargedAt + T : null;
  for (const minion of fight.minions.values()) {
    const dealt = minion.hits.filter((hit) => hit.type !== healHitsplatType).reduce((sum, hit) => sum + hit.amount, 0);
    const lastAnim = (seqList) => [...minion.anims].reverse().find((anim) => seqList.includes(anim.a)) ?? null;
    if (ids.sleepwalkers.includes(minion.id)) {
      if (walkersFrom === null || minion.born === null || minion.born < walkersFrom) continue;
      const absorbed = minion.anims.find((anim) => anim.a === rules.seqs.walkerAbsorb) ?? null;
      takeover.walkers.push({
        tile: minion.tile, risenAt: rel(minion.born), died: rel(minion.died), absorbedAt: rel(absorbed?.t), gone: rel(minion.gone), desperate: Boolean(desperate),
      });
      continue;
    }
    if (minion.gone !== null || minion.died !== null) continue;
    if (minion.id === ids.husks.magic || minion.id === ids.husks.range) {
      const style = minion.id === ids.husks.magic ? "magic" : "range";
      takeover.husks.push({ style, tile: minion.tile, dealt, risenAt: rel(minion.born ?? T), lastAttack: rel(lastAnim([rules.seqs.huskMagic, rules.seqs.huskRange])?.t) });
    } else if (ids.parasites.includes(minion.id)) {
      const act = lastAnim([rules.seqs.parasiteCast, rules.seqs.parasiteRange]);
      // It shoots ranged first, then magic and ranged by turns (its heals and drains between, not told apart here).
      const ranged = minion.anims.filter((anim) => anim.a === rules.seqs.parasiteRange).length;
      const cast = minion.anims.filter((anim) => anim.a === rules.seqs.parasiteCast).length;
      takeover.parasites.push({ weak: minion.id === ids.parasiteWeak, tile: minion.tile, dealt, born: rel(minion.born ?? T), lastAct: rel(act?.t), ranged: ranged <= cast });
    }
  }
  return { notes, takeover };
}

// The quadrant her flowers spared: the one between the two lines of white flowers.
function quadrantOf(safeTiles, [cx, cy]) {
  const north = safeTiles.some(([, y]) => y > cy);
  const east = safeTiles.some(([x]) => x > cx);
  return (north ? "n" : "s") + (east ? "e" : "w");
}
