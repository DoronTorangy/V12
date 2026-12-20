/**
 * The cinematics examples on the rules' side: their list entries, maps and starts, and the little the rules do for them.
 * A cinematic is the screen's (`src/examples/cinematics/looks.ts` plays them): it reads the game and changes it only by
 * commands, like the player. So the rules here are the commands a scene sends (walk there, fight), the units the
 * scenes need, and one cinematic the rules play themselves, as a unit walks into a ring (`playCinematic`)
 */
import {
	defineCommand,
	defineComponent,
	defineIds,
	exactMath,
	type Game,
	id,
	playCinematic,
	point,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { PLAYER, ENEMY, UNIT } from '../common/units'
import type { ExampleCategory } from '../define'
import { ROAD_END, SQUARE, villageMap } from './village'

/** The cinematics examples' own unit types */
export const CINE = defineIds('cinematics.raider', 'cinematics.villager')

const units: UnitTypeDef[] = [
	{
		// a raider of the scene: quick to fall, so that the fight is over in a few blows
		id: CINE['cinematics.raider'],
		name: 'Raider',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 110, attackDamage: 8, attackSpeed: 1.2, attackRange: 0.5, armor: 2, moveSpeed: 3.8 },
		sight: 9,
		attacks: [{ damagePoint: 0.45, acquisitionRange: 3 }]
	},
	{
		// someone of the village, standing about: what a flythrough flies over
		id: CINE['cinematics.villager'],
		name: 'Villager',
		kind: 'unit',
		radius: 0.4,
		stats: { health: 150, moveSpeed: 2.6 },
		sight: 8
	}
]

/** What each example's map is called: its rules tell their own world by it (`world.map.name`) */
export const MAPS = { flythrough: 'Village', scene: 'Raid', screen: 'Square', trigger: 'Shrine', files: 'Tour', control: 'Transport' } as const

/** The ring of stones the trigger example's cinematic plays at, and the cinematic's id (the view's, `cinematics.defs`) */
export const SHRINE = { x: 24, z: 33, radius: 2.5 }
export const SHRINE_CINEMATIC = 'cinematics.shrine'

/** Villagers about the square, some at the fire, some at the market and the well */
function villagers(world: World): void {
	const spots = [
		[22, 24.5, 0.8],
		[26, 24.6, -0.8],
		[24, 28.3, Math.PI],
		[20.5, 28.8, 2.2],
		[28.3, 29.5, -1.2],
		[29.6, 23.4, -0.6]
	]
	for (const [x, z, facing] of spots) world.spawn(CINE['cinematics.villager'], { at: { x, z }, owner: PLAYER, facing })
}

/** The raid's units: the knight at the end of the road, three raiders at the bonfire, the villagers fled */
function raid(world: World): void {
	world.spawn(UNIT.knight, { at: { x: ROAD_END.x, z: ROAD_END.z + 4 }, owner: PLAYER, facing: 0, name: 'hero' })
	const raiders = [
		[SQUARE.x - 2, SQUARE.z - 3],
		[SQUARE.x + 2, SQUARE.z - 3.4],
		[SQUARE.x, SQUARE.z - 1.6]
	]
	raiders.forEach(([x, z], i) => world.spawn(CINE['cinematics.raider'], { at: { x, z }, owner: ENEMY, facing: Math.PI, name: `raider${i + 1}` }))
}

/** Takes every unit away */
function clear(world: World): void {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
}

/** A scene's walk: a unit sent to a spot, whoever's it is (a cinematic directs everyone) */
export const walk = defineCommand('cinematics.walk', { unit: id, to: point }, (world, _player, command) => {
	world.get(command.unit)?.order('move', command.to)
})

/** The raid's fight: the knight and the raiders at each other */
export const fight = defineCommand('cinematics.fight', {}, (world) => {
	const hero = world.named('hero')
	if (!hero?.alive) return
	for (const unit of world.units.values()) {
		if (!unit.alive || unit.def.id !== CINE['cinematics.raider']) continue
		unit.order('attack', hero)
	}
	const first = [...world.units.values()].find((unit) => unit.alive && unit.def.id === CINE['cinematics.raider'])
	if (first) hero.order('attack', first)
})

/** Lays the raid out again, as at the start */
export const resetRaid = defineCommand('cinematics.resetRaid', {}, (world) => {
	clear(world)
	raid(world)
})

/** Whether the shrine's cinematic has played since the knight last stood back on the road */
const shrineSeen = defineComponent<{ seen: boolean }>({ id: 'cinematics.shrineSeen', default: () => ({ seen: false }) })

/**
 * The trigger: the first time the knight walks into the ring of stones, the rules play the shrine's cinematic for
 * its owner, the game held while it plays. Every map plays this game, so it checks the map is the trigger example's.
 * (A region of a map can say the same with no code: `MapRegion.cinematic`)
 */
