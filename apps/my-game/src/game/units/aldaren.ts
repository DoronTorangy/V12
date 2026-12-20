import type { UnitTypeDef } from '@v12-engine/engine'
import { RES, UNIT } from '../../ids'

/*
 * The Aldaren of Book I (`campaign.md` 1.6, `assets.md` §5–§6): the Kinsmen who farm and build and arm, the soldiers the
 * Reach can raise, the counted crowd, and the buildings of a settlement that stands round its Hearth. Each is data
 * (`UnitTypeDef`); its look is the view's (`look/units.ts`). Numbers are of a small war: a Kinsman 60, a Shieldward 120
 */

const unit = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'unit', ...def })
const building = (def: Omit<UnitTypeDef, 'kind'>): UnitTypeDef => ({ kind: 'building', ...def })

/** What a Kinsman builds: the settlement, the dyke, the pump */
const KINSMAN_BUILDS = [
	UNIT.tent,
	UNIT.house,
	UNIT.granary,
	UNIT.dyke,
	UNIT.sluice,
	UNIT.pump,
	UNIT.watchPost,
	UNIT.quay,
	UNIT.door,
	UNIT.poleBridge,
	UNIT.fence
]

// ---- the people

/** The settler: farms the fields, cuts reeds, quarries the drowned city's rubble, builds; arms as a Warden in a few seconds (I.5) */
export const kinsman = unit({
	id: UNIT.kinsman,
	name: 'Kinsman',
	radius: 0.4,
	stats: { health: 60, attackDamage: 3, attackSpeed: 1, attackRange: 0.4, moveSpeed: 3.6 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 0 }],
	cost: { [RES.grain]: 20 },
	supply: 1,
	buildTime: 10,
	harvester: { capacity: 5, gatherTime: 3 },
	// a jar, a book: one thing carried (I.4)
	inventory: 1,
	builds: KINSMAN_BUILDS,
	// arms as a Warden in a moment (`systems/arming.ts`); douses a fire with a bucket from water near (`systems/fire.ts`)
	// and pushes a cow off without striking it (`systems/line.ts`, II.1)
	abilities: ['arm', 'douse', 'shutSluice', 'push'],
	hotkey: 'K'
})

/** The same, a long skirt: one body, two looks */
export const kinswoman = unit({ ...kinsman, id: UNIT.kinswoman, name: 'Kinswoman', hotkey: 'W' })

/** The Kinsman armed: a round shield with a flame, a short spear, a leather cap. Loses his work while armed */
export const warden = unit({
	id: UNIT.warden,
	name: 'Warden',
	radius: 0.42,
	stats: { health: 75, attackDamage: 7, attackSpeed: 1.1, attackRange: 0.5, armor: 8, moveSpeed: 3.6 },
	sight: 9,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 7 }],
	supply: 1,
	// puts the iron down, and is a farmer again; shuts a sluice with twenty seconds at the wheel (I.6); stands watch at
	// the fence (`systems/watch.ts`, Book II)
	abilities: ['disarm', 'shutSluice', 'standWatch']
})

/** The line that holds: a quilted coat, an iron cap, a tall shield */
export const shieldward = unit({
	id: UNIT.shieldward,
	name: 'Shieldward',
	radius: 0.45,
	stats: { health: 120, attackDamage: 9, attackSpeed: 1.2, attackRange: 0.5, armor: 20, moveSpeed: 3.4 },
	sight: 9,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }],
	cost: { [RES.grain]: 40, [RES.timber]: 10 },
	supply: 2,
	buildTime: 16,
	hotkey: 'S'
})

/** The longbow: over the line, and falls fast when reached */
export const mereguard = unit({
	id: UNIT.mereguard,
	name: 'Mereguard',
	radius: 0.42,
	stats: { health: 80, attackDamage: 10, attackSpeed: 1.4, attackRange: 7, moveSpeed: 3.6 },
	sight: 11,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 24 }],
	cost: { [RES.grain]: 40, [RES.timber]: 20 },
	supply: 2,
	buildTime: 18,
	hotkey: 'M'
})

