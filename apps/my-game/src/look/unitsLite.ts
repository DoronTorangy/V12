import type { DamagedStage, DeathDef } from '@v12-engine/client'
import type { UnitVisual } from '@v12-engine/client'
import type { WardenUnit } from '../ids'
import type { Rgb } from './palette'
import {
	ALDAREN_BLUE,
	IRON,
	IVORY,
	TURF,
	VERDIGRIS,
	BONE_WHITE,
	BRONZE,
	CORVANE_BRONZE,
	RUSSET,
	DRIFTWOOD,
	HEARTH_GOLD,
	SLATE,
	STONE_GREY,
	UNDYED,
	VARREK_BLACK,
	WHITEWASH
} from './palette'
import {
	cow,
	hall,
	hero,
	horse,
	hut,
	part,
	person,
	reedClump,
	rider,
	rock,
	tent,
	tower,
	withBow,
	withCrook,
	withHoe,
	withLantern,
	withOar,
	withParts,
	withShield,
	withShovel,
	withSpear,
	withStaff,
	withTorch
} from './partsLite'

/**
 * The looks of the units and buildings (`units.ts`, the same looks) for the units drawn on the client's own renderer
 * (`UnitVisual`), made of parts (`partsLite.ts`) from the palette (`palette.ts`): each a
 * `UnitVisual`, a look with no Babylon node in it. Beside `units.ts` while the game is drawn by either renderer
 */

const kinsman = withHoe(person(UNDYED, { hood: true }))

