/**
 * The simulation comes out the same everywhere (determinism plan, master plan SD2, X2/X3): what runs in it, the
 * engine's and the games' rules alike, reads no chance and no clock, and does its maths with `exactMath`, not with
 * `Math`'s functions that differ between engines
 */
import { ENGINE, files, gamesRules, INEXACT, read, rule, withoutComments } from './shared.mjs'

/** Where the engine may read `Math.random`: a server's seed for a game nobody gave one, and a test line's jitter (never the simulation's) */
const CHANCE_FROM = ['server/mode.ts', 'session/remote.ts']

/**
 * Where the engine may read a clock, none of it for the rules: the server and the sessions (the wire's time, a replay's
 * pace, a worker's seed), the log's time of day, what is measured of a game (the scheduler's systems, a simulation's
 * run, the computer's think), and a campaign's date of a finished mission
 */
const CLOCK_FROM = ['server/', 'session/', 'log.ts', 'scheduler.ts', 'simulate.ts', 'packs/heroes/campaign.ts', 'ai/computer.ts', 'ai/brain.ts']

/** Where the engine may use `Math`'s inexact functions: the maths themselves, and the server's ratings, which decide nothing in a world */
const INEXACT_FROM = ['exactMath.ts', 'server/ratings.ts']

/** Not games' rules by their place, but a world is built in them and played by the replay and save tests (the dev sandbox) */
const ALSO_IN_A_WORLD = ['apps/example/src/scenes/sandboxWorld.ts', 'apps/example/src/scenes/sandboxCommands.ts']

