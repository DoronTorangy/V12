import type { AbilityLooks, ModelDef, UnitLooks } from '@v12-engine/client'
import { beam } from './beam'
import { building } from './buildings'
import { DUAL_WIELD, ONE_HANDED } from './attacks'

/*
 * How the Restless looks (features-plan C4): the shared art's skeletons with their own gear, and its Fantasy RTS
 * buildings, each another than the humans' of its kind, all darkened. Dressed in bones in C6
 */

const BONE: [number, number, number] = [0.86, 0.83, 0.74]
const STONE: [number, number, number] = [0.42, 0.4, 0.44]
const GOLD: [number, number, number] = [1, 0.8, 0.2]
const WOOD: [number, number, number] = [0.45, 0.31, 0.18]

/**
 * A skeleton of the shared art (`characters/skeleton_*.glb`), `scale` times as big, with what it holds of the skeletons'
 * gear in each hand (`skeleton-gear/*.glb`). Each file by its whole path: a build copies the files of the shared art
 * that the code names, and a path put together from parts names none
 */
const skeleton = (src: string, scale: number, right?: string, left?: string): ModelDef => ({
	src,
	scale,
	hold: [...(right ? [{ src: right, at: 'handslot.r' }] : []), ...(left ? [{ src: left, at: 'handslot.l' }] : [])]
})

/** Bones, for what is drawn while a model loads */
const bones = (height: number) => [
	{
		shape: 'cylinder' as const,
		size: [0.5, height * 0.6, 0.5] as [number, number, number],
		offset: [0, height * 0.3, 0] as [number, number, number],
		color: BONE
	},
	{
		shape: 'sphere' as const,
		size: [0.4, 0.4, 0.4] as [number, number, number],
		offset: [0, height * 0.75, 0] as [number, number, number],
		color: BONE
	},
	{
		shape: 'box' as const,
		size: [0.3, 0.12, 0.3] as [number, number, number],
		offset: [0, height * 0.45, 0] as [number, number, number],
		color: 'team' as const
	}
]

/** A block of dark stone with a roof in the owner's colour, for what is drawn while a building's model loads */
const crypt = (size: number, height: number) => [
	{
		shape: 'box' as const,
		size: [size, height * 0.6, size] as [number, number, number],
		offset: [0, height * 0.3, 0] as [number, number, number],
		color: STONE
	},
	{
		shape: 'pyramid' as const,
		size: [size * 1.1, height * 0.4, size * 1.1] as [number, number, number],
		offset: [0, height * 0.8, 0] as [number, number, number],
		color: 'team' as const
	}
]