/** The Aldaren's */
export const aldarenLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	kinsman: { ...kinsman, shapes: [...kinsman.shapes, part('box', [0.3, 0.3, 0.2], [0, 0.85, -0.3], UNDYED, { carrying: 'grain' })] },
	kinswoman: withParts(person([0.72, 0.68, 0.62], { hood: true, height: 1.6 }), part('cylinder', [0.6, 0.5, 0.6], [0, 0.25, 0], [0.62, 0.58, 0.52])),
	warden: withSpear(withShield(withParts(person(UNDYED), part('sphere', [0.38, 0.2, 0.38], [0, 1.37, 0], DRIFTWOOD)), HEARTH_GOLD)),
	shieldward: withSpear(
		withShield(withParts(person(ALDAREN_BLUE), part('sphere', [0.38, 0.2, 0.38], [0, 1.37, 0], STONE_GREY)), DRIFTWOOD, { tall: true })
	),
	mereguard: withBow(person(ALDAREN_BLUE, { hood: true })),
	tidecaller: withStaff(person(ALDAREN_BLUE), [0.7, 0.85, 0.85]),
	surgeon: person([0.5, 0.5, 0.55], { pack: true }),
	dredger: withShovel(person(DRIFTWOOD)),
	boatman: withOar(person(VARREK_BLACK)),
	rowboat: {
		height: 1.2,
		shapes: [
			part('box', [1.4, 0.5, 4], [0, 0.25, 0], DRIFTWOOD),
			part('pyramid', [1.4, 0.5, 1.2], [0, 0.25, 2.5], DRIFTWOOD, { tilt: Math.PI / 2 }),
			part('box', [1.3, 0.08, 0.3], [0, 0.5, 0.6], [0.45, 0.4, 0.35]),
			part('box', [1.3, 0.08, 0.3], [0, 0.5, -0.8], [0.45, 0.4, 0.35]),
			part('box', [0.3, 0.06, 1.2], [0, 0.55, -1.6], 'team')
		]
	},
	civilian: withParts(
		person(UNDYED),
		part('cylinder', [0.5, 0.9, 0.5], [0.5, 0.45, 0.3], [0.7, 0.66, 0.6]),
		part('cylinder', [0.45, 0.8, 0.45], [-0.45, 0.4, -0.3], ALDAREN_BLUE)
	),
	elder: withStaff(person([0.6, 0.6, 0.62])),
	dog: {
		height: 0.8,
		shapes: [
			part('box', [0.35, 0.35, 0.8], [0, 0.45, 0], [0.55, 0.55, 0.55]),
			part('box', [0.28, 0.28, 0.32], [0, 0.65, 0.5], [0.6, 0.6, 0.6]),
			...[-0.12, 0.12].flatMap((x) => [-0.28, 0.28].map((z) => part('cylinder', [0.08, 0.3, 0.08], [x, 0.15, z], [0.45, 0.45, 0.45])))
		]
	},

	hearth: {
		height: 3,
		shapes: [
			part('cylinder', [1.6, 0.6, 1.6], [0, 0.3, 0], STONE_GREY),
			part('cylinder', [1.1, 0.25, 1.1], [0, 0.72, 0], BRONZE),
			part('cone', [0.6, 0.9, 0.6], [0, 1.25, 0], HEARTH_GOLD),
			...[-0.85, 0.85].flatMap((x) => [-0.85, 0.85].map((z) => part('cylinder', [0.1, 2.2, 0.1], [x, 1.1, z], DRIFTWOOD))),
			part('pyramid', [2.3, 0.7, 2.3], [0, 2.55, 0], DRIFTWOOD)
		]
	},
	tentHall: withParts(tent(4), part('cylinder', [0.12, 3.6, 0.12], [0, 1.8, 0], DRIFTWOOD)),
	tent: tent(1.8),
	hall: hall(4, 6, 2.6, WHITEWASH, DRIFTWOOD),
	house: withParts(hall(1.8, 1.8, 1.4, WHITEWASH, SLATE), part('box', [0.4, 0.8, 0.05], [0, 0.4, 0.92], ALDAREN_BLUE)),
	granary: {
		height: 4,
		shapes: [
			...[-1, 1].flatMap((x) => [-1, 1].map((z) => part('cylinder', [0.3, 0.6, 0.3], [x, 0.3, z], STONE_GREY))),
			part('box', [2.6, 1.6, 2.6], [0, 1.4, 0], DRIFTWOOD),
			part('pyramid', [3, 1.4, 3], [0, 2.9, 0], [0.75, 0.66, 0.42])
		]
	},
	byre: withParts(hall(2.8, 1.8, 1.2, DRIFTWOOD, [0.62, 0.55, 0.38]), part('box', [0.8, 0.9, 0.05], [0, 0.45, 0.92], VARREK_BLACK)),
	dyke: {
		height: 1.6,
		shapes: [
			part('box', [1, 1.2, 1], [0, 0.6, 0], STONE_GREY),
			part('box', [1, 0.08, 0.5], [0, 1.24, 0], [0.55, 0.53, 0.48]),
			part('cylinder', [0.12, 1.4, 0.12], [0.4, 0.7, 0.52], DRIFTWOOD)
		]
	},
	sluice: {
		height: 1.8,
		shapes: [
			part('box', [0.2, 1.4, 1], [-0.42, 0.7, 0], STONE_GREY),
			part('box', [0.2, 1.4, 1], [0.42, 0.7, 0], STONE_GREY),
			part('box', [0.66, 1, 0.12], [0, 0.6, 0], DRIFTWOOD),
			part('cylinder', [0.4, 0.08, 0.4], [0, 1.5, 0.2], VARREK_BLACK, { tilt: Math.PI / 2 })
		]
	},
	pump: {
		height: 2.6,
		shapes: [
			part('box', [1.6, 1.4, 1.6], [0, 0.7, 0], STONE_GREY),
			part('pyramid', [1.8, 0.6, 1.8], [0, 1.7, 0], SLATE),
			part('cylinder', [1.4, 0.2, 1.4], [0.95, 0.8, 0], DRIFTWOOD, { tilt: Math.PI / 2, turn: Math.PI / 2 }),
			part('box', [0.5, 0.25, 1.8], [-1, 0.15, 0], DRIFTWOOD)
		]
	},
	watchPost: withParts(
		tower(3.6, DRIFTWOOD, DRIFTWOOD),
		part('box', [1.4, 0.12, 1.4], [0, 3.2, 0], DRIFTWOOD),
		part('sphere', [0.25, 0.3, 0.25], [0.5, 3, 0.5], HEARTH_GOLD)
	),
	quay: {
		height: 1.4,
		shapes: [
			part('box', [2, 0.6, 6], [0, 0.6, 0], [0.55, 0.53, 0.48]),
			...[-2.5, 0, 2.5].map((z) => part('cylinder', [0.25, 1.2, 0.25], [0.8, 0.9, z], DRIFTWOOD))
		]
	},
	door: { height: 1.4, shapes: [part('box', [0.9, 1.6, 0.12], [0, 0.8, 0], DRIFTWOOD), part('box', [0.9, 0.08, 0.14], [0, 1.2, 0], VARREK_BLACK)] },
	poleBridge: { height: 0.6, shapes: [-0.3, 0, 0.3].map((x) => part('cylinder', [0.1, 1.1, 0.1], [x, 0.15, 0], DRIFTWOOD, { tilt: Math.PI / 2 })) },

	patienceWreck: {
		height: 5,
		shapes: [
			part('box', [3.4, 2.2, 14], [0, 1.1, 0], DRIFTWOOD, { tilt: 0.12, turn: 0.2 }),
			part('pyramid', [3.4, 2.2, 3], [0.6, 1.2, 8], DRIFTWOOD, { tilt: Math.PI / 2 + 0.1, turn: 0.2 }),
			part('cylinder', [0.3, 7, 0.3], [0.2, 4, 1], DRIFTWOOD, { tilt: 0.5 }),
			part('box', [3, 0.15, 3.5], [0.1, 2.3, -2], [0.45, 0.4, 0.35], { tilt: 0.15 }),
			part('box', [2.5, 1.8, 0.1], [0.5, 4.5, 1.3], UNDYED, { tilt: 0.5, turn: 0.3 })
		]
	},
	field: { height: 0.6, shapes: [-0.6, -0.2, 0.2, 0.6].map((x) => part('box', [0.25, 0.35, 1.8], [x, 0.17, 0], [0.62, 0.64, 0.3])) },
	reeds: reedClump(),
	rubble: withParts(
		rock(1, STONE_GREY),
		part('box', [0.8, 0.5, 0.6], [0.7, 0.25, 0.3], WHITEWASH, { turn: 0.4 }),
		part('cylinder', [0.4, 0.9, 0.4], [-0.6, 0.45, -0.4], [0.5, 0.5, 0.48], { tilt: 1.3 })
	)
}

