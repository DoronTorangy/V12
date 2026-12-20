/**
 * The construction examples on the rules' side: workers who build, buildings that go up as they work (`construction:
 * 'builder'`), a speed for all of it, sites paused, called off and repaired, a hall upgraded where it stands, a town
 * laid out and built. How each building looks as it rises (grows, rises, fades in, is revealed, stands in scaffolding)
 * is its look's `construction` (`./looks.ts`)
 */
import {
	cancelConstructionCommand,
	defineCommand,
	defineComponent,
	defineTimer,
	type Entity,
	type Game,
	number,
	text,
	underConstruction,
	type UnitTypeDef,
	upgradeBuildingCommand,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleCategory, type ExampleDef, exampleField } from '../define'

/** The construction examples' own unit types */
export const C = {
	worker: 'constructionWorker',
	hall: 'constructionHall',
	keep: 'constructionKeep',
	castle: 'constructionCastle',
	barracks: 'constructionBarracks',
	tower: 'constructionTower',
	house: 'constructionHouse',
	temple: 'constructionTemple',
	farm: 'constructionFarm',
	mill: 'constructionMill',
	fortress: 'constructionFortress'
} as const

/** How fast everything goes up, 1 as its `buildTime` says: what the Build speed slider sets */
const speed = defineComponent<{ factor: number }>({ id: 'construction.speed', default: () => ({ factor: 1 }) })

/** How fast a site goes up with so many builders: the first counts whole, every other one half, times the example's speed */
const rate = (builders: number, world: World) => (builders > 0 ? 1 + (builders - 1) * 0.5 : 0) * world.state(speed).factor

const building = (id: string, name: string, size: number, buildTime: number, health: number, own: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name,
	kind: 'building',
	radius: size / 2,
	footprint: { w: size, d: size },
	sight: 6,
	stats: { health, armor: 3 },
	// a worker stays and works on it; more workers, faster
	construction: 'builder',
	buildTime,
	buildRate: rate,
	...own
})

const types: UnitTypeDef[] = [
	{
		id: C.worker,
		name: 'Worker',
		kind: 'unit',
		radius: 0.4,
		sight: 8,
		stats: { health: 220, moveSpeed: 4.5 },
		// what it puts down: every building here. A unit that builds can repair too
		builds: [C.hall, C.barracks, C.tower, C.house, C.temple, C.farm, C.mill, C.fortress]
	},
	building(C.hall, 'Town hall', 4, 30, 2000, { upgradesTo: C.keep }),
	building(C.keep, 'Keep', 4, 10, 2600, { upgradesTo: C.castle }),
	building(C.castle, 'Castle', 4, 12, 3400),
	building(C.barracks, 'Barracks', 3, 18, 1200),
	building(C.tower, 'Watch tower', 2, 14, 700),
	building(C.house, 'House', 2, 10, 500),
	building(C.temple, 'Temple', 3, 24, 1400),
	building(C.farm, 'Farm', 3, 12, 600),
	building(C.mill, 'Windmill', 3, 16, 800),
	building(C.fortress, 'Fortress', 4, 28, 2400)
]

// ---- helpers the examples share

/** A worker of the player's, put down beside a point */
const worker = (world: World, at: Vec2): Entity => world.spawn(C.worker, { at, owner: PLAYER })

/** A site of the player's, put down at a point: at `progress` of the way already, nobody working on it yet */
function site(world: World, type: string, at: Vec2, progress = 0): Entity {
	const made = world.spawn(type, { at, owner: PLAYER, underConstruction: true })
	if (progress > 0) setProgress(world, made, progress)
	return made
}

/** Puts a site at a share of the way, and its health with it: what it would be had it been built so far */
function setProgress(world: World, entity: Entity, progress: number): void {
	const state = underConstruction(entity)
	if (!state) return
	state.progress = Math.min(0.999, Math.max(0, progress))
	const start = world.settings.production.constructionHealth
	entity.health = Math.max(1, entity.maxHealth * (start + (1 - start) * state.progress))
}

/** The sites still going up, left to right */
const sites = (world: World) =>
	world
		.query({ kinds: ['building'], owner: PLAYER })
		.filter((each) => underConstruction(each))
		.sort((a, b) => a.pos.x - b.pos.x)

/** Takes away everything an example put down */
function clear(world: World): void {
	for (const each of [...world.entities.values()]) if (each.alive) world.kill(each, undefined, false, 'removed')
}

// ---- the examples' layouts