export const undeadLooks: UnitLooks = {
	acolyte: {
		blood: false,
		height: 1.5,
		model: skeleton('characters/skeleton_minion.glb', 0.6, 'skeleton-gear/staff.glb'),
		shapes: [
			...bones(1.5),
			{ shape: 'sphere', size: [0.42, 0.36, 0.42], offset: [0, 0.75, -0.34], color: GOLD, carrying: 'gold' },
			{ shape: 'cylinder', size: [0.22, 0.9, 0.22], offset: [0, 0.8, -0.34], color: WOOD, tilt: Math.PI / 2, turn: Math.PI / 2, carrying: 'lumber' }
		]
	},
	ghoul: {
		blood: false,
		height: 1.6,
		model: skeleton('characters/skeleton_minion.glb', 0.68, 'skeleton-gear/blade.glb', 'skeleton-gear/blade.glb'),
		attacks: [DUAL_WIELD],
		// packs of them: drawn as copies of one mesh, their animations baked (S41)
		baked: true,
		shapes: bones(1.6)
	},
	cryptCrawler: {
		blood: false,
		height: 1.7,
		model: {
			...skeleton('characters/skeleton_rogue.glb', 0.75, 'skeleton-gear/crossbow.glb'),
			animations: { attack: 'Ranged_2H_Shoot' },
			clips: { Ranged_2H_Shoot: { marks: [{ name: 'hit', at: 0.3 }] } }
		},
		shot: { color: [0.55, 0.85, 0.45], size: 0.25 },
		shapes: bones(1.7)
	},
	abomination: {
		blood: false,
		height: 2.6,
		model: skeleton('characters/skeleton_warrior.glb', 1.2, 'skeleton-gear/axe.glb', 'skeleton-gear/shield_large_a.glb'),
		attacks: [ONE_HANDED],
		shapes: bones(2.6)
	},
	necromancer: {
		blood: false,
		height: 1.8,
		model: { ...skeleton('characters/skeleton_mage.glb', 0.75, 'skeleton-gear/staff.glb'), animations: { attack: 'Ranged_Magic_Shoot' } },
		shot: { color: [0.55, 0.85, 0.45], size: 0.3 },
		shapes: bones(1.8)
	},
	gargoyle: {
		blood: false,
		height: 1.6,
		model: skeleton('characters/skeleton_minion.glb', 0.75, 'skeleton-gear/axe.glb'),
		altitude: 3.2,
		shot: { color: [0.6, 0.6, 0.65], size: 0.3 },
		shapes: bones(1.6)
	},
	// ---- the Restless' heroes (`heroes.ts`)
	gravelord: {
		blood: false,
		height: 2.3,
		model: skeleton('characters/skeleton_warrior.glb', 0.95, 'skeleton-gear/blade.glb', 'skeleton-gear/shield_small_a.glb'),
		// a hero's blade: a streak of blood behind it
		attacks: [{ ...ONE_HANDED, trail: { color: [0.8, 0.15, 0.2], width: 0.16 } }],
		shapes: bones(2.3)
	},
	rimeWitch: {
		blood: false,
		height: 2.2,
		model: { ...skeleton('characters/skeleton_mage.glb', 1, 'skeleton-gear/staff.glb'), animations: { attack: 'Ranged_Magic_Shoot' } },
		shot: { color: [0.55, 0.85, 1], size: 0.35 },
		shapes: bones(2.2)
	},
	duskblade: {
		blood: false,
		height: 2.1,
		model: skeleton('characters/skeleton_rogue.glb', 0.9, 'skeleton-gear/blade.glb', 'skeleton-gear/blade.glb'),
		// two blades: both together, and each alone, with a dusk-violet streak
		attacks: [{ ...DUAL_WIELD, trail: { color: [0.6, 0.35, 0.9], width: 0.12 } }],
		shapes: bones(2.1)
	},
	boneReaver: {
		blood: false,
		height: 2.6,
		model: skeleton('characters/skeleton_warrior.glb', 1.1, 'skeleton-gear/axe.glb'),
		attacks: [{ ...ONE_HANDED, trail: { color: [0.9, 0.85, 0.7], width: 0.18 } }],
		shapes: bones(2.6)
	},
	gravehold: { height: 4.6, model: building('rts/wooden_temple.glb', 3.6), shapes: crypt(3.6, 4.6) },
	hallOfBones: { height: 5.6, model: building('rts/fortress.glb', 3.7), shapes: crypt(3.7, 5.6) },
	duskCitadel: { height: 6.6, model: building('rts/wooden_fortress.glb', 3.9), shapes: crypt(3.8, 6.6) },
	// over the gold mine's own model, a little bigger
	cursedMine: { height: 3.4, model: building('rts/mine.glb', 4), shapes: crypt(4, 3.4) },
	boneSpire: { height: 2.4, model: building('rts/wooden_monument.glb', 1.9), shapes: crypt(1.7, 2.4) },
	crypt: { height: 3.2, model: building('rts/storage_house.glb', 2.7), shapes: crypt(2.7, 3.2) },
	graveyard: { height: 3, model: building('rts/houses.glb', 2.7), shapes: crypt(2.7, 3) },
	darkAltar: { height: 3.6, model: building('rts/temple.glb', 2.8), shapes: crypt(2.8, 3.6) },
	slaughterhouse: { height: 3.4, model: building('rts/storage_shed.glb', 2.7), shapes: crypt(2.7, 3.4) },
	temple: { height: 3.6, model: building('rts/temple_2.glb', 2.6), shapes: crypt(2.6, 3.6) },
	spiritTower: {
		height: 4.4,
		model: building('rts/stone_tower_2.glb', 1.9, { points: { launch: { offset: [0, 3, 0] } } }),
		// a beam of the dead's green from the tower's top to where the shot is: drawn by melee, not the client
		shot: { draw: beam([0.55, 0.95, 0.45]) },
		shapes: crypt(1.5, 4.4)
	},
	tomb: { height: 3.2, model: building('rts/archery_towers.glb', 2.7), shapes: crypt(2.7, 3.2) }
}