/** The heroes of Book I (`assets.md` §7, "Parts now"): a person at 1.9 in their colour, a cape, what each carries */
export const heroLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	edrin: withLantern(withParts(hero([0.42, 0.48, 0.58], [0.3, 0.34, 0.4], { pack: true }))),
	anneth: withStaff(hero([0.62, 0.72, 0.8], [0.5, 0.62, 0.72]), [0.75, 0.92, 0.92]),
	tomas: withSpear(withShield(hero([0.32, 0.3, 0.26], [0.22, 0.2, 0.18]), DRIFTWOOD)),
	sera: withShovel(hero([0.5, 0.42, 0.32], [0.36, 0.45, 0.58], { hat: false })),
	halvan: withParts(
		withStaff(person([0.6, 0.6, 0.62], { height: 1.6 })),
		part('sphere', [0.3, 0.26, 0.3], [-0.3, 0.8, 0.25], [0.65, 0.4, 0.28]),
		part('sphere', [0.12, 0.08, 0.12], [-0.3, 0.95, 0.25], HEARTH_GOLD)
	)
}

/** The Varrek's: russet and black, bone and bronze, turf */
const spearman = withShield(withSpear(withParts(person(RUSSET), part('sphere', [0.38, 0.2, 0.38], [0, 1.37, 0], BRONZE)), BRONZE), VARREK_BLACK)
const oathRider = rider(
	withSpear(withShield(withParts(person(BRONZE), part('box', [0.06, 0.3, 0.4], [0, 1.55, 0], VARREK_BLACK)), RUSSET), BRONZE),
	horse(VARREK_BLACK)
)
export const varrekLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	cow: cow(),
	herder: withCrook(person(RUSSET, { hat: true })),
	horseArcher: rider(withTorch(withBow(person(RUSSET, { hood: true }))), horse([0.6, 0.5, 0.35])),
	spearman,
	oathRider,
	pony: horse([0.6, 0.5, 0.35]),
	wiseWoman: withStaff(person(VARREK_BLACK), UNDYED),
	beaconKeeper: withTorch(person(RUSSET)),
	child: person(RUSSET, { height: 0.9 }),
	mael: person([0.5, 0.28, 0.2], { height: 1.65 }),
	garrick: oathRider,
	tarin: withSpear(withShield(hero(RUSSET, RUSSET), VARREK_BLACK), BRONZE),
	brannoc: withParts(hero(VARREK_BLACK, VARREK_BLACK), part('sphere', [0.18, 0.18, 0.18], [0.34, 0.85, 0.12], [0.75, 0.12, 0.1])),
	ysolt: withStaff(person(VARREK_BLACK, { height: 1.5, hood: true }), UNDYED),

	kraalWall: {
		height: 2,
		shapes: [part('box', [1, 1.2, 1], [0, 0.6, 0], TURF), ...[-0.35, 0, 0.35].map((x) => part('box', [0.1, 0.8, 0.1], [x, 1.6, 0], VARREK_BLACK))]
	},
	kraalGate: {
		height: 2.6,
		shapes: [
			part('box', [0.6, 1.8, 1], [-0.7, 0.9, 0], TURF),
			part('box', [0.6, 1.8, 1], [0.7, 0.9, 0], TURF),
			part('box', [2, 0.2, 0.3], [0, 1.6, 0], BRONZE)
		]
	},
	hut: hut(1.8, 1.2, TURF, VARREK_BLACK),
	chiefHut: withParts(hut(2.8, 1.6, TURF, VARREK_BLACK), ...[-1, 1].map((x) => part('box', [0.5, 1.1, 0.06], [x, 0.9, 1.42], RUSSET))),
	kraalFire: {
		height: 1,
		shapes: [part('cylinder', [0.9, 0.2, 0.9], [0, 0.1, 0], STONE_GREY), part('cone', [0.4, 0.6, 0.4], [0, 0.45, 0], HEARTH_GOLD)]
	},
	beacon: withParts(tower(4, STONE_GREY, VARREK_BLACK), part('sphere', [0.9, 0.9, 0.9], [0, 4.6, 0], [0.35, 0.3, 0.28])),
	cattlePen: {
		height: 1.2,
		shapes: [
			...[-1.3, 1.3].map((x) => part('box', [0.1, 0.9, 2.8], [x, 0.45, 0], DRIFTWOOD)),
			...[-1.3, 1.3].map((z) => part('box', [2.8, 0.9, 0.1], [0, 0.45, z], DRIFTWOOD))
		]
	},
	market: withParts(tent(2.8, [0.7, 0.55, 0.35]), part('box', [2.6, 0.7, 0.8], [0, 0.35, 1.2], DRIFTWOOD))
}

