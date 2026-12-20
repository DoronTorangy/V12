/**
 * The animation examples on the rules' side (`ExampleCategory`): the shared art's characters as unit types of their
 * own, each to be drawn with its model and its clips (`./looks.ts`), and what the examples set them doing. The rules
 * know nothing of clips: a unit stands, walks, swings and dies, and the client plays the clip for it
 */
import { defineCommand, defineIds, type Game, type UnitTypeDef, type Vec2, type World, exactMath } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleCategory, exampleField } from '../define'

/** The characters of the shared art (`characters/<name>.glb`), one unit type each */
export const CHARACTERS = [
	'knight',
	'barbarian',
	'mage',
	'ranger',
	'rogue',
	'rogue_hooded',
	'skeleton_warrior',
	'skeleton_mage',
	'skeleton_rogue',
	'skeleton_minion'
] as const
export type Character = (typeof CHARACTERS)[number]

/** A unit type's id for each character: `animationKnight` */
export const characterType = (name: Character): string => `animation${name.replace(/(^|_)(\w)/g, (_, _sep: string, c: string) => c.toUpperCase())}`

/** The category's own units besides: swordsmen that swing in different ways, walkers at three paces, and the fallen */
export const ANIM = defineIds(
	'animationTurns',
	'animationRandom',
	'animationTwoHanded',
	'animationSlow',
	'animationJog',
	'animationRun',
	'animationWielder',
	'animationVictim',
	'animationWaver'
)

/** A character that stands where it is put: it does nothing of its own, the card plays its clips */
const standing = (id: string, name: string): UnitTypeDef => ({ id, name, kind: 'unit', radius: 0.45, stats: { health: 500, moveSpeed: 0 }, sight: 6 })

/** A swordsman that hits the dummy in front of it for ever */
const swordsman = (id: string, name: string, attackSpeed: number): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.45,
	stats: { health: 500, attackDamage: 10, attackSpeed, attackRange: 0.6, moveSpeed: 4 },
	sight: 6,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 4 }]
})

/** A walker of a pace: its clips are matched to how fast it goes (`./looks.ts`) */
const walker = (id: string, name: string, moveSpeed: number): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.45,
	stats: { health: 500, moveSpeed },
	sight: 6
})

const units: UnitTypeDef[] = [
	...CHARACTERS.map((name) => standing(characterType(name), name.replace('_', ' '))),
	swordsman(ANIM.animationTurns, 'Swings in turn', 1),
	swordsman(ANIM.animationRandom, 'Swings at random', 1),
	swordsman(ANIM.animationTwoHanded, 'Two-handed', 0.8),
	walker(ANIM.animationSlow, 'Stroller', 2),
	walker(ANIM.animationJog, 'Walker', 3.2),
	walker(ANIM.animationRun, 'Runner', 6.5),
	swordsman(ANIM.animationWielder, 'Wielder', 1),
	{ ...standing(ANIM.animationVictim, 'Fallen'), stats: { health: 300, moveSpeed: 0 } },
	walker(ANIM.animationWaver, 'Waver', 3)
]

/** `count` of a type in a row across x, `gap` apart, round `at`, facing the camera (south) */
function row(world: World, types: readonly string[], at: Vec2, gap: number, owner = PLAYER): void {
	types.forEach((type, i) => world.spawn(type, { at: { x: at.x + (i - (types.length - 1) / 2) * gap, z: at.z }, owner, facing: Math.PI }))
}

/** The fallen of the deaths example stood up again: those dead taken away, a row of five laid out anew */
export const raise = defineCommand('animation.raise', {}, (world) => {
	for (const unit of [...world.units.values()]) if (unit.alive && unit.def.id === ANIM.animationVictim) world.kill(unit, undefined, false, 'removed')
	row(world, Array(5).fill(ANIM.animationVictim), { x: 24, z: 24 }, 2.2)
})

/** One of the fallen struck down, the one at `index` along the row (or the first left standing) */
export const strike = defineCommand('animation.strike', {}, (world) => {
	const left = [...world.units.values()].filter((unit) => unit.alive && unit.def.id === ANIM.animationVictim).sort((a, b) => a.pos.x - b.pos.x)
	const unit = left[0]
	if (unit) world.kill(unit)
})

/** Walkers that go to the far side of a track and back for ever: a system on the paces example's field */
const pacing = {
	name: 'animation.pacing',
	every: 10,
	update: (world: World) => {
		if (world.map?.name !== 'Paces') return
		for (const unit of world.units.values()) {
			if (!unit.alive || unit.orders.length || !unit.def.stats.moveSpeed) continue
			unit.order('move', { x: unit.pos.x < 24 ? 36 : 12, z: unit.pos.z })
		}
	}
}

