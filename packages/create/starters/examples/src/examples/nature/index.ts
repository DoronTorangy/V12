/**
 * The nature examples on the rules' side: their list entries, maps and starts, and what they add to the game
 * (`ExampleCategory`): a layer of grass (`./grass.ts`) with the foliage pack (it hides, burns, is crushed and grows
 * back), trees that burn (the burning pack), and commands that change the wind and the weather for every player and
 * light, put out and grow back a fire. The maps are made in code (`./maps.ts`)
 */
import {
	burningOf,
	burningPack,
	defineCommand,
	defineComponent,
	type Entity,
	foliagePack,
	type Game,
	gust,
	ignite,
	isBurning,
	number,
	oneOf,
	putOut,
	regrow,
	setAlight,
	stopFire,
	type World,
	exactMath
} from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import type { ExampleCategory } from '../define'
import { deadTree, GRASS, grassLayer, tree, TREE, DEAD_TREE } from './grass'
import { type At, plant } from './land'
import {
	FIRE_START,
	fireMap,
	fireTrees,
	forestMap,
	forestTrees,
	GLADE,
	hillsMap,
	hillsTrees,
	lakeMap,
	lakeTrees,
	MEADOW_EAST,
	MEADOW_WEST,
	meadowMap,
	meadowTrees,
	valleyAt,
	valleyMap,
	valleyTrees,
	SQUARE,
	villageMap,
	villageTrees
} from './maps'
import { WEATHER, type WeatherKind } from './weather'

/** Whether a thing is one of the nature examples' trees */
const isTree = (entity: Entity) => entity.alive && (entity.def.id === TREE || entity.def.id === DEAD_TREE)

/** Every tree standing in the world */
const treesOf = (world: World): Entity[] => [...world.units.values()].filter(isTree)

// ---- commands: what a control of the card asks of the rules, for every player to see

/** The wind for everyone: which way it blows (degrees from north, clockwise) and how hard (0 to 1), eased in over 2 s */
export const setWind = defineCommand('nature.wind', { around: number, strength: number }, (world, _player, { around, strength }) => {
	world.setEnvironment({ wind: { around, strength: Math.max(0, Math.min(1, strength)), gusts: 0.5 } }, { over: 2 })
})

/** A gust out from a point: the grass and the trees' grass round it bend away, then stand again */
export const blowGust = defineCommand('nature.gust', { x: number, z: number }, (world, _player, { x, z }) => {
	gust(world, { x, z }, { radius: 9, strength: 1.6, lasts: 1.2 })
})

/** The weather for everyone, eased in over 4 s: clear, rain, a storm or snow, and how much falls */
export const setWeather = defineCommand(
	'nature.weather',
	{ kind: oneOf('clear', 'rain', 'storm', 'snow'), amount: number },
	(world, _player, { kind, amount }) => {
		world.setEnvironment(WEATHER[kind as WeatherKind](Math.max(0, Math.min(1, amount))), { over: 4 })
	}
)

/** Sets the grass alight round a point, and the nearest tree to it */
export const lightFire = defineCommand('nature.ignite', { x: number, z: number }, (world, _player, { x, z }) => {
	ignite(world, GRASS, { kind: 'circle', x, z, radius: 1.8 })
	const nearest = treesOf(world).sort((a, b) => exactMath.hypot(a.pos.x - x, a.pos.z - z) - exactMath.hypot(b.pos.x - x, b.pos.z - z))[0]
	if (nearest && exactMath.hypot(nearest.pos.x - x, nearest.pos.z - z) < 4) setAlight(world, nearest)
})

/** Sets the wood alight: the trees nearest a point, a few of them */
export const lightWood = defineCommand('nature.lightWood', { x: number, z: number }, (world, _player, { x, z }) => {
	const near = treesOf(world).sort((a, b) => exactMath.hypot(a.pos.x - x, a.pos.z - z) - exactMath.hypot(b.pos.x - x, b.pos.z - z))
	for (const each of near.slice(0, 3)) setAlight(world, each)
})

/** Puts every fire out: the grass stops burning where it is, the trees stand charred as far as they burnt */
export const douse = defineCommand('nature.douse', {}, (world) => {
	stopFire(world, GRASS)
	for (const each of treesOf(world)) if (isBurning(each)) putOut(world, each)
})

/**
 * Grows it all back over 8 seconds: the grass burnt, cut or crushed rises again (`regrow`), and trees stand again
 * where the map had them, the charred ones new. Each example that burns says where its trees stand (`replant`)
 */
export const growBack = defineCommand('nature.regrow', {}, (world) => {
	stopFire(world, GRASS)
	const { width, depth } = world.terrain
	regrow(world, GRASS, { kind: 'rect', x: 0, z: 0, width, depth }, { over: 8 })
	for (const each of treesOf(world)) {
		if (isBurning(each)) putOut(world, each)
		if ((burningOf(world, each)?.share ?? 0) > 0) world.kill(each, undefined, false, 'removed')
	}
	const standing = new Set(treesOf(world).map((each) => Math.floor(each.pos.z) * width + Math.floor(each.pos.x)))
	const places = world.state(replant).places.filter((at) => !standing.has(Math.floor(at.z) * width + Math.floor(at.x)))
	plant(world, places)
})