/** The drowned things, and the healers' table */
export const creepLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	eel: {
		height: 0.6,
		shapes: [
			part('cylinder', [0.3, 1.6, 0.3], [0, 0.2, 0], [0.32, 0.4, 0.3], { tilt: Math.PI / 2 }),
			part('sphere', [0.36, 0.3, 0.42], [0, 0.22, 0.85], [0.3, 0.38, 0.28])
		]
	},
	crab: {
		height: 0.8,
		shapes: [
			part('sphere', [1, 0.45, 0.8], [0, 0.35, 0], [0.5, 0.12, 0.1]),
			part('box', [0.5, 0.15, 0.2], [0.55, 0.3, 0.35], [0.55, 0.15, 0.12], { turn: 0.5 }),
			part('box', [0.5, 0.15, 0.2], [-0.55, 0.3, 0.35], [0.55, 0.15, 0.12], { turn: -0.5 })
		]
	},
	drownedTable: {
		height: 1.4,
		shapes: [
			part('box', [2.6, 0.2, 1.4], [0, 0.8, 0], STONE_GREY),
			part('box', [0.4, 0.7, 0.4], [-0.9, 0.35, 0], STONE_GREY),
			part('box', [0.4, 0.7, 0.4], [0.9, 0.35, 0], STONE_GREY),
			...[-0.8, -0.3, 0.2, 0.7].map((x) => part('cylinder', [0.18, 0.32, 0.18], [x, 1.06, 0.2], [0.55, 0.5, 0.38])),
			...[-1.1, 0, 1.1].flatMap((x) => [-0.9, 0.9].map((z) => part('sphere', [0.22, 0.22, 0.22], [x, 1.1, z], WHITEWASH)))
		]
	}
}