/** The waver of the layered example walking round a square for ever */
const circling = {
	name: 'animation.circling',
	every: 5,
	update: (world: World) => {
		if (world.map?.name !== 'Layers') return
		const corners = [
			{ x: 18, z: 18 },
			{ x: 30, z: 18 },
			{ x: 30, z: 30 },
			{ x: 18, z: 30 }
		]
		for (const unit of world.units.values()) {
			if (!unit.alive || unit.def.id !== ANIM.animationWaver || unit.orders.length) continue
			// the corner after the one it stands nearest
			const near = corners.reduce(
				(best, each, i) =>
					exactMath.hypot(each.x - unit.pos.x, each.z - unit.pos.z) < exactMath.hypot(corners[best]!.x - unit.pos.x, corners[best]!.z - unit.pos.z)
						? i
						: best,
				0
			)
			unit.order('move', corners[(near + 1) % corners.length]!)
		}
	}
}

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		for (const unit of units) game.unit(unit)
		game.command(raise)
		game.command(strike)
		game.system(pacing)
		game.system(circling)
	},
	examples: [
		{
			id: 'animation-clips',
			category: 'animation',
			title: 'Every clip of every character',
			summary:
				"The shared art's ten characters in a row. Pick a clip and they all play it at once (the skeletons have six of their own); slow it down, speed it up, or loop it.",
			tags: ['clips', 'playClip', 'characters', 'models', 'KayKit', 'skeletons', 'browser'],
			start: (world) => row(world, CHARACTERS.map(characterType), { x: 24, z: 24 }, 2.1),
			source: ['examples/animation/index.ts', 'examples/animation/looks.ts']
		},
		{
			id: 'animation-attacks',
			category: 'animation',
			title: 'Swings in turn, at random, two-handed',
			summary:
				"Three swordsmen at dummies, each with an attack look of its own: three swings in turn, the same three at random, and a two-handed chop and slice. The blow lands on the clip's hit, at any attack speed.",
			tags: ['attack', 'clips', 'AttackLook', 'order', 'random', 'damagePoint', 'hit mark', 'swing'],
			map: () => exampleField({ name: 'Swings', players: 2 }),
			start: (world) => {
				const types = [ANIM.animationTurns, ANIM.animationRandom, ANIM.animationTwoHanded]
				types.forEach((type, i) => {
					const x = 18 + i * 6
					// side on to the camera: the swordsman to the west, its dummy to the east
					world.spawn(type, { at: { x: x - 0.7, z: 24 }, owner: PLAYER, facing: Math.PI / 2 })
					world.spawn(UNIT.dummy, { at: { x: x + 0.7, z: 24 }, owner: ENEMY, facing: -Math.PI / 2 })
				})
			},
			source: ['examples/animation/index.ts', 'examples/animation/looks.ts']
		},
		{
			id: 'animation-blending',
			category: 'animation',
			title: 'Blending one clip into the next',
			summary:
				'A knight and a barbarian switch between the same clips, the knight blending each into the next, the barbarian snapping. Slide the blend time and pick the clips.',
			tags: ['blend', 'blends', 'BlendDef', 'transition', 'crossfade', 'clips'],
			start: (world) => row(world, [characterType('knight'), characterType('barbarian')], { x: 24, z: 24 }, 3),
			source: ['examples/animation/index.ts', 'examples/animation/looks.ts']
		},
		{
			id: 'animation-paces',
			category: 'animation',
			title: 'Feet on the ground at any pace',
			summary:
				'Three walkers at three speeds: a stroll, a walk and a run, each clip played as fast as the unit goes, so the feet keep to the ground. Turn the matching off to see them slide.',
			tags: ['walk', 'run', 'stride', 'speed', 'loop', 'foot sliding', 'moveSpeed'],
			map: () => exampleField({ name: 'Paces' }),
			start: (world) => {
				world.spawn(ANIM.animationSlow, { at: { x: 12, z: 21.5 }, owner: PLAYER })
				world.spawn(ANIM.animationJog, { at: { x: 12, z: 24 }, owner: PLAYER })
				world.spawn(ANIM.animationRun, { at: { x: 12, z: 26.5 }, owner: PLAYER })
			},
			source: ['examples/animation/index.ts', 'examples/animation/looks.ts']
		},
		{
			id: 'animation-weapons',
			category: 'animation',
			title: 'Gear in hand',
			summary:
				'A knight at a dummy, with what it holds in each hand chosen on the card: the weapon is hung from the hand bone and moves with every clip, and the swing changes with it.',
			tags: ['hold', 'weapons', 'gear', 'handslot', 'swap', 'equipment', 'looks.set'],
			map: () => exampleField({ name: 'Gear', players: 2 }),
			start: (world) => {
				world.spawn(ANIM.animationWielder, { at: { x: 23.3, z: 24 }, owner: PLAYER, facing: Math.PI / 2 })
				world.spawn(UNIT.dummy, { at: { x: 24.7, z: 24 }, owner: ENEMY, facing: -Math.PI / 2 })
			},
			source: ['examples/animation/index.ts', 'examples/animation/looks.ts']
		},
		{
			id: 'animation-deaths',
			category: 'animation',
			title: 'Deaths and what is left',
			summary:
				'Five skeletons in a row, each with a death of its own: a fall, another fall, one that keeps its body, one that shatters to pieces, one that sinks away. Strike them down one by one, and raise them again.',
			tags: ['death', 'die', 'DeathLook', 'corpse', 'shatter', 'clip', 'remains'],
			start: (world) => row(world, Array(5).fill(ANIM.animationVictim), { x: 24, z: 24 }, 2.2),
			source: ['examples/animation/index.ts', 'examples/animation/looks.ts']
		},
		{
			id: 'animation-layers',
			category: 'animation',
			title: 'Upper body, lower body',
			summary:
				'A mage walks round a square while the card plays a clip on its upper body alone: the legs keep walking under a cast, a throw or a wave. Or play it on the whole body to see the difference.',
			tags: ['mask', 'layer', 'upper body', 'ClipMask', 'playClip', 'additive', 'walk'],
			map: () => exampleField({ name: 'Layers' }),
			start: (world) => world.spawn(ANIM.animationWaver, { at: { x: 18, z: 18 }, owner: PLAYER }),
			source: ['examples/animation/index.ts', 'examples/animation/looks.ts']
		}
	]
}
