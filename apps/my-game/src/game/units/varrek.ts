import { type AbilityDef, type BuffDef, defineHook, type UnitTypeDef } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * The Varrek of Book I (`campaign.md` 1.6, `assets.md` §5–§6): the hill clans of horse, herd and hill-fort, beacon
 * fires on the tors, oaths sworn in blood to a chief. Their people, from the herder to the oath-rider; their cattle, the
 * herd that is their wealth; their kraal of turf walls, huts and a guest-fire, its beacon; and the three of them the
 * Aldaren meet: Tarin Harrow, chief of Clan Harrow; Brannoc Redhand, Redhand's war-chief; Ysolt the seer
 */

const unit = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'unit', ...def })
const building = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'building', ...def })

// ---- the people

/** A herder in russet wraps with a crook and a wide hat: drives the cattle (`systems/herd.ts`) */
export const herder = unit({
	id: UNIT.herder,
	name: 'Herder',
	radius: 0.4,
	stats: { health: 70, attackDamage: 4, attackSpeed: 1.2, attackRange: 0.5, moveSpeed: 3.6 },
	sight: 9,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 0 }]
})

/** A hill-clan warrior with a spear and a round hide shield, bare arms with blue tattoos */
export const spearman = unit({
	id: UNIT.spearman,
	name: 'Spearman',
	radius: 0.45,
	stats: { health: 100, attackDamage: 9, attackSpeed: 1.2, attackRange: 0.8, armor: 8, moveSpeed: 3.8 },
	sight: 9,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
})

/** A rider in a fur-lined half-cloak with a horse-bow: the clans' eyes on the dunes, and their raiders */
export const horseArcher = unit({
	id: UNIT.horseArcher,
	name: 'Horse-Archer',
	radius: 0.7,
	stats: { health: 90, attackDamage: 8, attackSpeed: 1.6, attackRange: 6, armor: 5, moveSpeed: 5.2 },
	sight: 12,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 7, projectileSpeed: 22 }]
})

/** A heavy rider in bronze scale with a long spear: sworn to a chief, fights harder near him (`systems/herd.ts`, the Blood-Oath) */
export const oathRider = unit({
	id: UNIT.oathRider,
	name: 'Oath-Rider',
	radius: 0.75,
	stats: { health: 180, attackDamage: 14, attackSpeed: 1.4, attackRange: 0.9, armor: 18, moveSpeed: 5 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
})

/** A stocky shaggy hill pony: what a clan rides, unridden */
export const pony = unit({
	id: UNIT.pony,
	name: 'Pony',
	radius: 0.6,
	stats: { health: 70, moveSpeed: 5 },
	sight: 7
})

/** A long-horned shaggy hill cow: slow, and not to be harmed by anyone with sense (`systems/herd.ts`) */
export const cow = unit({
	id: UNIT.cow,
	name: 'Cow',
	radius: 0.7,
	stats: { health: 90, moveSpeed: 3.2 },
	sight: 6
})

/** An old woman in black with bone beads and an antler staff: heals the clan's hurt */
export const wiseWoman = unit({
	id: UNIT.wiseWoman,
	name: 'Wise-Woman',
	radius: 0.4,
	stats: { health: 70, mana: 120, manaRegen: 0.8, moveSpeed: 3.4 },
	sight: 10
})

/** A clan youth with a torch and a fire-pot: lights the beacon, and puts out an enemy's */
export const beaconKeeper = unit({
	id: UNIT.beaconKeeper,
	name: 'Beacon-Keeper',
	radius: 0.4,
	stats: { health: 70, attackDamage: 6, attackSpeed: 1.4, attackRange: 4, moveSpeed: 3.8 },
	sight: 11,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 5, projectileSpeed: 14 }]
})

/** A child of the kraal: Pell, Tarin's niece of three, who brings the bird; a child is never fought */
export const child = unit({
	id: UNIT.child,
	name: 'Child',
	radius: 0.3,
	stats: { health: 30, moveSpeed: 3 },
	sight: 6
})