/** Corvane's: bone-white and bronze */
const legionary = withSpear(
	withShield(withParts(person(BONE_WHITE), part('sphere', [0.38, 0.2, 0.38], [0, 1.37, 0], CORVANE_BRONZE)), CORVANE_BRONZE, { tall: true })
)
export const corvaneLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	clerk: {
		height: 2.4,
		shapes: [
			...horse([0.45, 0.4, 0.36]).shapes.map((each) => ({
				...each,
				size: [each.size[0] * 0.8, each.size[1] * 0.8, each.size[2] * 0.8] as [number, number, number],
				offset: [each.offset[0] * 0.8, each.offset[1] * 0.8, each.offset[2] * 0.8] as [number, number, number]
			})),
			...withParts(person(BONE_WHITE, { pack: true })).shapes.map((each) => ({
				...each,
				offset: [each.offset[0], each.offset[1] + 0.8, each.offset[2]] as [number, number, number]
			}))
		]
	},
	legionary,
	kesh: withParts(hero(BONE_WHITE, BONE_WHITE), part('cylinder', [0.4, 0.06, 0.4], [0, 2.2, 0], CORVANE_BRONZE)),
	agent: withParts(person([0.18, 0.32, 0.24], { hood: true }), part('box', [0.04, 0.35, 0.08], [0.32, 0.6, 0.15], STONE_GREY)),
	envoy: withParts(
		person([0.2, 0.45, 0.32]),
		part('box', [0.4, 0.12, 0.4], [0, 1.47, 0], [0.2, 0.45, 0.32]),
		part('box', [0.04, 0.3, 0.12], [0.12, 1.6, 0], [0.9, 0.75, 0.3], { tilt: -0.4 })
	),
	guildGuard: withSpear(withParts(person(IVORY), part('box', [0.54, 0.6, 0.06], [0, 0.75, 0.25], VERDIGRIS)), VERDIGRIS),
	galley: {
		height: 5,
		shapes: [
			part('box', [3, 1.2, 12], [0, 0.6, 0], IVORY),
			part('pyramid', [3, 1.2, 2.4], [0, 0.6, 7.2], IVORY, { tilt: Math.PI / 2 }),
			part('cylinder', [0.2, 6, 0.2], [0, 3.6, 0.5], DRIFTWOOD),
			part('box', [3.4, 3, 0.1], [0, 4.2, 0.5], VERDIGRIS),
			...[-4, -2, 0, 2, 4].flatMap((z) => [-1, 1].map((x) => part('box', [1.8, 0.08, 0.15], [x * 2.1, 0.6, z], DRIFTWOOD)))
		]
	},
	awning: {
		height: 3,
		shapes: [
			...[-0.9, 0.9].flatMap((x) => [-0.9, 0.9].map((z) => part('cylinder', [0.08, 2.6, 0.08], [x, 1.3, z], CORVANE_BRONZE))),
			part('box', [2.2, 0.1, 2.2], [0, 2.6, 0], BONE_WHITE)
		]
	},
	bridge: {
		height: 3,
		shapes: [
			part('cylinder', [1.6, 3, 1.6], [0, 1.5, 0], STONE_GREY),
			part('box', [3, 0.6, 3], [0, 3, 0], [0.5, 0.48, 0.45]),
			part('box', [0.3, 0.6, 3], [1.35, 3.5, 0], STONE_GREY),
			part('box', [0.3, 0.6, 3], [-1.35, 3.5, 0], STONE_GREY)
		]
	},
	pavilion: withParts(tent(3, [0.6, 0.45, 0.32]), part('pyramid', [3.2, 0.6, 3.2], [0, 2.7, 0], UNDYED)),
	compactStone: { height: 3.2, shapes: [part('box', [1.2, 2.8, 0.5], [0, 1.4, 0], [0.5, 0.5, 0.48], { tilt: 0.04 })] },
	prefect: withParts(
		legionary,
		part('box', [0.08, 0.3, 0.4], [0, 1.6, 0], [0.7, 0.2, 0.15]),
		part('box', [0.55, 0.95, 0.05], [0, 0.65, -0.28], [0.6, 0.15, 0.12], { tilt: -0.12 })
	)
}

// ---- how the buildings come down (`docs/fx/destruction.md`, `book-two.md` §5 "Building deaths")

/** The buildings that burn: thatch, timber, canvas, turf roofs */
const BURNS = new Set<WardenUnit>([
	'wagon',
	'mill',
	'school',
	'hospital',
	'fence',
	'tent',
	'tentHall',
	'house',
	'granary',
	'watchPost',
	'door',
	'poleBridge',
	'hut',
	'chiefHut',
	'kraalGate',
	'cattlePen',
	'market',
	'awning',
	'pavilion',
	'byre',
	'beacon'
])
/** The buildings of stone, earth and the sea's works */
const STANDS = new Set<WardenUnit>([
	'bellTower',
	'quayTower',
	'well',
	'hearth',
	'hall',
	'dyke',
	'sluice',
	'pump',
	'quay',
	'kraalWall',
	'kraalFire',
	'bridge',
	'compactStone'
])

