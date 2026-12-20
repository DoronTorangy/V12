/**
 * Checks the engine can run on itself, for tests and development. Each one redoes or re-verifies work
 * that the engine normally skips or caches, and throws as soon as the shortcut gave a different answer.
 * They are slow; a real game leaves them off. A world's are its own (`world.checks`, `CreateWorldOptions.checks`);
 * these are what a world that says nothing starts with (`setDebugChecks`), and what a computer player's brain, which
 * has no world, reads
 *
 * @beta
 */
export interface DebugChecks {
	/** Whether `statsOf` is checked against adding the stats up from scratch */
	stats: boolean
	/** Whether scenery is checked every tick for having nothing the per-tick systems should see to */
	scenery: boolean
	/** Whether `World.index` is checked every tick against the entities */
	index: boolean
	/** Whether each snapshot's sight is checked against testing every entity of the world */
	sight: boolean
	/** Whether what a snapshot tells of an entity again from last time is checked against describing it anew */
	snapshots: boolean
	/** Whether replicated events are checked to be plain data that could cross a network */
	events: boolean
	/** Whether every think of every computer player's brain is checked against the invariants of `ai/checks.ts` */
	ai: boolean
}

/** The process's: what a world that says nothing starts with */
export const debugChecks: DebugChecks = {
	/** `statsOf` adds the stats up from scratch on every call and compares them with what it had cached */
	stats: false,
	/** Every tick, scenery (see `isScenery`) is checked for having anything that per-tick systems would have to see to */
	scenery: false,
	/** Every tick, `World.index` is checked against the entities: whose they are, which are heroes, which are shops */
	index: false,
	/** Every snapshot a session puts together is checked to have in sight exactly what testing every entity of the world would give */
	sight: false,
	/** What a snapshot tells of an entity as it was told last time, in whole or in part, is checked against describing it anew */
	snapshots: false,
	/** What a game's replicated events say is checked to be plain data, which could cross a network */
	events: false,
	/** Every think of every computer player's brain is checked against the invariants of `ai/checks.ts`: the first broken one throws */
	ai: false
}

/**
 * A world's checks, of what it was made with (`CreateWorldOptions.checks`): all on or off, some of them (the rest the
 * process's), or the process's (`setDebugChecks`) when nothing is said
 */
export function checksOf(given: boolean | Partial<DebugChecks> | undefined): DebugChecks {
	if (typeof given === 'boolean') return { stats: given, scenery: given, index: given, sight: given, snapshots: given, events: given, ai: given }
	return { ...debugChecks, ...given }
}

/**
 * Turns every check on or off for the worlds made from now on that say nothing of their own (`CreateWorldOptions.checks`),
 * and for computer players' brains
 *
 * @beta
 */
export function setDebugChecks(enabled: boolean): void {
	debugChecks.stats = enabled
	debugChecks.scenery = enabled
	debugChecks.index = enabled
	debugChecks.sight = enabled
	debugChecks.snapshots = enabled
	debugChecks.events = enabled
	debugChecks.ai = enabled
}

/**
 * Throws when a value is not plain data: numbers, text, booleans, lists and plain objects of them. An entity, a
 * map or a function in an event would only work while the screen and the simulation share a page
 */
export function assertPlainData(value: unknown, what: string, path = ''): void {
	if (value === null || value === undefined) return
	const type = typeof value
	if (type === 'number' || type === 'string' || type === 'boolean') return
	if (type !== 'object') throw new Error(`${what}: ${path || 'it'} is a ${type}, which is not plain data`)
	if (Array.isArray(value)) {
		value.forEach((item, index) => assertPlainData(item, what, `${path}[${index}]`))
		return
	}
	const proto = Object.getPrototypeOf(value)
	if (proto !== Object.prototype && proto !== null) {
		const name = (value as object).constructor?.name ?? 'object'
		throw new Error(`${what}: ${path || 'it'} is a ${name}, which is not plain data. Give entities by id`)
	}
	for (const [key, item] of Object.entries(value)) assertPlainData(item, what, path ? `${path}.${key}` : key)
}