/** Five sites in a row, each going up its own way, a worker at each */
function row(world: World): void {
	const kinds = [C.barracks, C.tower, C.house, C.temple, C.fortress]
	kinds.forEach((type, i) => {
		const x = 8 + i * 8
		const made = site(world, type, { x, z: 24 })
		worker(world, { x: x - 1, z: 20.5 }).order('construct', made)
	})
}

/** A hall to be, and six workers waiting by it */
function yard(world: World): void {
	site(world, C.fortress, { x: 24, z: 26 })
	for (let i = 0; i < 6; i++) worker(world, { x: 19 + i * 2, z: 17 })
}

/** The same building six times, each further along: 0, a fifth, two fifths… and one finished */
function stages(world: World): void {
	for (let i = 0; i < 6; i++) {
		const at = { x: 6 + i * 7.2, z: 24 }
		if (i === 5) world.spawn(C.fortress, { at, owner: PLAYER })
		else site(world, C.fortress, at, i * 0.2)
	}
}

/** A barracks that is burning, and three workers to mend it */
function burning(world: World): void {
	world.spawn(C.barracks, { at: { x: 24.5, z: 26.5 }, owner: PLAYER })
	for (let i = 0; i < 3; i++) worker(world, { x: 21 + i * 3, z: 19 })
	// set alight a moment after it stands: the screen has drawn it by then, to put the fire on
	world.timers.after(1.5, alight)
}

/** Every building of the player's hurt to an eighth of its health, with a blast on it */
const alight = defineTimer({ id: 'construction.alight', run: (world) => hurtTo(world, 0.12) })

function hurtTo(world: World, share: number): void {
	for (const each of world.query({ kinds: ['building'], owner: PLAYER })) {
		each.health = Math.max(1, Math.min(each.health, each.maxHealth * share))
		world.fx('explosion', { at: each.pos, params: { size: 0.6, scorch: false } })
	}
}

/** A town hall, standing, to upgrade into a keep and then a castle */
function hall(world: World): void {
	world.spawn(C.hall, { at: { x: 24, z: 26 }, owner: PLAYER })
	for (let i = 0; i < 2; i++) worker(world, { x: 22 + i * 3, z: 20 })
}

/** Where the town's buildings go, in the order they are built: a hall in the middle, the rest round it */
const TOWN: [string, number, number][] = [
	[C.hall, 24, 24],
	[C.house, 18, 19],
	[C.house, 30, 19],
	[C.farm, 15.5, 27.5],
	[C.farm, 32.5, 27.5],
	[C.barracks, 18.5, 32.5],
	[C.house, 24, 33],
	[C.temple, 29.5, 33.5],
	[C.tower, 13, 18],
	[C.tower, 35, 18],
	[C.mill, 10.5, 32.5],
	[C.house, 36, 24],
	[C.house, 12, 24],
	[C.tower, 13, 38],
	[C.tower, 35, 38],
	[C.fortress, 37, 33]
]

/** Workers in the middle of an empty field, a town to be laid out round them */
function town(world: World): void {
	for (let i = 0; i < 10; i++) worker(world, { x: 20 + (i % 5) * 2, z: 12 + Math.floor(i / 5) * 1.6 })
}

/** Each example's layout, by its id */
const LAYOUTS: Record<string, (world: World) => void> = {
	'construction-motions': row,
	'construction-workers': yard,
	'construction-stages': stages,
	'construction-repair': burning,
	'construction-upgrade': hall,
	'construction-town': town
}

// ---- commands, sent by the examples' buttons

/** How fast everything goes up, from a quarter to eight times */
export const setSpeed = defineCommand('construction.speed', { factor: number }, (world, _player, { factor }) => {
	world.setState(speed, { factor: Math.min(8, Math.max(0.1, factor)) })
})

/** Workers sent to the first site still going up: `count` more of those idle, or all (0) */
export const sendWorkers = defineCommand('construction.send', { count: number }, (world, _player, { count }) => {
	const target = sites(world)[0]
	if (!target) return
	const idle = world.query({ type: C.worker, owner: PLAYER, sort: 'nearest', near: target }).filter((each) => each.currentOrder?.type !== 'construct')
	for (const each of count > 0 ? idle.slice(0, count) : idle) each.order('construct', target)
})

/** Every worker stops: the sites stand where they got to */
export const stopWork = defineCommand('construction.stop', {}, (world) => {
	for (const each of world.query({ type: C.worker, owner: PLAYER })) each.order('stop')
})

/** The first site called off, as its Cancel button would (the engine's `cancelConstruction`): it folds into the ground */
export const callOff = defineCommand('construction.cancel', {}, (world, player) => {
	const target = sites(world)[0]
	if (target) cancelConstructionCommand.execute(world, player, { building: target.id })
})