/** A building's way down, by what it is made of; and said otherwise by how it died (the rules' `how`) */
function deathOf(burns: boolean): DeathDef {
	return {
		fx: [
			{ fx: 'dust', params: { size: 1.3 } },
			{ fx: 'smoke', delay: 0.4 }
		],
		collapse: { look: 'crumble', time: burns ? 1.8 : 1.2, dust: true, pieces: burns ? 12 : 18 },
		remains: { model: 'doodads/rubbleHeap.glb', time: 120 },
		how: {
			// burnt: the fire through the roof, embers, a long smoke, and black beams where it stood
			burnt: {
				fx: [
					{ fx: 'fire', params: { size: 1.6 } },
					{ fx: 'embers', delay: 0.3 },
					{ fx: 'smoke', delay: 0.8 }
				],
				collapse: { look: 'crumble', time: 2.6, dust: true, pieces: 16 },
				remains: { model: 'doodads/charredBeams.glb', time: 180 }
			},
			// crushed: down at once in rubble and dust (I.7's bridge, a wall a flood took)
			crushed: {
				fx: [
					{ fx: 'rubble-fall', params: { size: 1.4 } },
					{ fx: 'dust', params: { size: 1.8 } }
				],
				collapse: { look: 'crumble', time: 0.8, dust: true, pieces: 24 }
			},
			// cut: a dyke dug through, the sea bursting it and coming in (II.4)
			cut: {
				fx: [
					{ fx: 'splash', params: { size: 1.4 } },
					{ fx: 'shockwave', delay: 0.1 },
					{ fx: 'mist', delay: 0.5 }
				],
				collapse: { look: 'sink', time: 1.4 }
			},
			// drowned: under the water, gone
			drowned: { fx: [{ fx: 'splash' }, { fx: 'ripple', delay: 0.4 }], collapse: { look: 'sink', time: 2.4 } }
		}
	}
}

/** Smoke from a building under half its health, fire under a quarter */
const DAMAGED: DamagedStage[] = [
	{ below: 0.5, fx: 'smoke' },
	{ below: 0.25, fx: 'fire', params: { size: 0.8 } }
]

/** Every building of the looks given its death and its damaged stages, over what its look says of them */
export function withRuin(looks: Partial<Record<WardenUnit, UnitVisual>>): Partial<Record<WardenUnit, UnitVisual>> {
	return Object.fromEntries(
		Object.entries(looks).map(([id, look]) => {
			const type = id as WardenUnit
			if (!look || (!BURNS.has(type) && !STANDS.has(type))) return [id, look]
			return [id, { death: deathOf(BURNS.has(type)), damaged: DAMAGED, ...look }]
		})
	)
}

/** The life of a place: a gull, a crow, a hare, small and quick (`units/critters.ts`) */
export const critterLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	gull: {
		height: 0.4,
		shapes: [part('box', [0.5, 0.12, 0.2], [0, 0.1, 0], [0.92, 0.92, 0.9]), part('box', [1.1, 0.04, 0.22], [0, 0.14, 0], [0.62, 0.66, 0.7])]
	},
	crow: {
		height: 0.4,
		shapes: [part('box', [0.4, 0.12, 0.18], [0, 0.1, 0], [0.1, 0.1, 0.11]), part('box', [0.9, 0.04, 0.2], [0, 0.14, 0], [0.12, 0.12, 0.13])]
	},
	hare: {
		height: 0.4,
		shapes: [
			part('sphere', [0.3, 0.26, 0.45], [0, 0.15, 0], [0.55, 0.43, 0.3]),
			part('box', [0.06, 0.22, 0.04], [0.05, 0.38, 0.15], [0.5, 0.4, 0.28]),
			part('box', [0.06, 0.22, 0.04], [-0.05, 0.38, 0.15], [0.5, 0.4, 0.28])
		]
	}
}