/** Mael, Tarin's wife: of the kraal, and of his counsel */
export const mael = unit({
	id: UNIT.mael,
	name: 'Mael',
	radius: 0.4,
	stats: { health: 90, moveSpeed: 3.6 },
	sight: 9
})

/** Garrick, Brannoc's oath-brother: an oath-rider of Redhand's, who gets through to Edrin with a spear (I.8) */
export const garrick = unit({ ...oathRider, id: UNIT.garrick, name: 'Garrick', stats: { ...oathRider.stats, health: 240 } })

// ---- the heroes

/** Tarin Harrow, chief of Clan Harrow: honourable, slow to anger. His word holds his oath-men; his spear ends a fight */
export const tarin = unit({
	id: UNIT.tarin,
	name: 'Tarin Harrow',
	radius: 0.5,
	stats: { health: 480, healthRegen: 0.8, mana: 150, manaRegen: 1, attackDamage: 22, attackSpeed: 1.2, attackRange: 0.8, armor: 18, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	inventory: 2,
	level: 4,
	hero: {
		growth: { stats: { health: 50, mana: 15, attackDamage: 3, armor: 2 } },
		// his word holds his oath-men; his spear puts a man down
		callings: { vanguard: 2, binder: 1 },
		learns: ['harrowsWord', 'oathFire', 'spearOfTheTor'],
		maxLevel: 10
	},
	abilities: ['harrowsWord', 'oathFire', 'spearOfTheTor']
})

/** Brannoc Redhand, Redhand's war-chief: his red hand in a fight, and fire */
export const brannoc = unit({
	id: UNIT.brannoc,
	name: 'Brannoc Redhand',
	radius: 0.55,
	stats: { health: 560, healthRegen: 1, mana: 120, manaRegen: 0.8, attackDamage: 28, attackSpeed: 1.3, attackRange: 0.8, armor: 20, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 9 }],
	inventory: 2,
	level: 5,
	hero: {
		growth: { stats: { health: 55, mana: 10, attackDamage: 4, armor: 2 } },
		// his red hand in a fight: blows that come harder and faster
		callings: { reaver: 3, vanguard: 1 },
		learns: ['redhand', 'burn'],
		maxLevel: 10
	},
	abilities: ['redhand', 'burn']
})

/** Ysolt the seer, old as the Tor: tells the truth and is believed by nobody. She does not fight */
export const ysolt = unit({
	id: UNIT.ysolt,
	name: 'Ysolt',
	radius: 0.4,
	stats: { health: 200, mana: 200, manaRegen: 1.2, moveSpeed: 2.8 },
	sight: 14,
	abilities: ['farSight']
})

// ---- the buildings

/** A stretch of turf-and-stone wall with a palisade on top: a piece of the kraal's family */
export const kraalWall = building({
	id: UNIT.kraalWall,
	name: 'Kraal wall',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 400, armor: 30 },
	sight: 3,
	wall: { family: 'kraal' }
})

/** The kraal's gate: two turf pillars, a horse-skull lintel, a bronze-bound bar */
export const kraalGate = building({
	id: UNIT.kraalGate,
	name: 'Kraal gate',
	radius: 1,
	footprint: { w: 2, d: 1 },
	stats: { health: 500, armor: 30 },
	sight: 4,
	wall: { family: 'kraal', gate: true }
})

/** A round turf hut with a smoke-hole */
export const hut = building({
	id: UNIT.hut,
	name: 'Hut',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 300, armor: 10 },
	sight: 6
})

/** The chief's hall: a large round turf hut, russet hangings, bronze shields on the posts */
export const chiefHut = building({
	id: UNIT.chiefHut,
	name: 'Chief’s hall',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 700, armor: 15 },
	sight: 8
})