/** What the Restless' buildings are darkened with */
const DARKENED: [number, number, number] = [0.38, 0.26, 0.42]

// the Restless' buildings are summoned: they rise up out of the ground as they go up, rather than grow
for (const id of [
	'gravehold',
	'hallOfBones',
	'duskCitadel',
	'cursedMine',
	'boneSpire',
	'crypt',
	'graveyard',
	'darkAltar',
	'slaughterhouse',
	'temple',
	'spiritTower',
	'tomb'
]) {
	const look = undeadLooks[id]
	look.motion = { construction: (progress, place) => void (place.y -= (1 - progress) * look.height) }
	// the human buildings it borrows, darkened to the Restless' bruised purple: every copy, the model itself
	if (look.model) look.model = { ...look.model, tint: DARKENED }
}

export const undeadEffects: AbilityLooks = {
	// the Restless' heroes
	graveLash: { color: [0.75, 0.15, 0.2] },
	graveChill: { color: [0.55, 0.3, 0.45] },
	siphon: { color: [0.8, 0.1, 0.2], style: 'tether' },
	deathless: { color: [0.55, 0.85, 0.45] },
	armyOfTheGrave: { color: [0.55, 0.85, 0.45], style: 'burst', options: { count: 80, rise: 2.5, shape: 'rise' } },
	graveRallied: { color: [0.8, 0.2, 0.25] },
	bloodTithe: { color: [0.7, 0.1, 0.15] },
	rimeBolt: { color: [0.55, 0.85, 1] },
	frozen: { color: [0.62, 0.86, 1] },
	grasp: { color: [0.62, 0.86, 1], style: 'burst', options: { count: 60, ring: 2.5, shape: 'about' } },
	iceRooted: { color: [0.62, 0.86, 1] },
	frostbitten: { color: [0.62, 0.86, 1] },
	whiteout: { color: [0.85, 0.93, 1], style: 'mark', options: { lasts: 5, radius: 4.5, sparks: 30 } },
	whiteoutChill: { color: [0.85, 0.93, 1] },
	duskMark: { color: [0.6, 0.35, 0.9] },
	faded: { color: [0.45, 0.35, 0.6] },
	shadowed: { color: [0.35, 0.25, 0.5] },
	hushed: { color: [0.6, 0.35, 0.9] },
	eclipse: { color: [0.4, 0.2, 0.6], style: 'burst', options: { count: 50, shape: 'about' } },
	eclipsed: { color: [0.4, 0.2, 0.6] },
	boneCleaver: { color: [0.9, 0.85, 0.7], style: 'burst', options: { count: 50, ring: 3, shape: 'about' } },
	gorge: { color: [0.75, 0.15, 0.2] },
	bonePit: { color: [0.9, 0.85, 0.7], style: 'mark', options: { lasts: 4, radius: 4.5, sparks: 24 } },
	bonePitFrenzy: { color: [0.9, 0.85, 0.7] },
	harvest: { color: [0.75, 0.15, 0.2] },
	unholyFrenzy: { color: [0.9, 0.3, 0.25] },
	crippled: { color: [0.5, 0.35, 0.6] },
	webbed: { color: [0.9, 0.9, 0.85] },
	web: { color: [0.9, 0.9, 0.85] }
}