/** Book II's Aldaren (`units/aldaren.ts`, `units/heroes.ts`): Caddoc and the Watch, the carts and the ship, the Reach grown */
const watchman = withSpear(
	withShield(
		withParts(
			person(SLATE, { height: 1.75 }),
			part('sphere', [0.38, 0.22, 0.38], [0, 1.4, 0], [0.3, 0.31, 0.33]),
			part('box', [0.06, 0.3, 0.06], [0, 1.45, 0.17], [0.3, 0.31, 0.33])
		),
		[0.22, 0.24, 0.27]
	),
	[0.4, 0.42, 0.45]
)
export const reachLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	caddoc: withShield(
		withParts(hero([0.3, 0.32, 0.36], [0.16, 0.17, 0.2]), part('box', [0.08, 1, 0.08], [0.32, 1, 0.18], STONE_GREY, { tilt: 0.25 })),
		[0.2, 0.22, 0.25]
	),
	watchman,
	watchRider: rider(watchman, horse([0.32, 0.26, 0.22])),
	cart: {
		height: 1.4,
		shapes: [
			part('box', [1.3, 0.5, 2.2], [0, 0.75, 0], DRIFTWOOD),
			part('box', [1.1, 0.45, 1.8], [0, 1.15, 0], [0.8, 0.68, 0.38]),
			part('cylinder', [0.9, 0.12, 0.9], [0.72, 0.45, 0.5], [0.4, 0.33, 0.25], { turn: Math.PI / 2, tilt: Math.PI / 2 }),
			part('cylinder', [0.9, 0.12, 0.9], [-0.72, 0.45, 0.5], [0.4, 0.33, 0.25], { turn: Math.PI / 2, tilt: Math.PI / 2 }),
			part('box', [0.1, 0.1, 1.6], [0, 0.6, 1.8], DRIFTWOOD)
		]
	},
	ship: {
		height: 9,
		shapes: [
			part('box', [3.2, 1.8, 10], [0, 0.9, 0], [0.42, 0.35, 0.28]),
			part('pyramid', [3.2, 1.8, 2.4], [0, 0.9, 6.2], [0.42, 0.35, 0.28], { tilt: Math.PI / 2 }),
			part('box', [3, 0.15, 9.5], [0, 1.85, 0], DRIFTWOOD),
			part('cylinder', [0.3, 8, 0.3], [0, 5.8, 1.5], DRIFTWOOD),
			part('cylinder', [0.25, 6.5, 0.25], [0, 5, -2.5], DRIFTWOOD),
			part('box', [3.6, 3.4, 0.08], [0, 6, 1.5], UNDYED),
			part('box', [3, 2.8, 0.08], [0, 5, -2.5], UNDYED),
			part('box', [0.6, 0.3, 0.04], [0, 9.6, 1.5], 'team')
		]
	},
	wounded: {
		height: 0.5,
		shapes: [
			part('box', [0.9, 0.12, 2], [0, 0.06, 0], UNDYED),
			part('box', [0.45, 0.25, 1.5], [0, 0.25, -0.1], [0.5, 0.42, 0.34]),
			part('sphere', [0.28, 0.24, 0.28], [0, 0.28, 0.75], [0.87, 0.68, 0.53]),
			part('box', [0.5, 0.05, 0.25], [0, 0.4, 0.1], [0.75, 0.2, 0.18])
		]
	},
	body: {
		height: 0.4,
		shapes: [part('box', [0.5, 0.25, 1.7], [0, 0.13, 0], [0.62, 0.6, 0.55]), part('box', [0.55, 0.06, 1.8], [0, 0.27, 0], UNDYED)]
	},
	mill: withParts(
		hut(3, 3, WHITEWASH, DRIFTWOOD, { round: false }),
		part('cylinder', [2.6, 0.3, 2.6], [1.7, 1.5, 0], DRIFTWOOD, { turn: Math.PI / 2, tilt: Math.PI / 2 })
	),
	bellTower: withParts(tower(7, WHITEWASH, SLATE), part('sphere', [0.7, 0.7, 0.7], [0, 5.6, 0], BRONZE)),
	school: hall(4, 4, 2.4, WHITEWASH, SLATE),
	hospital: withParts(hall(4, 4, 2.6, WHITEWASH, [0.36, 0.45, 0.58]), part('box', [0.9, 0.2, 0.2], [0, 3.1, 2.05], [0.8, 0.2, 0.18])),
	quayTower: withParts(tower(6, STONE_GREY, SLATE), part('sphere', [0.4, 0.4, 0.4], [0, 6.3, 0], HEARTH_GOLD)),
	well: {
		height: 2.2,
		shapes: [
			part('cylinder', [1.6, 0.8, 1.6], [0, 0.4, 0], STONE_GREY),
			part('box', [0.12, 1.8, 0.12], [0.7, 1.3, 0], DRIFTWOOD),
			part('box', [0.12, 1.8, 0.12], [-0.7, 1.3, 0], DRIFTWOOD),
			part('pyramid', [1.9, 0.6, 1.2], [0, 2.4, 0], DRIFTWOOD)
		]
	},
	fence: {
		height: 1,
		shapes: [
			part('box', [0.12, 1, 0.12], [0, 0.5, 0], DRIFTWOOD),
			part('box', [1, 0.08, 0.06], [0, 0.75, 0], DRIFTWOOD),
			part('box', [1, 0.08, 0.06], [0, 0.4, 0], DRIFTWOOD)
		]
	}
}