/** The guest-fire: a ring of stones, a tripod and a pot */
export const kraalFire = building({
	id: UNIT.kraalFire,
	name: 'Guest-fire',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 100 },
	sight: 6,
	invulnerable: true
})

/** A beacon: a stone-and-timber tower with an iron fire-cage. Lit, it calls the clans and sees across the hills (`systems/herd.ts`) */
export const beacon = building({
	id: UNIT.beacon,
	name: 'Beacon',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 600, armor: 20 },
	sight: 8
})

/** A rough timber cattle pen with a gate */
export const cattlePen = building({
	id: UNIT.cattlePen,
	name: 'Cattle pen',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 250, armor: 5 },
	sight: 4
})

/** The market at the ford (I.3's trade): the game's first building both peoples share */
export const market = building({
	id: UNIT.market,
	name: 'Market',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 400, armor: 10 },
	sight: 6,
	invulnerable: true
})

export const varrekUnits = [herder, spearman, horseArcher, oathRider, pony, cow, wiseWoman, beaconKeeper, child, mael, garrick, tarin, brannoc, ysolt]
export const varrekBuildings = [kraalWall, kraalGate, hut, chiefHut, kraalFire, beacon, cattlePen, market]

// ---- what the heroes do

export const varrekBuffs: BuffDef[] = [
	{ id: 'harrowsWord', name: 'Harrow’s Word', description: 'Sworn to Tarin: +15% attack while near him', percent: { attackDamage: 0.15 } },
	{ id: 'speared', name: 'Speared', description: 'Down from a thrown spear', harmful: true, duration: 1.5, stun: true },
	{
		id: 'redhand',
		name: 'Redhand',
		description: 'The red hand in a fight: +35% attack, +20% speed',
		duration: 10,
		percent: { attackDamage: 0.35, attackSpeed: 0.2 }
	},
	{ id: 'farSight', name: 'Far sight', description: 'Seen by the seer' }
]

export const varrekAbilities: AbilityDef[] = [
	{
		id: 'harrowsWord',
		name: 'Harrow’s Word',
		description: 'His word holds his own: allies near Tarin hit harder',
		target: 'passive',
		effects: [{ type: 'aura', buff: 'harrowsWord', radius: 8, affects: 'allies' }]
	},
	{
		id: 'oathFire',
		name: 'Oath-Fire',
		description: 'A torch from the oath-fire thrown: fire where it lands',
		hotkey: 'W',
		target: 'point',
		manaCost: 70,
		cooldown: 18,
		range: 9,
		castTime: 0.4,
		effects: [{ type: 'damage', amount: [60, 90, 120], radius: 3, damageType: 'magic' }]
	},
	{
		id: 'spearOfTheTor',
		name: 'Spear of the Tor',
		description: 'A spear thrown hard: it strikes and puts the one it strikes down for a moment',
		hotkey: 'E',
		target: 'unit',
		targets: { enemies: true },
		manaCost: 60,
		cooldown: 14,
		range: 7,
		castTime: 0.3,
		effects: [
			{ type: 'damage', amount: [100, 150, 200] },
			{ type: 'buff', buff: 'speared', duration: 1.5 }
		]
	},
	{
		id: 'redhand',
		name: 'Redhand',
		description: 'Brannoc’s red hand: he hits harder and faster for 10 seconds',
		hotkey: 'Q',
		target: 'none',
		manaCost: 50,
		cooldown: 25,
		effects: [{ type: 'buff', buff: 'redhand', on: 'caster', duration: 10 }]
	},
	{
		id: 'burn',
		name: 'Burn',
		description: 'A torch to a building: it burns',
		hotkey: 'W',
		target: 'unit',
		targets: { enemies: true, kinds: ['building'] },
		manaCost: 40,
		cooldown: 10,
		range: 3,
		castTime: 0.6,
		effects: [{ type: 'warden.ignite' }, { type: 'damage', amount: [40, 60, 80], damageType: 'magic' }]
	},
	{
		id: 'farSight',
		name: 'Far sight',
		description: 'The seer looks far: a place of the map seen for a while',
		hotkey: 'Q',
		target: 'point',
		manaCost: 50,
		cooldown: 30,
		range: 60,
		effects: [{ type: 'reveal', radius: 10, duration: 15 }]
	}
]