/** Every site put at a share of the way (the Progress slider) */
export const progressAll = defineCommand('construction.progress', { share: number }, (world, _player, { share }) => {
	for (const each of sites(world)) setProgress(world, each, share)
})

/** The workers told to mend every hurt building of the player's */
export const repairAll = defineCommand('construction.repair', {}, (world) => {
	const hurt = world.query({ kinds: ['building'], owner: PLAYER }).filter((each) => !underConstruction(each) && each.health < each.maxHealth)
	if (!hurt.length) return
	for (const each of world.query({ type: C.worker, owner: PLAYER })) each.order('repair', hurt[0])
})

/** Every building of the player's hurt down to a share of its health */
export const hurtAll = defineCommand('construction.hurt', { share: number }, (world, _player, { share }) => hurtTo(world, share))

/** The hall upgraded into a keep, the keep into a castle, as its card's button would (the engine's `upgradeBuilding`) */
export const upgrade = defineCommand('construction.upgrade', {}, (world, player) => {
	const standing = world.query({ type: [C.hall, C.keep], owner: PLAYER, limit: 1 })[0]
	if (standing) upgradeBuildingCommand.execute(world, player, { building: standing.id, into: undefined })
})

/** The town laid out: each worker given its share of the plan, one after another (queued `build` orders) */
export const buildTown = defineCommand('construction.town', {}, (world) => {
	const workers = world.query({ type: C.worker, owner: PLAYER })
	if (!workers.length) return
	// each its share of the plan, in turn: the first the hall, the others a house, a farm… and on to the next
	TOWN.forEach(([type, x, z], i) => {
		const builder = workers[i % workers.length]
		builder.order('build', { unitType: type, point: { x, z } }, { queue: true })
	})
})

/** Takes everything away and lays the example out again */
export const relay = defineCommand('construction.relay', { example: text }, (world, _player, { example }) => {
	const layout = LAYOUTS[example]
	if (!layout) return
	clear(world)
	layout(world)
})

const example = (id: string, title: string, summary: string, tags: string[]): ExampleDef => ({
	id,
	category: 'construction',
	title,
	summary,
	tags,
	map: () => exampleField({ name: title }),
	start: (world) => {
		world.setState(speed, { factor: 1 })
		LAYOUTS[id]?.(world)
	},
	source: ['examples/construction/index.ts', 'examples/construction/looks.ts']
})

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		for (const type of types) game.unit(type)
		game.component(speed)
		game.timer(alight)
		for (const command of [setSpeed, sendWorkers, stopWork, callOff, progressAll, repairAll, hurtAll, upgrade, buildTown, relay])
			game.command(command)
	},
	examples: [
		example(
			'construction-motions',
			'Five ways to go up',
			'Five buildings going up side by side, a worker hammering at each: one grows out of the ground, one rises, one fades in, one is revealed by a glowing cut, and one stands in scaffolding until it is done.',
			['construction', 'build', 'grow', 'rise', 'fade', 'reveal', 'scaffold', 'stages', 'speed']
		),
		example(
			'construction-workers',
			'Workers at a site',
			'A fortress to be built and six workers. Send them one at a time and watch it go faster with each; stop them and it waits where it got to; cancel it and it folds back into the ground.',
			['construction', 'workers', 'builders', 'pause', 'cancel', 'refund']
		),
		example(
			'construction-stages',
			'Every stage at once',
			'The same fortress six times, each further along: dug earth, low scaffolding, high scaffolding, the building rising inside it, and finished. Drag Progress to move them all.',
			['construction', 'stages', 'scaffold', 'progress']
		),
		example(
			'construction-repair',
			'Repair a burning barracks',
			'A barracks is burning down. Send the workers to repair it: its health comes back as they hammer, the fire goes out under a quarter and the smoke over a half.',
			['repair', 'damaged', 'fire', 'smoke', 'workers']
		),
		example(
			'construction-upgrade',
			'Hall, keep, castle',
			'A town hall upgraded where it stands: scaffolding goes up round it, and it comes out a keep; upgrade again for a castle. It keeps working all the while.',
			['upgrade', 'morph', 'hall', 'keep', 'castle', 'scaffold']
		),
		example(
			'construction-town',
			'A whole town',
			'Ten workers lay out a town: a hall first, then houses, farms, a barracks, a temple, towers and a mill, each worker going from one to the next. Speed it up to watch it all rise.',
			['town', 'build order', 'workers', 'queue', 'city', 'construction']
		)
	]
}