/** Reads the Ebb: no weapon, a staff with a glass float */
export const tidecaller = unit({
	id: UNIT.tidecaller,
	name: 'Tidecaller',
	radius: 0.4,
	stats: { health: 70, mana: 150, manaRegen: 0.8, moveSpeed: 3.6 },
	sight: 10,
	supply: 2
})

/** A healer in a long grey coat with a satchel: Edrin's class */
export const surgeon = unit({
	id: UNIT.surgeon,
	name: 'Surgeon',
	radius: 0.4,
	stats: { health: 70, mana: 120, manaRegen: 0.8, moveSpeed: 3.6 },
	sight: 10,
	supply: 2,
	// her own hands on a wounded: slow, and no willow (`systems/triage.ts`, II.8)
	abilities: ['tend']
})

/** Waders and a leather apron: builds and mends the dyke, faster than a Kinsman */
export const dredger = unit({
	id: UNIT.dredger,
	name: 'Dredger',
	radius: 0.42,
	stats: { health: 80, attackDamage: 3, attackSpeed: 1, attackRange: 0.4, moveSpeed: 3.4 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 0 }],
	cost: { [RES.grain]: 30, [RES.timber]: 10 },
	supply: 1,
	buildTime: 12,
	builds: [UNIT.dyke, UNIT.sluice, UNIT.pump, UNIT.poleBridge],
	hotkey: 'D'
})

/** A rower in an oilskin coat: crews the boats */
export const boatman = unit({
	id: UNIT.boatman,
	name: 'Boatman',
	radius: 0.4,
	stats: { health: 60, moveSpeed: 3.6 },
	sight: 8,
	supply: 1
})

/** A clinker-built rowboat, 5 m: carries people over water (I.1, I.7). Its passengers are a count, not units (`boats.ts`) */
export const rowboat = unit({
	id: UNIT.rowboat,
	name: 'Rowboat',
	radius: 1.1,
	naval: true,
	stats: { health: 100, armor: 5, moveSpeed: 3.2 },
	sight: 10,
	turnRate: 2.5,
	// the heroes in its hold; its people are a count of its own (`systems/boats.ts`)
	transport: { capacity: 4 },
	abilities: ['transfer', 'swim']
})

/** The counted crowd: a group of the people with no tools, walking where they are led */
export const civilian = unit({
	id: UNIT.civilian,
	name: 'People',
	radius: 0.45,
	stats: { health: 40, moveSpeed: 3.2 },
	sight: 6
})

/** A shaggy grey sheepdog of the Wick farm's: it smells what hides (`systems/alarm.ts`), and barks */
export const dog = unit({
	id: UNIT.dog,
	name: 'Sheepdog',
	radius: 0.35,
	stats: { health: 60, moveSpeed: 5.2 },
	sight: 11
})

/** An elder of the first ship in a long grey robe, with a staff */
export const elder = unit({
	id: UNIT.elder,
	name: 'Elder',
	radius: 0.4,
	stats: { health: 50, moveSpeed: 2.8 },
	sight: 8
})

// ---- the buildings

/**
 * The Hearth: every settlement's heart, 2×2, one a player. Not built: placed by the mission (the Hearth-pot's coal set
 * on its stone). Buildings stand in its light, units in it heal (`systems/hearth.ts`); it takes what is gathered
 */
export const hearth = building({
	id: UNIT.hearth,
	name: 'Hearth',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 800, armor: 30 },
	sight: 12,
	dropOff: true,
	trains: [UNIT.kinsman, UNIT.kinswoman, UNIT.dredger],
	supplyGiven: 10
})

/** The first hall: sail-canvas on driftwood, the settlement's until stone comes */
export const tentHall = building({
	id: UNIT.tentHall,
	name: 'Tent Hall',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 500, armor: 5 },
	sight: 10,
	dropOff: true,
	trains: [UNIT.shieldward, UNIT.mereguard],
	supplyGiven: 20
})