/** Book II's others: the Moot's chiefs and Tallow's champion, the boy at the fence, the pick-riders, the steward; the trader's and Vey's */
const chiefLook = (cloth: Rgb, cape: Rgb, metal: Rgb) =>
	withSpear(withShield(withParts(hero(cloth, cape), part('box', [0.5, 0.12, 0.5], [0, 1.95, 0], metal)), VARREK_BLACK), metal)
export const otherLooks: Partial<Record<WardenUnit, UnitVisual>> = {
	chiefMoss: chiefLook([0.38, 0.42, 0.3], [0.3, 0.33, 0.24], BRONZE),
	chiefTallow: chiefLook([0.62, 0.45, 0.25], [0.5, 0.36, 0.2], BRONZE),
	chiefVesk: chiefLook([0.22, 0.2, 0.19], [0.14, 0.13, 0.12], [0.75, 0.72, 0.66]),
	rook: withParts(
		hero([0.55, 0.38, 0.22], [0.3, 0.2, 0.12], { height: 2.05 }),
		part('box', [0.06, 0.7, 0.06], [0.36, 1, 0.18], STONE_GREY, { tilt: 0.3 })
	),
	fenn: withCrook(person(RUSSET, { height: 1.25 })),
	pickRider: rider(
		withParts(
			person(RUSSET, { hood: true }),
			part('box', [0.06, 1.1, 0.06], [0.32, 1.1, 0.1], DRIFTWOOD, { tilt: 0.5 }),
			part('box', [0.5, 0.08, 0.08], [0.32, 1.6, 0.35], STONE_GREY)
		),
		horse([0.45, 0.34, 0.24])
	),
	steward: withParts(person([0.55, 0.32, 0.2], { height: 1.7 }), part('box', [0.3, 0.4, 0.05], [0.25, 1, 0.25], UNDYED)),
	carter: withParts(person([0.62, 0.58, 0.46], { hat: true }), part('box', [0.04, 1.1, 0.04], [0.3, 1, 0.15], DRIFTWOOD, { tilt: 0.4 })),
	quill: withParts(person([0.32, 0.2, 0.36], { hat: true }), part('box', [0.5, 0.1, 0.5], [0, 1.85, 0], VERDIGRIS)),
	wagon: {
		height: 2.4,
		shapes: [
			part('box', [1.8, 0.5, 3], [0, 0.8, 0], DRIFTWOOD),
			part('cylinder', [1.8, 3, 1.8], [0, 1.3, 0], [0.86, 0.82, 0.72], { tilt: Math.PI / 2 }),
			part('cylinder', [1, 0.14, 1], [0.95, 0.5, 0.9], [0.4, 0.33, 0.25], { turn: Math.PI / 2, tilt: Math.PI / 2 }),
			part('cylinder', [1, 0.14, 1], [-0.95, 0.5, 0.9], [0.4, 0.33, 0.25], { turn: Math.PI / 2, tilt: Math.PI / 2 }),
			part('cylinder', [1, 0.14, 1], [0.95, 0.5, -0.9], [0.4, 0.33, 0.25], { turn: Math.PI / 2, tilt: Math.PI / 2 }),
			part('cylinder', [1, 0.14, 1], [-0.95, 0.5, -0.9], [0.4, 0.33, 0.25], { turn: Math.PI / 2, tilt: Math.PI / 2 })
		]
	},
	barrel: {
		height: 0.9,
		shapes: [part('cylinder', [0.7, 0.9, 0.7], [0, 0.45, 0], [0.48, 0.34, 0.2]), part('cylinder', [0.74, 0.06, 0.74], [0, 0.7, 0], IRON)]
	},
	vey: {
		height: 6,
		shapes: [
			part('box', [3.2, 1.3, 12.5], [0, 0.65, 0], IVORY),
			part('pyramid', [3.2, 1.3, 2.6], [0, 0.65, 7.5], IVORY, { tilt: Math.PI / 2 }),
			part('cylinder', [0.22, 6.5, 0.22], [0, 3.9, 0.5], DRIFTWOOD),
			part('box', [3.6, 3.2, 0.1], [0, 4.5, 0.5], [0.3, 0.52, 0.42]),
			part('box', [0.8, 0.4, 0.05], [0, 6.8, 0.5], [0.9, 0.75, 0.3]),
			...[-4, -2, 0, 2, 4].flatMap((z) => [-1, 1].map((x) => part('box', [1.8, 0.08, 0.15], [x * 2.2, 0.65, z], DRIFTWOOD)))
		]
	}
}
