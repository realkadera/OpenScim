// Verzik Vitur's default loadouts (the descriptor's `loadouts`), from the wiki's Theatre of Blood strategy guide
// (Theatre of Blood/Strategies, Equipment: the melee setups, and "Recommended equipment" for Verzik: the Scythe of
// Vitur first, the Abyssal tentacle among the last). The guide's notes for her room are carried too: a poisoned
// dragon dagger "to instantly kill the Nylocas Athanatos", and insulated boots, "a mandatory requirement if doing
// it solo". The Dawnbringer is in the inventory: in the game it is found in her room as the fight starts.
// Sharks are not edible in the client: anglerfish, as the other bosses' setups.
const dawnbringer = 22516;
const dragonDaggerP = 5698; // Dragon dagger(p++)
const insulatedBoots = 7159;
const saradominBrew = 6685;
const superRestore = 3024;
const anglerfish = 13441;
const divineSuperCombat = 23685;
const staminaPotion = 12625;
const supplies = { equippedAmmo: { id: 22947 }, quiverAmmo: null, runePouch: null, blowpipe: null, selectedSpell: null, spellbook: "standard" }; // Rada's blessing 4

const inventory = (special) => [
  dawnbringer,
  special,
  dragonDaggerP,
  insulatedBoots,
  divineSuperCombat,
  staminaPotion,
  ...Array(6).fill(superRestore),
  ...Array(6).fill(saradominBrew),
  ...Array(10).fill(anglerfish),
];

export const verzikLoadouts = {
  max: {
    name: "Melee (Scythe)",
    equipment: {
      head: 26382, // Torva full helm
      cape: 21295, // Infernal cape
      amulet: 29801, // Amulet of rancour
      weapon: 22325, // Scythe of Vitur
      body: 26384, // Torva platebody
      legs: 26386, // Torva platelegs
      hands: 22981, // Ferocious gloves
      boots: 31097, // Avernic treads (max)
      ring: 28307, // Ultor ring
    },
    inventory: inventory(13652), // Dragon claws
    supplies,
  },
  tentacle: {
    name: "Melee (Abyssal tentacle)",
    equipment: {
      head: 24271, // Neitiznot faceguard
      cape: 6570, // Fire cape
      amulet: 19553, // Amulet of torture
      weapon: 12006, // Abyssal tentacle
      body: 11832, // Bandos chestplate
      shield: 12954, // Dragon defender
      legs: 11834, // Bandos tassets
      hands: 7462, // Barrows gloves
      boots: 13239, // Primordial boots
      ring: 11773, // Berserker ring (i)
    },
    inventory: inventory(11804), // Bandos godsword
    supplies,
  },
};