export const CLOCK = /\b(?:Date\.now|Date\.parse|performance\.now)\b|\bnew Date\(/
export const CHANCE = /\bMath\.random\b/

/** The lines of a source that use `Math`'s inexact maths, comments left out: `<line>: <text>` */
export function inexactLines(source) {
	return source
		.split('\n')
		.map((line, i) => [i + 1, line])
		.filter(([, line]) =>
			INEXACT.test(
				line
					.replace(/\/\/.*$/, '')
					.replace(/\/\*.*?(\*\/|$)/g, '')
					.replace(/^\s*\*.*$/, '')
			)
		)
		.map(([number, line]) => `${number}: ${line.trim()}`)
}

/**
 * What the engine keeps in a module, outside every world, that is not a constant (X3): each with why it is no world's
 * state. Scratch filled and gone through within one call with nothing of a game's run in between (a hook, a handler:
 * events wait for the tick's end) is safe; one a handler can come back into is one per depth (`askings`,
 * `searches`). State of a world goes in the world (`world.state`, a component a save keeps) or, when it can be worked
 * out again from the world, in a `WeakMap<World, …>`. The list only shrinks: an entry nothing has any more fails too
 */
export const MODULE_STATE = {
	'abilities/effects.ts': {
		found: 'scratch of who an effect reaches',
		crossed: 'scratch of what a missile crosses',
		gone: 'missiles taken out, by the object: each belongs to one world, and one taken out never comes back'
	},
	'abilities/effectIndex.ts': { walked: "the code's: an ability's effects in order and each list's owner, by the definition" },
	'abilities/land.ts': { reaching: 'scratch of whom the effects being run reach, emptied as each handler returns' },
	'abilities/recast.ts': {
		asRecast: 'the code’s: what an ability is as its recast, by the ability (a definition’s), made from it',
		recasts: 'the code’s: the recasts made, by the definition made'
	},
	'abilities/triggers.ts': {
		placesByList: 'the code’s: where the triggers are in a list of effects, by the list (a definition’s)',
		triggering: 'scratch of how deep in the effects of triggers the step is, back to 0 as each returns'
	},
	'abilities/effects/sight.ts': { near: 'scratch of what stands where something invisible is looked for' },
	'ai/rules.ts': { warned: "which warnings a brain said already, by brain: the log's, read by no rule" },
	'aiTesting.ts': { recorders: "a test tool's count, naming its systems: no world's state" },
	'camps.ts': { found: 'scratch of who stands at a camp' },
	'capture.ts': { standing: 'scratch of who stands in a point, counted again for each' },
	'components.ts': { slots: "each component's number by its id: the code's, not a world (E15)" },
	'concealment.ts': {
		known: 'the patches of a layer, by world, worked out again when the layer changed',
		stood: "where the hidden stood a tick ago, by world: what a rustle is told from, no save's",
		nearby: "scratch of the team's units near a hidden one, for the visible hook: nothing in its loop asks again"
	},
	'coreComponents.ts': { kit: "the computer player's kit's components, listed as it loads: the code, not a world (E15)" },
	'definitions.ts': {
		versions:
			'the last Definitions.version handed out: a counter so two never share one, read only to tell a cache it is out of date, never by a rule'
	},
	'defs.ts': {
		cache: "a game's stats by day and night, by game: the code's, worked out from it",
		loweredFrom: 'the effects a chain made, by the copy, to the one written: for the screen, read by no rule',
		loweredLists: 'the lists a chain made, by the list, to the effect written: for the screen, read by no rule'
	},
	'engagement.ts': {
		index: 'who is engaged with whom, by world, worked out again once a tick',
		around: 'scratch of who stands by a place to fight from',
		heading: 'scratch of the spots others walk to round a target',
		others: 'scratch of the spots others hold on a ring, filled again for each ask (heldSlots)'
	},
	'errors.ts': { changedBy: 'which mod changed a part, by game put together: the code, to say whose it is' },
	'events.ts': {
		defined:
			"events by id, the last of an id winning: the code, not a world (E15). No world reads a definition here, as rooms of other games, a reload or a mod may define an id another way (E7): only whether an id is a game's",
		engines: "the engine's own events by id, the first of an id: the engine's code, what every world finds them by (E7)"
	},
	'game.ts': { assemblies: 'a game put together, by the game given: the code' },
	'ground.ts': { bases: 'the ground of a shipped map, by map: worked out from it once' },
	'groundSpeed.ts': { TILE_SPEEDS: "a game's tile speeds and its layers' values', by game: the code's, worked out from it" },
	'groundObjects.ts': { near: 'scratch of who stands about a trap, copied before anything runs' },
	'hotReload.ts': { listeners: "who is told of a game's new code: the dev server's, no world's", modListeners: "and of a mod's" },
	'mods.ts': { compositions: 'a game put together with mods, by the game made: the code' },
	'moves.ts': { near: 'scratch of who stands about the way of one being moved, copied before anything runs' },
	'vision.ts': {
		near: 'scratch of who stands about one with true sight, walked before anything else asks',
		around: 'scratch of who stands about one camouflaged, likewise'
	},
	'navigation/builds.ts': {
		initialized: 'the navigation wasm, loaded once a process',
		underWay:
			'the builds under way for a cache, by what they are built from: the same data a build kept in the cache gives, asked again before it is in',
		turn: "the last of the process's Recast works on this thread, for the next to wait on: the same navigations, built one after another"
	},
	'orders/basic.ts': { mates: 'scratch of who marches near one that keeps its rows with them' },
	'orders/build.ts': { near: 'scratch of who stands at a site', inside: 'scratch of who stands inside a site' },
	'orders/harvest.ts': { nearby: 'scratch of resources near a worker' },
	'orders/idle.ts': {
		around: 'scratch of who stands near one deciding whether to stay in a fight, emptied after each',
		searches: 'how far the call for help looks, by world: worked out again from the unit types',
		idleOf: "a player's idle units by world, listed again from the entities at the first hit of each tick",
		helpers: 'scratch of which of them answer it'
	},
	'registry.ts': { indexes: "a list of definitions' lookup by id, by list: the code's" },
	'session/delta.ts': {
		BY_ID: "a frame's entities by id, by frame: the wire's",
		entityDiffs: "the wire's diffs of frames, by frame: worked out again",
		wholeDiffs: "the wire's diffs of frames, by frame: worked out again"
	},
	'session/local.ts': { SHARED: "what a session shares with the others on its world, by world: a seat's, not the world's" },
	'session/remote.ts': {
		fogRuns: "a fog message, by the bytes it was made from: the wire's",
		listBytes: "the size of a list sent, by list: the wire's",
		quantizedStates: "a state told rounded for the wire, by state: the wire's, worked out again"
	},
	'session/worker.ts': { lines: "the page's seat at each worker's game, by the worker: the page's, no world's" },
	'simulate-worker.ts': { loaded: "a worker's simulations, loaded once" },
	'systems/abilities.ts': { found: 'scratch of who an aura reaches' },
	'systems/combat.ts': {
		askings: 'what the canAttack handlers are handed, one per question under way',
		asked: 'how many are under way',
		searches: 'what a target search goes through, one per search under way',
		searching: 'how many are under way',
		caught: 'scratch of who a splash reaches, copied before anything runs',
		cleft: 'scratch of who a cleave reaches, copied before anything runs',
		sidesOf: "whether an owner is on another's side, by world, for the grid: worked out from the world's players"
	},
	'systems/fog.ts': { lit: 'scratch of what lights the fog', found: 'scratch of what stands in a light' },
	'systems/movement.ts': {
		neighbours: 'scratch of who is around a walker',
		inWay: 'scratch of who is in its way',
		knot: 'scratch of a knot of walkers',
		standingThere: 'scratch of who stands where it stops',
		standing: 'scratch marks of who stands in the way of the unit looking ahead, by neighbour, reset each look',
		nearX: "scratch of each neighbour's place, read off it again for each knot grown",
		nearZ: 'likewise',
		nearRadius: "scratch of each neighbour's radius, likewise",
		knotAt: 'scratch of where in the neighbours each member of a knot is, filled again for each look ahead',
		joined: 'scratch of whom a member of a knot takes in, filled again for each member',
		cellItems: 'scratch of the neighbours filed by cells, filed again for each knot grown',
		cellStart: 'likewise: where each cell starts in it',
		cellFill: 'likewise: how far each cell is filled, as they are filed',
		nearCell: "likewise: each neighbour's cell",
		nearMinX: 'likewise: the corner the cells start from',
		nearMinZ: 'likewise',
		nearCols: 'likewise: how many cells across',
		nearRows: 'likewise: and down',
		nearWidest: 'likewise: the widest neighbour',
		knotMost: 'how big the knot of this look ahead may grow, set as each look begins',
		roomNear: 'scratch of who is round a point a unit would stand on or step to'
	},
	'walls.ts': { near: 'scratch of what stands at a wall' }
}

/**
 * What the games' rules keep in a module (the example's games, the starters', the dev sandbox's world), by file from
 * the repository's root: the same rule as the engine's, the same list that only shrinks
 */
export const GAMES_STATE = {}

/** The names a module keeps outside every world that are not constants: `let`s, and maps, sets and lists made empty */
export function moduleState(source) {
	const found = []
	for (const match of withoutComments(source).matchAll(
		/^(?:export )?(?:let ([A-Za-z_$][\w$]*)|const ([A-Za-z_$][\w$]*)(?:: ([^=\n]+))? = (?:new (?:Map|Set|WeakMap|WeakSet)(?:<[^\n]*>)?\(\)|\[\]))/gm
	)) {
		// a list or a set that is read only: nothing kept
		if (match[3]?.startsWith('readonly') || match[3]?.startsWith('ReadonlySet')) continue
		found.push(match[1] ?? match[2])
	}
	return found
}

export const rules = [
	rule('the simulation reads no chance and no clock: the rules run from the seed alone (master plan SD2)', () =>
		files(ENGINE).flatMap((file) => {
			const code = withoutComments(read(file))
			const place = file.slice(ENGINE.length + 1)
			return [
				...(!CHANCE_FROM.includes(place) && CHANCE.test(code) ? [`${file} reads Math.random`] : []),
				...(!CLOCK_FROM.some((allowed) => place.startsWith(allowed)) && CLOCK.test(code) ? [`${file} reads the clock`] : [])
			]
		})
	),

	rule("the engine names none of Math's functions that differ between engines, nor ** (the simulation's own are exactMath's)", () =>
		files(ENGINE)
			.filter((file) => !INEXACT_FROM.includes(file.slice(ENGINE.length + 1)))
			.flatMap((file) => inexactLines(read(file)).map((line) => `${file}:${line}`))
	),

	rule(
		'the games’ rules, the starters’ too, and the dev sandbox’s world, use the engine’s exact maths and read no chance and no clock: they run in the simulation',
		() =>
			[...gamesRules(), ...ALSO_IN_A_WORLD].flatMap((file) => {
				const code = withoutComments(read(file))
				return [
					...(INEXACT.test(code) ? [`${file} uses Math's inexact maths (exactMath has them)`] : []),
					...(CHANCE.test(code) ? [`${file} reads Math.random`] : []),
					...(CLOCK.test(code) ? [`${file} reads the clock`] : [])
				]
			})
	),

	rule("the engine keeps nothing of a world in a module (X3): what it keeps there is scratch, or the code's, each said why", () => {
		const problems = []
		const seen = new Set()
		for (const file of files(ENGINE)) {
			const path = file.slice(ENGINE.length + 1)
			for (const name of moduleState(read(file))) {
				seen.add(`${path}:${name}`)
				if (!MODULE_STATE[path]?.[name])
					problems.push(`${file}: ${name} is kept outside every world (world.state, a WeakMap<World>, or MODULE_STATE with why)`)
			}
		}
		for (const [path, names] of Object.entries(MODULE_STATE))
			for (const name of Object.keys(names))
				if (!seen.has(`${path}:${name}`)) problems.push(`${ENGINE}/${path}: ${name} is not there any more: take it off MODULE_STATE`)
		return problems
	}),

	rule("the games' rules keep nothing of a world in a module either: what they keep there is scratch, each said why", () => {
		const problems = []
		const seen = new Set()
		for (const file of [...gamesRules(), ...ALSO_IN_A_WORLD])
			for (const name of moduleState(read(file))) {
				seen.add(`${file}:${name}`)
				if (!GAMES_STATE[file]?.[name])
					problems.push(`${file}: ${name} is kept outside every world (world.state, a component, or GAMES_STATE with why)`)
			}
		for (const [file, names] of Object.entries(GAMES_STATE))
			for (const name of Object.keys(names))
				if (!seen.has(`${file}:${name}`)) problems.push(`${file}: ${name} is not there any more: take it off GAMES_STATE`)
		return problems
	})
]