/** A small canvas tent: where a family sleeps */
export const tent = building({
	id: UNIT.tent,
	name: 'Tent',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 120 },
	sight: 5,
	cost: { [RES.timber]: 20 },
	buildTime: 8,
	supplyGiven: 6,
	hotkey: 'T'
})

/** The Hearth-hall: weathered timber and whitewashed stone, sail-cloth on the roof, a bell */
export const hall = building({
	id: UNIT.hall,
	name: 'Hearth-hall',
	radius: 2.5,
	footprint: { w: 4, d: 6 },
	stats: { health: 1400, armor: 30 },
	sight: 12,
	dropOff: true,
	trains: [UNIT.kinsman, UNIT.shieldward, UNIT.mereguard, UNIT.dredger],
	supplyGiven: 30
})

/** A whitewashed stone cottage with a slate roof and a blue door */
export const house = building({
	id: UNIT.house,
	name: 'House',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 350, armor: 15 },
	sight: 6,
	cost: { [RES.timber]: 40, [RES.stone]: 20 },
	buildTime: 14,
	supplyGiven: 10,
	hotkey: 'H'
})

/** A timber granary on stilts with a thatched roof: where the Grain is kept (the thatch burns, I.5) */
export const granary = building({
	id: UNIT.granary,
	name: 'Granary',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 600, armor: 10 },
	sight: 7,
	cost: { [RES.timber]: 60, [RES.stone]: 30 },
	buildTime: 20,
	dropOff: [RES.grain],
	hotkey: 'G'
})

/**
 * The stone of the Water Compact (I.8): a flat standing stone a thousand years old, its lines cut one at a time by
 * Sera's chisel as a build that goes on under attack (three lines, a minute each: `missions/b1/compact.ts`)
 */
export const compactStone = building({
	id: UNIT.compactStone,
	name: 'The stone of the Compact',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 2000, armor: 60 },
	sight: 5,
	invulnerable: true
})

/** A byre: a low timber cow-house of a farm (the Wick farm's, I.5) */
export const byre = building({
	id: UNIT.byre,
	name: 'Byre',
	radius: 1.5,
	footprint: { w: 3, d: 2 },
	stats: { health: 300, armor: 5 },
	sight: 5
})

/** A sea-dyke segment a cell long: earth faced with stone. The tide does not come into what dykes enclose (`systems/dykes.ts`) */
export const dyke = building({
	id: UNIT.dyke,
	name: 'Dyke',
	// a piece of the dyke's family: laid along a drag, joined with those beside it (`systems/dykes.ts`)
	wall: { family: 'dyke' },
	// an earthwork, not a foe: nobody stops to hack at it on their way (Redhand's charge rides past it for the hall's
	// doors, I.5); those who mean to cut it are told to (the pick-riders, II.4; the flood's breaches are the mission's)
	ignored: true,
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 300, armor: 40 },
	sight: 3,
	cost: { [RES.stone]: 10 },
	buildTime: 4,
	hotkey: 'D'
})

/** A sluice gate in the dyke: shut, it holds as a dyke does; open, the sea comes through (I.6) */
export const sluice = building({
	id: UNIT.sluice,
	name: 'Sluice',
	// the dyke's gate: put up shut, opened and shut by its owner
	wall: { family: 'dyke', gate: true },
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 300, armor: 40 },
	sight: 3,
	cost: { [RES.stone]: 15, [RES.timber]: 10 },
	buildTime: 6,
	hotkey: 'L'
})

/** A small stone pump house with a water-wheel: drains the enclosure it stands in (`systems/terraform.ts`) */
export const pump = building({
	id: UNIT.pump,
	name: 'Pump',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 400, armor: 20 },
	sight: 6,
	cost: { [RES.timber]: 40, [RES.stone]: 40 },
	buildTime: 18,
	hotkey: 'P'
})

/** A tall driftwood watch-post with a lantern: sees far */
export const watchPost = building({
	id: UNIT.watchPost,
	name: 'Watch-post',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 200, armor: 10 },
	sight: 16,
	cost: { [RES.timber]: 30 },
	buildTime: 10,
	hotkey: 'O'
})

