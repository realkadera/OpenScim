// Numerical combat rules only. Times are simulation ticks, never wall time.
// WIKI: https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies
// WIKI: https://oldschool.runescape.wiki/w/Core

// WIKI DPS calculator, src/lib/scaling/TombsOfAmascut.ts. Apply the
// integer percentage before rounding HP. Core HP grows at a quarter rate.
export function soloHp(base, level, core = false) {
  const percent = Math.floor((level * (core ? 1 : 4)) / 10);
  const hp = base + Math.floor((base * percent) / 100);
  const step = hp > 300 ? 10 : hp > 100 ? 5 : 1;
  return Math.round(hp / step) * step;
}

// WIKI DPS calculator, PlayerVsNPCCalc.applyP2WardensDamageModifier.
// The shield compresses the normal max hit into a 20 percentage point
// band. Floor each bound independently, before rolling the hit.
export function shieldRange(maxHit, attackRoll, defenceRoll) {
  const delta = Math.max(0, attackRoll - Math.floor(defenceRoll / 3));
  const low = 15 + Math.floor((25 * Math.min(42000, delta)) / 42000);
  return {
    minimumInclusive: Math.floor((maxHit * low) / 100),
    maximumInclusive: Math.floor((maxHit * (low + 20)) / 100),
  };
}

export function shieldHitRange({ target, style, profile, index, diagnostics, damage, weaponId }) {
  if (target.id !== "shield" || (style !== "magic" && style !== "range")) return;
  const accuracy = profile.hit?.accuracy ?? profile.accuracy;
  const stages = accuracy?.attackRollStages ?? [];
  // WIKI DPS calculator applies the twisted bow's accuracy stage twice
  // on the shield. CACHE 20997. Its max-hit stage still applies once.
  const extra = weaponId === 20997 ? stages.slice(0, 1) : [];
  const roll = [...stages, ...extra, ...(profile.hitAttackRollStages?.[index] ?? [])].reduce(
    (value, ratio) => Math.floor((value * ratio.numerator) / ratio.denominator),
    diagnostics.baseAttackRoll,
  );
  return shieldRange(damage.maximumInclusive, roll, diagnostics.baseDefenceRoll);
}

// WIKI DPS calculator, PlayerVsNPCCalc and dists/bolts. Diamond and
// onyx use the shield-adjusted maximum. Preserve chance, healing, and
// Evoke's guarantee. Ruby uses current HP and additive effects stay flat.
export function adjustShieldHit(input) {
  const { target, style, hit, profile, diagnostics } = input;
  if (target.id !== "shield") return;
  // WIKI PlayerVsNPCCalc.applyP2WardensDamageModifier discards the
  // pre-shield spell minimum. The engine already replaced the inner
  // uniform range with shieldHitRange. A second floor can exceed its cap.
  if (style === "magic" && hit.damage.kind === "minimum" && hit.damage.base.kind === "uniform")
    return { ...hit, damage: hit.damage.base };
  if (style !== "range") return;
  const spec = profile.hit?.proc;
  if (spec?.kind === "maxHitBolt" && hit.proc?.kind === "uniformDamage" && hit.damage.kind === "uniform") {
    return {
      ...hit,
      proc: {
        ...hit.proc,
        maximumInclusive: Math.floor((hit.damage.maximumInclusive * spec.maxHitPercent) / 100),
      },
    };
  }
  // WIKI DPS calculator: both Dark bow special arrows use the P2
  // minimum and maximum, then clamp each roll to 48. The normal
  // minimum-on-miss distribution includes misses even on this shield.
  if (
    profile.kind === "independentMultiHit" &&
    profile.minimumOnMiss !== undefined &&
    hit.damage.kind === "weighted"
  ) {
    const range = shieldHitRange({ ...input, damage: { maximumInclusive: diagnostics.profileMaxHit } });
    const outcomes = [];
    for (let roll = range.minimumInclusive; roll <= range.maximumInclusive; roll++)
      outcomes.push({
        damage: Math.min(48, roll),
        weight: 1 / (range.maximumInclusive - range.minimumInclusive + 1),
      });
    return { ...hit, damage: { kind: "weighted", outcomes } };
  }
}

// OBS divines at 60.7-74% health in 10 shields and Imprisonment in all
// 13 below 60%, 56.4% and 58.6% included (12 distinct Outside clears).
// The WIKI's 55% is too low; the cut between 58.6% and 60.7% is inferred
// at 60%. Use the same test for cast selection and reformation.
export function usesDivine(core) {
  return 100 * core.hp >= 60 * core.maxHp;
}

// OBS casts from one divine to the next, by core health at the shield:
// 4, 4, 4 at 60.7% (solo) and 4, 6, 4 at 61.4% (trio); 7 at 64.3%, then
// 8 in all four shields at 67.1-71.4% but one 5. The cut between 61.4%
// and 64.3% is inferred at 63%.
// OBS the first divine's cast on each recorded reformed shield; the last
// had none in its 6 casts.
export const firstDivineSlots = [1, 2, 2, 2, 2, 2, 3, 3, 6, 7];

export function divineGap(core) {
  return 100 * core.hp < 63 * core.maxHp ? 4 : 8;
}

// Evaluate the health band once when the core becomes targetable. A hit
// crossing a boundary affects the next exposure, not the current deadline.
export function exposeCore({ hp, maxHp }, tick) {
  if (!(maxHp > 0 && hp > 0 && hp <= maxHp)) throw new RangeError("Invalid core health");
  // WIKI: inclusive lower bounds of 80% and 60%. Compare before rounding.
  const duration = hp * 100 >= maxHp * 80 ? 21 : hp * 100 >= maxHp * 60 ? 29 : 37;
  // Inferred: opening tick included, closing tick excluded. Spawn and
  // despawn animations alone do not establish the hittable interval.
  return { opensAt: tick, closesAt: tick + duration };
}

export function coreIsExposed(window, tick) {
  return !!window && window.opensAt <= tick && tick < window.closesAt;
}

// One hit per call, including each hit of a multi-hit special. The caller
// supplies the per-hit maximum after weapon and special attack modifiers.
// Return actual HP loss so overkill cannot inflate damage totals.
export function coreDamage(window, tick, hp, { attackKind, maxHit, damage }) {
  if (!coreIsExposed(window, tick) || hp <= 0) return 0;
  // WIKI: melee deals its maximum. Each point transfers five HP.
  const hit = attackKind.startsWith("melee") ? maxHit : damage;
  if (!Number.isSafeInteger(hit) || hit < 0) throw new RangeError("Invalid core hit");
  return Math.min(hp, hit * 5);
}

// WIKI: siphon waves at 80%, 60%, 40% and 20%. OBS: four separate
// spawn groups in Outside replays cWzt-Ete93nYAkePYl1PvA,
// YHu-m-uO7KTxa6SzUn-2Rw and D_NXF4SgHCWCqT0aI_-2DQ.
const thresholds = [80, 60, 40, 20];

// completed counts resolved waves in this phase. Recheck after resolving
// each one so a large hit can't skip a wave or start two simultaneously.
export function nextSiphonThreshold({ hp, maxHp }, completed) {
  const threshold = thresholds[completed];
  return hp > 0 && threshold !== undefined && hp * 100 <= maxHp * threshold ? threshold : null;
}