// ---- Book II (`campaign.md` II.1, II.4, II.6; `book-two.md` §5)

/** A chief of a clan of the Moot (II.6): a hero of his own, his camp's men sworn to him */
const chief = (id: string, name: string, cloth: { health: number; attackDamage: number }) =>
	unit({
		id,
		name,
		radius: 0.5,
		stats: {
			health: cloth.health,
			healthRegen: 0.6,
			mana: 100,
			manaRegen: 0.6,
			attackDamage: cloth.attackDamage,
			attackSpeed: 1.3,
			attackRange: 0.8,
			armor: 16,
			moveSpeed: 3.9
		},
		sight: 11,
		attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
		inventory: 2,
		level: 5,
		hero: { growth: { stats: { health: 40, attackDamage: 2, armor: 1 } }, learns: [], maxLevel: 10 }
	})

/** Grull of Moss, chief of the high bogs: grey, fevered camp, wants the willow */
export const chiefMoss = chief(UNIT.chiefMoss, 'Grull of Moss', { health: 420, attackDamage: 18 })
/** Barth of Tallow, chief of the horse-breeders: wants a duel */
export const chiefTallow = chief(UNIT.chiefTallow, 'Barth of Tallow', { health: 460, attackDamage: 20 })
/** Skeld of Vesk, keeper of the Tor: the poorest and proudest, wants the spire's iron left alone */
export const chiefVesk = chief(UNIT.chiefVesk, 'Skeld of Vesk', { health: 400, attackDamage: 18 })

/** Rook, Tallow's champion (II.6): a big man with a long knife, for the ring */
export const rook = unit({
	id: UNIT.rook,
	name: 'Rook of Tallow',
	radius: 0.55,
	stats: { health: 620, healthRegen: 0.5, attackDamage: 26, attackSpeed: 1.25, attackRange: 0.8, armor: 18, moveSpeed: 4 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 4 }],
	inventory: 2,
	level: 7,
	hero: { growth: { stats: { health: 50, attackDamage: 3, armor: 2 } }, learns: [], maxLevel: 10 }
})

/** Fenn (II.1): a Redhand boy of thirteen with a crook, driving twenty head through a fence at night */
export const fenn = unit({ ...child, id: UNIT.fenn, name: 'Fenn', stats: { health: 40, moveSpeed: 3.8 } })

/** A Redhand rider with a pick (II.4): he digs at the dyke; his pick does nothing to a man (`pickOnlyDykes`) */
export const pickRider = unit({
	id: UNIT.pickRider,
	name: 'Rider with a pick',
	radius: 0.7,
	stats: { health: 110, attackDamage: 10, attackSpeed: 1, attackRange: 0.9, armor: 6, moveSpeed: 5 },
	sight: 10,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 0 }]
})

/** Tarin's steward (II.1): counts the tithe carts at the ford, politely */
export const steward = unit({
	id: UNIT.steward,
	name: 'Harrow’s steward',
	radius: 0.4,
	stats: { health: 60, moveSpeed: 3.4 },
	sight: 8
})

export const mootUnits = [chiefMoss, chiefTallow, chiefVesk, rook, fenn, pickRider, steward]

/** A pick does nothing to a man: a pick-rider's blows land on the dyke and its sluices alone (II.4) */
export const pickOnlyDykes = defineHook({
	hook: 'beforeDamage',
	id: 'warden.pickOnlyDykes',
	run(_world, event) {
		if (event.source?.def.id !== UNIT.pickRider || !event.attack) return
		if (event.target.def.id !== UNIT.dyke && event.target.def.id !== UNIT.sluice) event.cancelled = true
	}
})