/** A stone quay on piles: where boats come in */
export const quay = building({
	id: UNIT.quay,
	name: 'Quay',
	radius: 1.5,
	footprint: { w: 2, d: 6 },
	stats: { health: 600, armor: 30 },
	sight: 8,
	cost: { [RES.timber]: 40, [RES.stone]: 60 },
	buildTime: 24,
	dropOff: true,
	hotkey: 'Q'
})

/** A house door used as a barricade (I.5): put up at once, and nothing walks through it until it is down */
export const door = building({
	id: UNIT.door,
	name: 'Door',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 150, armor: 20 },
	sight: 2,
	cost: { [RES.timber]: 5 },
	construction: 'instant',
	hotkey: 'R'
})

/** Poles across a collapsed floor (I.4): a quick build that makes a way */
export const poleBridge = building({
	id: UNIT.poleBridge,
	name: 'Pole bridge',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 60 },
	sight: 2,
	cost: { [RES.timber]: 5 },
	buildTime: 3,
	hotkey: 'B'
})

// ---- what is gathered

const node = (def: Omit<UnitTypeDef, 'kind' | 'stats' | 'sight' | 'invulnerable'>): UnitTypeDef => ({
	kind: 'resource',
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	...def
})

/** A drained field of the Reclaimed: Grain, gathered from beside it (`systems/terraform.ts` puts them down as fields come) */
export const field = node({
	id: UNIT.field,
	name: 'Field',
	radius: 1,
	footprint: { w: 2, d: 2 },
	resource: { id: RES.grain, amount: 400, slots: 3, gatherTime: 3 }
})

/** The river's reed bank and driftwood: Timber */
export const reeds = node({
	id: UNIT.reeds,
	name: 'Reeds',
	radius: 0.6,
	footprint: { w: 1, d: 1 },
	resource: { id: RES.timber, amount: 200, slots: 2, gatherTime: 3.5 }
})

/** The Spire's rubble on the shoal: Stone, from the Aldaren's own drowned city, at low tide */
export const rubble = node({
	id: UNIT.rubble,
	name: 'Rubble',
	radius: 1,
	footprint: { w: 2, d: 2 },
	resource: { id: RES.stone, amount: 300, slots: 3, gatherTime: 4 }
})

/** The Patience, aground on the bar off the Caul (I.1): the ship of the first landing, broken. A wreck, not to be harmed */
export const patienceWreck: UnitTypeDef = {
	id: UNIT.patienceWreck,
	name: 'The Patience',
	kind: 'building',
	radius: 4,
	footprint: { w: 8, d: 4 },
	stats: { health: 1000 },
	sight: 6,
	invulnerable: true
}

export const aldarenUnits = [dog, kinsman, kinswoman, warden, shieldward, mereguard, tidecaller, surgeon, dredger, boatman, rowboat, civilian, elder]
export const aldarenBuildings = [
	patienceWreck,
	compactStone,
	hearth,
	tentHall,
	tent,
	hall,
	house,
	granary,
	byre,
	dyke,
	sluice,
	pump,
	watchPost,
	quay,
	door,
	poleBridge
]
export const resourceNodes = [field, reeds, rubble]

// ---- Book II: the Reach grown, the Watch, the Return (`campaign.md` Book II, `book-two.md` §6)

/**
 * A man of the Watch (`book-two.md` D16): a Warden who was at Vellmark, a long coat over mail, an iron cap with a
 * nasal; the Warden's body with Discipline's armour in it. Caddoc's hundred (II.9), carried on as veterans
 */
export const watchman = unit({
	id: UNIT.watchman,
	name: 'Watchman',
	radius: 0.42,
	stats: { health: 95, attackDamage: 9, attackSpeed: 1.1, attackRange: 0.5, armor: 14, moveSpeed: 3.7 },
	sight: 10,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	supply: 1,
	abilities: ['standWatch']
})

