export const cyclesPerTick = 30;
// OBS (20261125-160410-Tombs-of-Amascut.jsonl.gz, path level 0, all 77 spits, e.g. ticks 112-120, 229-237 and 618-626): the
// pot leaves the tile 7 east and 4 north of his south-west tile 60 cycles after the animation starts, 200 high,
// rises on slope 30 to 700 above the tile 15 east, bursts there at 120 cycles (the graphic at 750) and comes
// down on slope 127 to 90 on the player at 210 cycles. The hitsplat is 8 ticks after the animation starts.
// OBS (18 public recordings of raids with one to three players, path levels 0-4): he does so at
// every path level; from path level 4 the pot bursts at 90 cycles, lands at 150 and hits 6 ticks after it starts.
const standardSpit = {
  clipId: "standardSpit", releaseFrame: 66,
  release: 60, split: 120, arrival: 210, impactTicks: 8,
  mouth: {x: 7.5, y: 4.5, height: 200},
  burstHeight: 700, burstGraphicHeight: 750, endHeight: 90, slopes: [30, 127],
  enragedProjectiles: false,
};
const fastSpit = {...standardSpit, clipId: "fastSpit", split: 90, arrival: 150, impactTicks: 6};
// OBS (20261125-160410-Tombs-of-Amascut.jsonl.gz, the 22 enraged spits of ticks 618-705, path level 0; the same at path level 1):
// enraged he spits with the same animation (9624, tail 9625), the same pots (2176, 2178) and the same flight as before.
const standardEnragedSpit = {...standardSpit, clipId: "standardEnragedSpit"};
// OBS (the same recordings, his enraged spits at path levels 2-4): from path level 2 he has an animation (9626) and pots
// (2177, 2179) of their own, and the pot leaves at 30 cycles. It bursts and lands when the ordinary one does.
const quickRelease = {clipId: "fastEnragedSpit", releaseFrame: 32, release: 30, enragedProjectiles: true};
const quickEnragedSpit = {...standardSpit, ...quickRelease};
const fastEnragedSpit = {...fastSpit, ...quickRelease};
export function spitClips(normalSequence, enragedSequence) {
  const clip = (seqId, timing) => ({seqId, releaseFrame: timing.releaseFrame, releaseCycle: timing.release});
  return {
    standardSpit: clip(normalSequence, standardSpit),
    fastSpit: clip(normalSequence, fastSpit),
    standardEnragedSpit: clip(normalSequence, standardEnragedSpit),
    fastEnragedSpit: clip(enragedSequence, fastEnragedSpit),
  };
}
export function spitTiming(path, enraged = false) {
  if (path >= 4) return enraged ? fastEnragedSpit : fastSpit;
  if (!enraged) return standardSpit;
  return path >= 2 ? quickEnragedSpit : standardEnragedSpit;
}

// OBS (20261125-160410-Tombs-of-Amascut.jsonl.gz, the specials that start on ticks 299 and 543): the spit is animated one tick
// after the special starts and the vomit is heard then; the rocks, jugs and acid leave his mouth a tick later
// and all land together, 6 ticks after the start. A blood spell cast as the special starts puts the sound,
// the flight and the landing one tick later (the specials of ticks 147, 360 and 419: `delayedByBlood`).
export const specialThrow = { animation: 30, sound: 30, release: 60, acidLandingTick: 6, solidLandingTick: 6, delayedByBlood: 1 };
// OBS (20261125-160410-Tombs-of-Amascut.jsonl.gz, every throw, e.g. tick 150): thrown from 250 high to the ground on slope 35.
export const specialThrowArc = { startHeight: 250, endHeight: 0, slope: 35 };

// OBS (20261125-160410-Tombs-of-Amascut.jsonl.gz, the roars of ticks 394 and 572, their specials starting on 360 and 543): the
// roar is animated 34 ticks after a first roar's special starts and 29 after a second's, as below. Then:
// dust on its 3rd, 5th and 7th tick, each tile 1 cycle later per tile of distance from the tile before his
// jaw; 50 on every boulder and the jugs broken on its 4th, 6th and 8th; his next spit on its 11th.
export const roarTicks = { dust: [3, 5, 7], damage: [4, 6, 8], over: 11, dustOrigin: [22, 32] };
// OBS (same roars; spits at ticks 371 and 554): his first spit after a roar's special is 11 ticks after its start.
export const roarSpecialRecovery = 11;
// Ticks from the start of the special spit to the start of the roar animation.
// OBS (18 public recordings, path levels 0-4): 34 ticks at an attack period of 7, 32 at 6 and 30 at 5; his
// second roar comes 5 ticks sooner at each.
const firstRoarByAttackPeriod = {7: 34, 6: 32, 5: 30};
export function roarWindupTick(attackPeriod = 7, secondRoar = false) {
  const firstRoar = firstRoarByAttackPeriod[attackPeriod];
  return firstRoar - (secondRoar ? 5 : 0);
}

// The cycles after the animation starts at which the pot's burst and its impact are heard.
// OBS (20261125-160410-Tombs-of-Amascut.jsonl.gz, every spit): 120 and 210 at path level 0, where the hit is 8 ticks on.
// inferred: from path level 4, where it is 6 ticks on, they are heard as the pot bursts and lands too.
export function spitSoundCycles(impactTicks) {
  const { split, arrival } = impactTicks === fastSpit.impactTicks ? fastSpit : standardSpit;
  return { redirect: split, impact: arrival };
}

// When he spits during the Tidal Waves, in ticks after they start.
// OBS (18 public recordings, path levels 0-4): from the 16th tick every attack period up to the 28th,
// then on the 33rd and every attack period from there: 16, 23, 33 at a period of 7, 16, 22, 28, 33 at 6 and
// 16, 21, 26, 33 at 5. He holds the same if he enrages while they run (one recording: spits 23, 27, 33, 37).
export const waveSpits = { first: 16, pauseAfter: 28, resume: 33 };

// How many times he spits between a special and the next: after a roar is over, after the waves' 33rd tick.
// OBS (the same recordings, 50 of 50 specials that were already due): two, from path level 4 three.
export const spitsBetweenSpecials = path => path >= 4 ? 3 : 2;

// Blood spells, in spits; the start of a special counts as one.
// OBS (the same recordings, every cast): the first comes with the sixth, and after a cast the next comes with
// the sixth again, or the eighth if he was enraged as he cast. A special starts the count anew, and the next
// comes with the seventh after it, during the waves or the roar's windup as well.
export const bloodSpellEvery = { normal: 6, enraged: 8, afterSpecial: 7 };
