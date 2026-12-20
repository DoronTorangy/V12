/**
 * The examples of moves made in code, on the rules' side (`ExampleCategory`): the units they move and what keeps those
 * units busy. The rules only say where a unit goes; how it moves on the screen (a head that turns, a hop, a wobble,
 * a bank into a turn) is the client's alone, in `./looks.ts`, and the same on every screen without being sent
 */
import { defineCommand, defineIds, type Game, type UnitTypeDef, type Vec2, type World, exactMath } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../common/units'
import { type ExampleCategory, exampleField } from '../define'

/** The category's units */
export const MOVE = defineIds(
	'customAnimationKnight',
	'customAnimationSlime',
	'customAnimationWaddler',
	'customAnimationJelly',
	'customAnimationBrute',
	'customAnimationGlider',
	'customAnimationAdept'
)

const units: UnitTypeDef[] = [
	// stands still: its head, its arm are the client's to turn
	{ id: MOVE.customAnimationKnight, name: 'Knight', kind: 'unit', radius: 0.45, stats: { health: 500, moveSpeed: 0 }, sight: 6 },
	{ id: MOVE.customAnimationSlime, name: 'Slime', kind: 'unit', radius: 0.4, stats: { health: 200, moveSpeed: 2.6 }, sight: 6 },
	{ id: MOVE.customAnimationWaddler, name: 'Waddler', kind: 'unit', radius: 0.45, stats: { health: 200, moveSpeed: 2.2 }, sight: 6 },
	// takes blows and heals them at once: what wobbles when it is hit
	{ id: MOVE.customAnimationJelly, name: 'Jelly', kind: 'unit', radius: 0.6, stats: { health: 2000, healthRegen: 400, moveSpeed: 0 }, sight: 4 },
	{
		id: MOVE.customAnimationBrute,
		name: 'Brute',
		kind: 'unit',
		radius: 0.5,
		stats: { health: 800, attackDamage: 30, attackSpeed: 0.7, attackRange: 0.6, moveSpeed: 0 },
		sight: 5,
		attacks: [{ damagePoint: 0.4, acquisitionRange: 3 }]
	},
	{ id: MOVE.customAnimationGlider, name: 'Glider', kind: 'unit', radius: 0.6, flying: true, stats: { health: 300, moveSpeed: 7 }, sight: 10 },
	{ id: MOVE.customAnimationAdept, name: 'Adept', kind: 'unit', radius: 0.45, stats: { health: 300, moveSpeed: 3 }, sight: 6 }
]

/** The middle of the examples' fields */
const MIDDLE: Vec2 = { x: 24, z: 24 }

/** A point a little way from the middle, a different one for each unit and each time, the same on every screen (the world's random) */
const somewhere = (world: World, reach: number): Vec2 => {
	const angle = world.rng.next() * Math.PI * 2
	const away = Math.sqrt(world.rng.next()) * reach
	return { x: MIDDLE.x + exactMath.cos(angle) * away, z: MIDDLE.z + exactMath.sin(angle) * away }
}

/** The way round the flight example's field: a figure of eight, which the glider follows for ever */
export const FIGURE_EIGHT: Vec2[] = Array.from({ length: 16 }, (_, i) => {
	const t = (i / 16) * Math.PI * 2
	return { x: MIDDLE.x + exactMath.sin(t) * 14, z: MIDDLE.z + exactMath.sin(t * 2) * 7 }
})

/**
 * What keeps the category's walkers walking, a few times a second: the slimes and waddlers to somewhere near the
 * middle once they stand, and the glider on to the next point of its figure of eight as it nears the one it flies to
 */
const wandering = {
	name: 'customAnimation.wandering',
	every: 6,
	update: (world: World) => {
		for (const unit of world.units.values()) {
			if (!unit.alive) continue
			const type = unit.def.id
			if (type === MOVE.customAnimationGlider) {
				// the point it is nearest, and on to the one after: it never stops, and never turns back
				const goal = unit.orders[0]?.init.point as Vec2 | undefined
				if (goal && exactMath.hypot(goal.x - unit.pos.x, goal.z - unit.pos.z) > 3) continue
				let near = 0
				FIGURE_EIGHT.forEach((each, i) => {
					if (
						exactMath.hypot(each.x - unit.pos.x, each.z - unit.pos.z) <
						exactMath.hypot(FIGURE_EIGHT[near]!.x - unit.pos.x, FIGURE_EIGHT[near]!.z - unit.pos.z)
					)
						near = i
				})
				unit.order('move', FIGURE_EIGHT[(near + 1) % FIGURE_EIGHT.length]!)
				continue
			}
			if (
				(type === MOVE.customAnimationSlime || type === MOVE.customAnimationWaddler || type === MOVE.customAnimationAdept) &&
				!unit.orders.length &&
				world.rng.next() < 0.25
			)
				unit.order('move', somewhere(world, type === MOVE.customAnimationAdept ? 6 : 10))
		}
	}
}

