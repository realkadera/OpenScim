// Justiciar armour's set effect (WIKI: Justiciar armour): "When the full set of Justiciar armour is equipped, the
// player gains a set effect that reduces all combat damage outside of PvP and typeless damage. The exact formula for
// the amount of damage reduced is bonus / 3000, where bonus is the player's defence bonus for that particular style.
// If the enemy was using a crush-based attack and the player has a crush defence bonus of +450, then 15% of the
// damage (450/3,000) is reduced. The set effect always reduces incoming damage by a minimum of 1; negative defence
// bonuses will not increase damage taken. The set effect stacks additively with the elysian spirit shield's passive
// effect as well."
// - The bonus is the worn equipment's, of the attack's own kind: stab, slash or crush for a melee attack, Ranged,
//   Magic. A melee attack that names no kind is taken as crush, as the combat system takes it (getDefaultAttackKind).
// - inferred: the amount taken off is rounded down (the wiki gives no rounding), and is at least 1 of any damage.
// - With the Elysian spirit shield's 25% (CombatSystem.applyDamage rolls its 70%): the two amounts taken off are
//   added, each rounded as it is alone, the shield's being what it leaves rounded down (floor(damage x 0.75), as
//   without the set) and the set's as above, its least 1 included. inferred: the wiki says only that they stack
//   additively, and no recording gives a hit's damage before the reduction. Rounded so, the set never adds to what
//   the shield alone leaves: one share of 25% + bonus / 3000 rounded down left a hit of 5 at 4 where the shield
//   alone leaves 3.
const JUSTICIAR_FACEGUARD_ID = 22326;
const JUSTICIAR_CHESTGUARD_ID = 22327;
const JUSTICIAR_LEGGUARDS_ID = 22328;
const JUSTICIAR_DIVISOR = 3000;

export function wearsJusticiarSet(equipment) {
  return equipment?.head === JUSTICIAR_FACEGUARD_ID && equipment?.body === JUSTICIAR_CHESTGUARD_ID && equipment?.legs === JUSTICIAR_LEGGUARDS_ID;
}

function defenceBonusAgainst(stats, attackStyle, attackKind) {
  if (attackStyle === "magic") return stats.defenceMagic;
  if (attackStyle === "range") return stats.defenceRanged;
  if (attackKind === "melee_stab") return stats.defenceStab;
  if (attackKind === "melee_slash") return stats.defenceSlash;
  return stats.defenceCrush;
}

/**
 * The damage of an NPC's hit on a player in the full set: `damage` less bonus / 3000 of it, and less at least 1.
 * `elysianShare` (0.25 when the Elysian spirit shield's effect came up) takes its own amount off besides.
 * Without the set, or for typeless damage, `damage` as it was: the caller applies the Elysian's own reduction then.
 */
export function applyJusticiarSet(player, damage, attackStyle, attackKind, elysianShare = 0) {
  if (damage <= 0 || attackStyle === "typeless" || !wearsJusticiarSet(player.equipment) || !player.equipmentStats) {
    return damage;
  }
  const bonus = Math.max(0, defenceBonusAgainst(player.equipmentStats, attackStyle, attackKind) ?? 0);
  const setTakesOff = Math.max(1, Math.floor((damage * bonus) / JUSTICIAR_DIVISOR));
  const shieldTakesOff = elysianShare > 0 ? damage - Math.floor(damage * (1 - elysianShare)) : 0;
  return Math.max(0, damage - setTakesOff - shieldTakesOff);
}