/** Where the trees of a world that burns stood as it started: what `growBack` plants again. Kept in the world, so a save keeps it */
const replant = defineComponent<{ places: At[] }>({ id: 'nature.replant', default: () => ({ places: [] }) })

/** Sends the walkers of the meadow across it, to whichever side they are not on */
export const stroll = defineCommand('nature.stroll', {}, (world) => {
	const walkers = [...world.units.values()].filter((each) => each.alive && each.owner === PLAYER)
	const middle = walkers.reduce((sum, each) => sum + each.pos.x, 0) / Math.max(1, walkers.length)
	const to = middle < (MEADOW_WEST + MEADOW_EAST) / 2 ? MEADOW_EAST : MEADOW_WEST
	for (const each of walkers) each.order('move', { x: to + (each.pos.x % 1) * 2, z: each.pos.z })
})

/** Walkers in a column on the meadow's west side */
function walkers(world: World): void {
	const types = [UNIT.knight, UNIT.footman, UNIT.footman, UNIT.archer, UNIT.mage, UNIT.footman, UNIT.archer]
	types.forEach((type, i) => world.spawn(type, { at: { x: MEADOW_WEST + (i % 2) * 1.2, z: 17 + i * 3.4 }, owner: PLAYER }))
}

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		game.unit(tree)
		game.unit(deadTree)
		game.component(replant)
		// the grass: hidden in, burning (passing it to the trees standing in it), crushed, growing back
		game.cellLayer(grassLayer)
		game.pack(foliagePack({ layer: GRASS, fire: { lights: true, wind: 1.6, jump: 0.5 } }))
		// trees burn: a burning tree lights those beside it (likelier downwind) and the grass round it
		game.pack(burningPack({ spread: { chance: 0.08, reach: 1.8 }, lightsFoliage: true }))
		for (const command of [setWind, blowGust, setWeather, lightFire, lightWood, douse, growBack, stroll]) game.command(command)
	},
	examples: [
		{
			id: 'nature-forest',
			category: 'nature',
			title: 'A forest in the wind',
			summary: "A forest of the shared art's trees round a glade in flower. Turn the wind round and up, and send a gust through the glade.",
			tags: ['trees', 'wind', 'grass', 'forest', 'gust', 'scenery'],
			map: forestMap,
			start: (world) => plant(world, forestTrees(forestMap()), 0.04),
			environment: {
				sky: [0.5, 0.68, 0.9],
				clouds: { cover: 0.35, speed: 0.6 },
				light: { sunUp: 40, sunAround: 150, sun: 1.35, sunColor: [1, 0.93, 0.8], ambient: 0.55, ambientColor: [0.85, 0.92, 1] },
				wind: { around: 70, strength: 0.45, gusts: 0.5 },
				fog: { start: 55, end: 170 },
				mist: { ground: { base: 0, top: 1.2, density: 0.1, color: [0.85, 0.9, 0.92] } }
			}
		},
		{
			id: 'nature-meadow',
			category: 'nature',
			title: 'A meadow of every grass',
			summary:
				'Wheat, tall grass, flowers, dry grass, a thicket and reeds by a pond. Send the walkers across: the grass parts round them and lies down in a trail behind.',
			tags: ['grass', 'meadow', 'trails', 'wheat', 'reeds', 'flowers', 'foliage', 'trample'],
			map: meadowMap,
			start: (world) => {
				plant(world, meadowTrees(meadowMap()), 0)
				walkers(world)
			},
			environment: {
				sky: [0.55, 0.72, 0.92],
				clouds: { cover: 0.3 },
				light: { sunUp: 48, sunAround: 200, sun: 1.4, sunColor: [1, 0.95, 0.84], ambient: 0.6 },
				wind: { around: 100, strength: 0.3, gusts: 0.4 },
				fog: { start: 60, end: 170 }
			}
		},
		{
			id: 'nature-lake',
			category: 'nature',
			title: 'A lake and a waterfall',
			summary:
				'A river spills off a cliff into a lake, which runs out east as another. Waves roll to the shore and the falls mist at their foot; change the water and its waves.',
			tags: ['water', 'waterfall', 'river', 'lake', 'waves', 'shore'],
			map: lakeMap,
			start: (world) => plant(world, lakeTrees(lakeMap()), 0.03),
			environment: {
				sky: [0.52, 0.7, 0.9],
				clouds: { cover: 0.4 },
				light: { sunUp: 34, sunAround: 120, sun: 1.3, sunColor: [1, 0.92, 0.8], ambient: 0.55 },
				wind: { around: 160, strength: 0.3, gusts: 0.3 },
				water: { shallow: [0.3, 0.62, 0.6], deep: [0.05, 0.2, 0.3], waves: { strength: 0.7 }, falls: { mist: 0.8 } },
				fog: { start: 60, end: 180 }
			}
		},
		{
			id: 'nature-clouds',
			category: 'nature',
			title: 'Clouds and their shadows',
			summary:
				'Clouds drift over rolling hills, their shadows running over the woods. Change how much of the sky they cover, how high they float and how dark they shade.',
			tags: ['clouds', 'shadows', 'sky', 'cloud layer', 'volumetric'],
			map: hillsMap,
			start: (world) => plant(world, hillsTrees(hillsMap())),
			environment: {
				sky: [0.48, 0.66, 0.9],
				clouds: { cover: 0.45 },
				cloudLayer: { height: 20, scale: 28, cover: 0.5, opacity: 0.65, shadows: 0.65 },
				light: { sunUp: 52, sunAround: 160, sun: 1.45, ambient: 0.5 },
				wind: { around: 110, strength: 0.5, gusts: 0.3 },
				fog: { start: 70, end: 220 }
			}
		},
		{
			id: 'nature-mist',
			category: 'nature',
			title: 'Mist in a valley',
			summary:
				'Dawn in a deep valley: mist lies along its floor, the hills standing out of it, and drifts in wisps by the stream. Raise it, thicken it, colour it.',
			tags: ['mist', 'fog', 'valley', 'dawn', 'atmosphere'],
			map: valleyMap,
			start: (world) => plant(world, valleyTrees(valleyMap()), 0.08),
			environment: {
				sky: [0.86, 0.72, 0.66],
				clouds: { cover: 0.5, color: [1, 0.86, 0.8] },
				light: { sunUp: 10, sunAround: 75, sun: 1.1, sunColor: [1, 0.72, 0.5], ambient: 0.5, ambientColor: [0.8, 0.78, 0.95] },
				wind: { around: 20, strength: 0.15, gusts: 0.2 },
				fog: { start: 40, end: 150, color: [0.85, 0.76, 0.74] },
				mist: {
					ground: { base: 0, top: 3.2, density: 0.55, color: [0.9, 0.84, 0.84] },
					areas: [
						{
							id: 1,
							name: 'by the stream',
							shape: { kind: 'circle', ...valleyAt(0.45), radius: 12 },
							base: 0,
							top: 4.5,
							density: 0.6,
							softness: 4,
							drift: { x: 0.4, z: 0.6 }
						}
					]
				}
			}
		},
		{
			id: 'nature-weather',
			category: 'nature',
			title: 'Rain, storm and snow',
			summary:
				'A village under changing weather. Pick clear, rain, a storm or snow and how much falls: every player sees it come in over a few seconds, the wind with it.',
			tags: ['weather', 'rain', 'snow', 'storm', 'wind', 'splashes'],
			map: villageMap,
			start: (world) => {
				plant(world, villageTrees(villageMap()))
				villagers(world)
			},
			environment: WEATHER.rain(0.6)
		},
		{
			id: 'nature-time',
			category: 'nature',
			title: 'The time of day',
			summary:
				'A village from dawn to night: the sun goes round and down, the sky and mist turn, and the torches come up. Slide the hour, or let the day run.',
			tags: ['time of day', 'day', 'night', 'dawn', 'dusk', 'lights', 'torches', 'sun'],
			map: villageMap,
			start: (world) => {
				plant(world, villageTrees(villageMap()))
				villagers(world)
			}
		},
		{
			id: 'nature-fire',
			category: 'nature',
			title: 'Fire, and growing back',
			summary:
				'A dry field by a wood, the wind blowing east. Light it and the fire runs downwind through the grass into the trees; put it out, let it rain, or grow it all back.',
			tags: ['fire', 'burning', 'grass', 'trees', 'regrow', 'wind', 'restore'],
			map: fireMap,
			start: (world) => {
				const places = fireTrees(fireMap())
				world.setState(replant, { places })
				plant(world, places, 0.1)
			},
			environment: {
				sky: [0.62, 0.72, 0.86],
				clouds: { cover: 0.25 },
				light: { sunUp: 44, sunAround: 210, sun: 1.45, sunColor: [1, 0.92, 0.78], ambient: 0.55 },
				wind: { around: 90, strength: 0.55, gusts: 0.4 },
				fog: { start: 60, end: 180 }
			}
		},
		{
			id: 'nature-looks',
			category: 'nature',
			title: 'Looks of the world',
			summary:
				'One lake under many skies: a summer noon, golden hour, a blue night, a grey storm, a winter morning, an autumn haze. Pick one and watch the world cross-fade into it.',
			tags: ['environment', 'presets', 'cross-fade', 'sky', 'light', 'mood', 'setEnvironment'],
			map: lakeMap,
			start: (world) => plant(world, lakeTrees(lakeMap()), 0.03)
		}
	]
}

/** A few villagers about the square: who the weather falls on */
function villagers(world: World): void {
	const at: At[] = [
		{ x: 31, z: 30 },
		{ x: 33.5, z: 33 },
		{ x: 29.5, z: 32.5 },
		{ x: 35, z: 29 },
		{ x: 34, z: 36.5 }
	]
	const types = [UNIT.footman, UNIT.archer, UNIT.mage, UNIT.footman, UNIT.knight]
	at.forEach((place, i) => world.spawn(types[i], { at: place, owner: PLAYER }))
}

export { FIRE_START, GLADE, SQUARE }