/** More adepts for the renderer example, each popping in where it is put */
export const summon = defineCommand('customAnimation.summon', {}, (world, player) => {
	for (let i = 0; i < 3; i++) world.spawn(MOVE.customAnimationAdept, { at: somewhere(world, 6), owner: player })
})

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		for (const unit of units) game.unit(unit)
		game.system(wandering)
		game.command(summon)
	},
	examples: [
		{
			id: 'custom-animation-look-at',
			category: 'custom-animation',
			title: 'A head that follows the pointer',
			summary:
				'A knight whose head and chest turn to look at the ground under the pointer, over whatever clip it plays: its bones turned in code after the clip has posed them, every frame. Move the pointer about.',
			tags: ['bones', 'look at', 'head', 'skeleton', 'pointer', 'procedural', 'afterClips'],
			start: (world) => world.spawn(MOVE.customAnimationKnight, { at: MIDDLE, owner: PLAYER, facing: Math.PI }),
			source: ['examples/custom-animation/index.ts', 'examples/custom-animation/looks.ts', 'examples/custom-animation/pointerBones.ts']
		},
		{
			id: 'custom-animation-reach',
			category: 'custom-animation',
			title: 'Reaching for it',
			summary:
				'A knight reaches its sword arm for a glowing orb that floats about it: the upper and lower arm turned toward the orb each frame, as a simple IK does. Let the orb follow the pointer, or wander on its own.',
			tags: ['IK', 'inverse kinematics', 'reach', 'bones', 'arm', 'procedural', 'aim'],
			start: (world) => world.spawn(MOVE.customAnimationKnight, { at: MIDDLE, owner: PLAYER, facing: Math.PI }),
			source: ['examples/custom-animation/index.ts', 'examples/custom-animation/looks.ts', 'examples/custom-animation/pointerBones.ts']
		},
		{
			id: 'custom-animation-hop',
			category: 'custom-animation',
			title: 'Hops, squash and stretch',
			summary:
				"Slimes with no clips at all, made of a few solids, that hop where they go: stretched as they leave the ground, squashed as they land. The look's `pose` moves them each frame; slide how squashy they are.",
			tags: ['squash', 'stretch', 'hop', 'pose', 'procedural', 'shapes', 'no clips'],
			start: (world) => {
				for (let i = 0; i < 12; i++) world.spawn(MOVE.customAnimationSlime, { at: somewhere(world, 9), owner: PLAYER })
			},
			source: ['examples/custom-animation/index.ts', 'examples/custom-animation/looks.ts']
		},
		{
			id: 'custom-animation-waddle',
			category: 'custom-animation',
			title: 'A walk with no clips',
			summary:
				'Little creatures of a few solids that waddle: rocking from foot to foot, bobbing in step, leaning into their turns, as fast as they go. No model and no clips: they are a few solids on purpose, and moved in code alone.',
			tags: ['walk', 'bob', 'lean', 'waddle', 'pose', 'procedural', 'shapes'],
			start: (world) => {
				for (let i = 0; i < 10; i++) world.spawn(MOVE.customAnimationWaddler, { at: somewhere(world, 9), owner: PLAYER })
			},
			source: ['examples/custom-animation/index.ts', 'examples/custom-animation/looks.ts']
		},
		{
			id: 'custom-animation-springs',
			category: 'custom-animation',
			title: 'Springs: a wobble when hit',
			summary:
				'Jellies of a few solids, no model, that wobble when a brute hits them: each blow pushes a spring, which sways it away and back until it settles. Make the springs stiffer or looser, and damp them more or less.',
			tags: ['spring', 'wobble', 'jiggle', 'hit reaction', 'pose', 'damping', 'procedural'],
			map: () => exampleField({ name: 'Springs', players: 2 }),
			start: (world) => {
				// side on to the camera: each brute to the west of its jelly, facing it
				for (let i = 0; i < 3; i++) {
					const x = 18.5 + i * 6
					world.spawn(MOVE.customAnimationJelly, { at: { x: x + 0.9, z: 24 }, owner: ENEMY, facing: 0 })
					world.spawn(MOVE.customAnimationBrute, { at: { x: x - 0.9, z: 24 }, owner: PLAYER, facing: Math.PI / 2 })
				}
			},
			source: ['examples/custom-animation/index.ts', 'examples/custom-animation/looks.ts']
		},
		{
			id: 'custom-animation-flight',
			category: 'custom-animation',
			title: 'Banking through a figure of eight',
			summary:
				"A glider of a few solids flies a figure of eight for ever, banking into each turn as hard as it turns, pitching as it climbs and falls, with a trail behind. The rules fly it from point to point; the banking is the look's `pose`.",
			tags: ['flying', 'bank', 'path', 'pose', 'altitude', 'trail', 'procedural'],
			start: (world) => world.spawn(MOVE.customAnimationGlider, { at: FIGURE_EIGHT[0]!, owner: PLAYER }),
			source: ['examples/custom-animation/index.ts', 'examples/custom-animation/looks.ts']
		},
		{
			id: 'custom-animation-renderer',
			category: 'custom-animation',
			title: 'A renderer of your own',
			summary:
				"Runes that orbit every adept, drawn by a renderer of the game's own (`GameView.renderers`): told of each unit as it comes and goes, moved every frame, popping in with a tween. Summon more.",
			tags: ['renderer', 'FeatureRenderer', 'orbit', 'tween', 'kit', 'per frame'],
			start: (world) => {
				for (let i = 0; i < 3; i++) world.spawn(MOVE.customAnimationAdept, { at: somewhere(world, 5), owner: PLAYER })
			},
			source: ['examples/custom-animation/index.ts', 'examples/custom-animation/looks.ts', 'examples/custom-animation/runes.ts']
		}
	]
}