/** The Watch rides (II.9): a watchman on a horse, faster on the meadow; thrown in the bog, a watchman on foot (`systems/chase.ts`) */
export const watchRider = unit({
	id: UNIT.watchRider,
	name: 'Rider of the Watch',
	radius: 0.7,
	stats: { health: 120, attackDamage: 10, attackSpeed: 1.1, attackRange: 0.8, armor: 14, moveSpeed: 5 },
	sight: 11,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	supply: 2,
	abilities: ['standWatch']
})

/** An ox-cart of the tithe (II.1, II.7): a tenth of the Reach's Grain on it, walked to the stone at the ford */
export const cart = unit({
	id: UNIT.cart,
	name: 'Tithe cart',
	radius: 0.8,
	stats: { health: 150, armor: 5, moveSpeed: 2.4 },
	sight: 6
})

/** The ship of the Return (II.3's _Resolve_, II.7's): a tall three-master, deep in the water; its people a count (`systems/return.ts`) */
export const ship = unit({
	id: UNIT.ship,
	name: 'Ship',
	radius: 2.6,
	naval: true,
	stats: { health: 1500, armor: 20, moveSpeed: 2.2 },
	sight: 12,
	turnRate: 0.8
})

/** One of the dead (II.8): where they fell, found and named (`systems/naming.ts`); nobody's to fight */
export const body = unit({
	id: UNIT.body,
	name: 'The dead',
	radius: 0.4,
	stats: { health: 10, moveSpeed: 0 },
	sight: 1,
	invulnerable: true,
	ignored: true
})

/** One of the wounded of II.8: lying where they were found, a clock nobody sees (`systems/triage.ts`) */
export const wounded = unit({
	id: UNIT.wounded,
	name: 'Wounded',
	radius: 0.45,
	stats: { health: 40, moveSpeed: 0 },
	sight: 2,
	ignored: true
})

/** Sera's watermill on the stream: Grain is taken there too, and ground (II.7) */
export const mill = building({
	id: UNIT.mill,
	name: 'Mill',
	radius: 1.5,
	footprint: { w: 3, d: 3 },
	stats: { health: 900, armor: 20 },
	sight: 8,
	dropOff: [RES.grain]
})

/** The Hearth-hall's bell tower: stone, a bell that rings the alarm (II.4, II.7); sees over the Reach */
export const bellTower = building({
	id: UNIT.bellTower,
	name: 'Bell tower',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 800, armor: 30 },
	sight: 18
})

/** The school: a long whitewashed room of benches, thirty children (II.7) */
export const school = building({
	id: UNIT.school,
	name: 'School',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 700, armor: 15 },
	sight: 8,
	supplyGiven: 10
})

/** The hospital: Edrin's, beds and the willow kept (II.7, II.8) */
export const hospital = building({
	id: UNIT.hospital,
	name: 'Hospital',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 800, armor: 15 },
	sight: 8
})

/** The tower at the quay's end (II.3): where Anneth reads the sea; sees far over the water */
export const quayTower = building({
	id: UNIT.quayTower,
	name: 'Quay tower',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 700, armor: 25 },
	sight: 22
})

/** The well the Compact dug at Harrow's Cross (II.2): shared, and salted; nobody's to break */
export const well = building({
	id: UNIT.well,
	name: 'Well',
	radius: 1,
	footprint: { w: 2, d: 2 },
	stats: { health: 1000 },
	sight: 4,
	// never fought nor broken, and looked at (`inspect`)
	undying: true,
	ignored: true
})

/** A fence of the Compact's line (II.1): posts and rails a cell long, joined; cattle do not pass it */
export const fence = building({
	id: UNIT.fence,
	name: 'Fence',
	wall: { family: 'fence' },
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 120, armor: 5 },
	sight: 3,
	cost: { [RES.timber]: 5 },
	buildTime: 3,
	hotkey: 'F'
})

/** The Book II units and buildings of the Aldaren's, for the rules: placed by the maps and the missions (the fence a Kinsman builds) */
export const reachUnits = [watchman, watchRider, cart, ship, body, wounded]
export const reachBuildings = [mill, bellTower, school, hospital, quayTower, well, fence]
