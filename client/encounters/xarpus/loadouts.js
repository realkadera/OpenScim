// Xarpus's default loadouts (the descriptor's `loadouts`, encounters/registry.js). WIKI (Theatre of
// Blood/Strategies, Xarpus): players bring a bow, a blowpipe, the Scythe of Vitur or a Sanguinesti staff; the
// scythe first, as a melee player stands beside him through phase 2 and steps out of each spit (REC 3.0: the
// recorded kills' scythe players). The inventory is the same for each: the style's boost, Saradomin brews, super
// restores, anglerfish and karambwans (as roe69's simulator packs it). The magic set's boost is a super restore
// more: the client has no magic potion.
const food = [
  6685, 6685, 6685, 6685, 6685, 6685, 6685, 6685, // Saradomin brews
  3024, 3024, 3024, 3024, 3024, 3024, // super restores
  13441, 13441, 13441, 13441, 13441, 13441, 13441, 13441, 13441, // anglerfish
  3144, 3144, 3144, 3144, // cooked karambwans
];
const inventory = (boost) => [boost, ...food].slice(0, 28);

export const xarpusLoadouts = {
  scythe: {
    name: "Scythe (Torva)",
    equipment: {
      head: 26382, // Torva full helm
      cape: 21295, // Infernal cape
      amulet: 19553, // Amulet of torture
      weapon: 22325, // Scythe of vitur
      body: 26384, // Torva platebody
      legs: 26386, // Torva platelegs
      hands: 22981, // Ferocious gloves
      boots: 13239, // Primordial boots
      ring: 28307, // Ultor ring
    },
    inventory: inventory(23685), // Divine super combat potion
  },
  bow: {
    name: "Twisted bow",
    equipment: {
      head: 27235, // Masori mask (f)
      cape: 28951, // Dizana's quiver
      amulet: 19547, // Necklace of anguish
      weapon: 20997, // Twisted bow
      body: 27238, // Masori body (f)
      legs: 27241, // Masori chaps (f)
      hands: 26235, // Zaryte vambraces
      boots: 13237, // Pegasian boots
      ring: 28310, // Venator ring
    },
    inventory: inventory(22461), // Bastion potion
    supplies: { equippedAmmo: { id: 11212 }, quiverAmmo: null, runePouch: null, blowpipe: null, selectedSpell: null, spellbook: "standard" }, // Dragon arrows
  },
  sanguinesti: {
    name: "Sanguinesti staff",
    equipment: {
      head: 21018, // Ancestral hat
      cape: 21791, // Imbued saradomin cape
      amulet: 12002, // Occult necklace
      weapon: 22323, // Sanguinesti staff
      body: 21021, // Ancestral robe top
      shield: 27251, // Elidinis' ward (f)
      legs: 21024, // Ancestral robe bottom
      hands: 19544, // Tormented bracelet
      boots: 13235, // Eternal boots
      ring: 28313, // Magus ring
    },
    inventory: inventory(3024),
  },
};