const shrineTrigger = {
	name: 'cinematics.shrineTrigger',
	every: 3,
	update(world: World) {
		if (world.map.name !== MAPS.trigger || world.state(shrineSeen).seen) return
		const hero = world.named('hero')
		if (!hero?.alive || exactMath.hypot(hero.pos.x - SHRINE.x, hero.pos.z - SHRINE.z) > SHRINE.radius) return
		world.setState(shrineSeen, { seen: true })
		hero.order('stop')
		playCinematic(world, SHRINE_CINEMATIC, { to: hero.owner, hold: true, params: { hero: hero.id } })
	}
}

/** The knight back on the road, the shrine ready to play again */
export const resetShrine = defineCommand('cinematics.resetShrine', {}, (world) => {
	world.setState(shrineSeen, { seen: false })
	const hero = world.named('hero')
	if (!hero?.alive) return
	hero.order('stop')
	hero.moveTo(ROAD_END.x, ROAD_END.z + 6)
})

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		for (const unit of units) game.unit(unit)
		game.component(shrineSeen)
		game.system(shrineTrigger)
		game.command(walk)
		game.command(fight)
		game.command(resetRaid)
		game.command(resetShrine)
	},
	examples: [
		{
			id: 'cinematics-flythrough',
			category: 'cinematics',
			title: 'A flythrough',
			summary:
				'The camera flies over the village in one smooth move through a few shots, along the road on a rail, or round the bonfire. Press a button to fly; Esc skips.',
			tags: ['camera', 'shot', 'rail', 'path', 'orbit', 'flyover', 'cut.shot', 'cut.rail', 'cut.orbit'],
			map: () => villageMap(MAPS.flythrough, 1),
			start: (world) => villagers(world),
			source: ['examples/cinematics/index.ts', 'examples/cinematics/looks.ts', 'examples/cinematics/village.ts']
		},
		{
			id: 'cinematics-scene',
			category: 'cinematics',
			title: 'A scene with actors',
			summary:
				'A knight walks up the road, raiders at the bonfire taunt him, he answers, and they fight: units given orders by the cinematic, lines said, and the camera cutting between them.',
			tags: ['timeline', 'actors', 'walk', 'fight', 'talk', 'camera cuts', 'follow', 'say', 'commands'],
			map: () => villageMap(MAPS.scene),
			start: (world) => raid(world),
			source: ['examples/cinematics/index.ts', 'examples/cinematics/looks.ts']
		},
		{
			id: 'cinematics-screen',
			category: 'cinematics',
			title: 'Bars, fades and titles',
			summary:
				'What a cinematic does to the frame: letterbox bars, a fade to black, a title card, a vignette, a cold grade, slow motion and transitions between shots. Each button plays a short one.',
			tags: ['letterbox', 'fade', 'title card', 'vignette', 'grade', 'transition', 'iris', 'wipe', 'dissolve', 'slow motion', 'screen'],
			map: () => villageMap(MAPS.screen, 1),
			start: (world) => villagers(world),
			source: ['examples/cinematics/index.ts', 'examples/cinematics/looks.ts']
		},
		{
			id: 'cinematics-trigger',
			category: 'cinematics',
			title: 'Walk in, watch, play on',
			summary:
				'Walk the knight (selected) into the ring of stones north of the fire: the rules play a cinematic, the game held, and give the player the knight back after. Again puts him on the road.',
			tags: ['trigger', 'region', 'playCinematic', 'hold', 'gameplay', 'return control', 'area'],
			map: () => villageMap(MAPS.trigger, 1),
			start: (world) => {
				world.spawn(UNIT.knight, { at: { x: ROAD_END.x, z: ROAD_END.z + 6 }, owner: PLAYER, facing: 0, name: 'hero' })
				villagers(world)
			},
			source: ['examples/cinematics/index.ts', 'examples/cinematics/looks.ts']
		},
		{
			id: 'cinematics-files',
			category: 'cinematics',
			title: 'From a file, or in code',
			summary:
				'One tour of the village made twice: as data, a file the editor’s Cinematic panel writes (lanes of keys and clips), and as a script, an async function given a cut. Play either; they look alike.',
			tags: ['json', 'file', 'readCinematic', 'CinematicDef', 'lanes', 'script', 'code', 'editor'],
			map: () => villageMap(MAPS.files, 1),
			start: (world) => villagers(world),
			source: ['examples/cinematics/index.ts', 'examples/cinematics/looks.ts', 'examples/cinematics/tour.json']
		},
		{
			id: 'cinematics-control',
			category: 'cinematics',
			title: 'Pause, seek, skip',
			summary: 'A cinematic on its own clock: pause it, jump to a moment, slow it down, skip it (or make it unskippable), and read how it ended.',
			tags: ['skip', 'pause', 'seek', 'rate', 'clock', 'Playing', 'outcome', 'skippable', 'Esc'],
			map: () => villageMap(MAPS.control, 1),
			start: (world) => villagers(world),
			source: ['examples/cinematics/index.ts', 'examples/cinematics/looks.ts']
		}
	]
}
