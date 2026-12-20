import { exportTileCache, init } from '@recast-navigation/core'
import { generateTileCache } from '@recast-navigation/generators'
import { generateGroundTileCache } from './groundAreas'

/*
 * Building a navigation off the thread that runs the game, and not again for ground it was built for (S37). A build of
 * the whole map blocks: 0.1 s for 128 cells a side, 0.4 s for 256, 2 s for 512, on every world made or loaded. What a
 * build makes is data (Recast's tile cache, exported): built once, it is kept by a hash of what it was built from, and
 * a world made again on the same ground (a restart, a load, Play here) reads it in a few milliseconds. Every navigation
 * is read from that data, built just now or kept, so the two are the same navigation: nothing depends on whether a
 * build was kept, nor on how long it took, and the world does not step until it is there.
 */

/**
 * How Recast is told to cut the ground: what the tile cache is generated with
 *
 * @beta
 */
export interface NavigationBuildConfig {
	/** Recast's cell size on the ground plane, in world units: how finely the ground is voxelised */
	cs: number
	/** Recast's cell height, in world units: how finely the ground is voxelised vertically */
	ch: number
	/** The size of one tile of the tile cache, in cells */
	tileSize: number
	/** The steepest slope that is walkable, in degrees */
	walkableSlopeAngle: number
	/** The least height of open space a unit needs to stand in, as Recast takes it */
	walkableHeight: number
	/** The most a unit can step up, as Recast takes it */
	walkableClimb: number
	/** How far the walkable area is kept from walls, as Recast takes it: the largest unit's radius */
	walkableRadius: number
	/** The most the edges of the walkable regions' outlines may stray from the ground when simplified */
	maxSimplificationError: number
	/** The smallest region that is kept apart; smaller ones are merged into a neighbour */
	mergeRegionArea: number
	/** The most vertices a polygon of the navigation mesh has */
	maxVertsPerPoly: number
	/** How far apart the points are where the mesh's height is sampled */
	detailSampleDist: number
	/** The most the mesh's height may differ from the ground between sampled points */
	detailSampleMaxError: number
	/** How many layers of walkable space a tile is expected to have, for the tile cache's size */
	expectedLayersPerTile: number
	/** How many obstacles (buildings, shut gates) the tile cache has room for */
	maxObstacles: number
}

/**
 * What a navigation is built from: the ground's (or the water's) triangles, and how to cut them. Plain data, sent to a worker as it is
 *
 * @beta
 */
export interface NavigationBuild {
	/** The ground's triangles as x, y, z triples, three vertices to a triangle */
	positions: Float32Array
	/** The triangles as indices into `positions` */
	indices: Uint32Array
	/** How the triangles are cut */
	config: NavigationBuildConfig
	/**
	 * How fast one on foot goes over each cell of the ground (`groundSpeedOfCell`), for a path to weigh: none where every
	 * cell is 1, which cuts the ground as it always was
	 */
	speeds?: NavigationSpeeds
}

/**
 * Each cell's speed on the ground, row by row (`NavigationBuild.speeds`)
 *
 * @beta
 */
export interface NavigationSpeeds {
	/** The width of the speed grid in cells */
	width: number
	/** The depth of the speed grid in cells */
	depth: number
	/** The speed over each cell, a multiplier where 1 is the ground's ordinary pace */
	values: Float32Array
}

/**
 * What builds a navigation: given what to build, gives back what was built (Recast's tile cache, exported). On this
 * thread (`buildNavigationData`), or in a worker (`navigationWorker`)
 *
 * @beta
 */
export type NavigationBuilder = (build: NavigationBuild) => Promise<Uint8Array>

/**
 * Where what was built is kept, by a hash of what it was built from: in memory when nothing else is said
 * (`memoryNavigationCache`). A game keeps it elsewhere with one of its own (the browser's storage, a file)
 *
 * @beta
 */
export interface NavigationCache {
	/** Gives what was built under the key, or undefined when nothing was; may answer later */
	get(key: string): Uint8Array | undefined | Promise<Uint8Array | undefined>
	/** Keeps what was built under the key */
	set(key: string, data: Uint8Array): void | Promise<void>
}

let initialized: Promise<void> | undefined

/** Recast's WebAssembly, once for each thread */
export const initRecast = (): Promise<void> => (initialized ??= init())

/**
 * Builds a navigation on this thread, and gives back what was built: what a worker does too
 *
 * @beta
 */
export async function buildNavigationData(build: NavigationBuild): Promise<Uint8Array> {
	await initRecast()
	return buildNavigationNow(build)
}

/**
 * Builds a navigation on this thread at once, Recast's WebAssembly there already (`initRecast`): a navigation made
 * again in the middle of a tick, its ground reshaped (`RecastNavigation.reshape`)
 *
 * @internal
 */
export function buildNavigationNow(build: NavigationBuild): Uint8Array {
	// slow ground marked as it is cut (EN2); ground without any, as Recast cuts it
	if (build.speeds) {
		const { navMesh, tileCache } = generateGroundTileCache(build)
		try {
			return exportTileCache(navMesh, tileCache)
		} finally {
			tileCache.destroy()
			navMesh.destroy()
		}
	}
	const result = generateTileCache(build.positions, build.indices, build.config)
	if (!result.success) throw new Error(`Navmesh generation failed: ${result.error}`)
	const { navMesh, tileCache } = result
	try {
		return exportTileCache(navMesh, tileCache)
	} finally {
		tileCache.destroy()
		navMesh.destroy()
	}
}

/**
 * Kept in memory, the last built first, up to `maxBytes` of them (64 MB when left out): a map of 512 cells a side is
 * under a megabyte
 *
 * @beta
 */
export function memoryNavigationCache(maxBytes = 64 * 1024 * 1024): NavigationCache {
	const kept = new Map<string, Uint8Array>()
	let bytes = 0
	return {
		get(key) {
			const data = kept.get(key)
			if (!data) return undefined
			// used: the last to go
			kept.delete(key)
			kept.set(key, data)
			return data
		},
		set(key, data) {
			const before = kept.get(key)
			if (before) bytes -= before.byteLength
			kept.delete(key)
			kept.set(key, data)
			bytes += data.byteLength
			for (const [old, value] of kept) {
				if (bytes <= maxBytes || old === key) break
				kept.delete(old)
				bytes -= value.byteLength
			}
		}
	}
}

/**
 * The key of a build: a hash of the triangles and of how they are cut. Two builds of the same key make the same
 * navigation
 *
 * @internal
 */
export function navigationKey(build: NavigationBuild): string {
	// FNV-1a over the words, twice over with different starts, for 64 bits: enough to tell grounds apart, not a secret
	let a = 0x811c9dc5
	let b = 0x01000193 ^ 0x5bd1e995
	const mix = (word: number) => {
		a = Math.imul(a ^ word, 0x01000193)
		b = Math.imul(b ^ word, 0x5bd1e995)
	}
	const positions = new Uint32Array(build.positions.buffer, build.positions.byteOffset, build.positions.length)
	for (let i = 0; i < positions.length; i++) mix(positions[i])
	mix(0xffffffff)
	for (let i = 0; i < build.indices.length; i++) mix(build.indices[i])
	const config = JSON.stringify(build.config, Object.keys(build.config).sort())
	for (let i = 0; i < config.length; i++) mix(config.charCodeAt(i))
	// the paint's speeds too, where there are any: a build of none is keyed as one always was
	if (build.speeds) {
		mix(0xfffffffe)
		mix(build.speeds.width)
		const speeds = new Uint32Array(build.speeds.values.buffer, build.speeds.values.byteOffset, build.speeds.values.length)
		// each word stirred first: FNV a word at a time carries a change of a word's high bits into the high bits alone, so
		// that speeds that differ only there (1 and -1, which stops one on foot) came to the same key, two cells apart
		for (let i = 0; i < speeds.length; i++) {
			let word = speeds[i]
			word = Math.imul(word ^ (word >>> 16), 0x85ebca6b)
			word = Math.imul(word ^ (word >>> 13), 0xc2b2ae35)
			mix((word ^ (word >>> 16)) >>> 0)
		}
	}
	return `${(a >>> 0).toString(16).padStart(8, '0')}${(b >>> 0).toString(16).padStart(8, '0')}-${positions.length}`
}

/**
 * What a worker is, as far as building goes: a page's `Worker`, or Node's `worker_threads` one
 *
 * @beta
 */
export interface NavigationWorkerLike {
	/** Sends the worker a message; `transfer` lists the buffers handed over rather than copied */
	postMessage(message: unknown, transfer?: unknown[]): void
	/** Listens for the worker's `message` and `error`, as a page's worker does */
	addEventListener?(type: 'message' | 'error', listener: (event: { data?: unknown; message?: string }) => void): void
	/** Listens for the worker's `message` and `error`, as Node's `worker_threads` worker does */
	on?(type: 'message' | 'error', listener: (value: unknown) => void): void
}

/** How many workers a page's builder makes at most: three, or one fewer than the machine's threads where that is less */
function defaultWorkers(): number {
	const threads = (globalThis as { navigator?: { hardwareConcurrency?: number } }).navigator?.hardwareConcurrency ?? 2
	return Math.min(3, Math.max(1, threads - 1))
}

interface BuildAnswer {
	id: number
	data?: Uint8Array
	error?: string
}

/**
 * A builder that builds in a worker: one whose file serves builds (`serveNavigationBuilds`). In a page, the page makes
 * the worker, as its bundler wants it: the library makes no worker of its own there.
 *
 * A worker's file of two lines (`serveNavigationBuilds` imported from the engine, and called), and the page:
 * `navigationWorker(() => new Worker(new URL('./navigation.worker.ts', import.meta.url), { type: 'module' }))`, the
 * builder of every world it makes (`NavigationBuilds`).
 * Given as a function, the worker is made at the first build: a page whose menu builds nothing fetches none of it
 * until a world is made (OF2); given made, it is used as it is. Given as a function, as many as `workers` are made as
 * builds are asked at once (a world's navigations, one for each size of unit, the water's, each side's: built side by
 * side, the Well's four in the time of its longest), each build to the one with the fewest under way
 *
 * @beta
 */
export function navigationWorker(given: NavigationWorkerLike | (() => NavigationWorkerLike), workers = defaultWorkers()): NavigationBuilder {
	let next = 0
	const waiting = new Map<number, { done: (data: Uint8Array) => void; failed: (error: Error) => void; by: Hired }>()
	interface Hired {
		worker: NavigationWorkerLike
		busy: number
	}
	const answered = (answer: BuildAnswer) => {
		const wait = waiting.get(answer.id)
		if (!wait) return
		waiting.delete(answer.id)
		wait.by.busy--
		if (answer.data) wait.done(answer.data)
		else wait.failed(new Error(answer.error ?? 'The navigation could not be built'))
	}
	const broke = (hired: Hired, error: unknown) => {
		const reason = new Error(
			`The navigation's worker stopped: ${error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error)}`
		)
		// what that worker was building: the others go on
		for (const [id, wait] of waiting)
			if (wait.by === hired) {
				waiting.delete(id)
				wait.failed(reason)
			}
		hired.busy = 0
	}
	const hired: Hired[] = []
	const hire = (worker: NavigationWorkerLike) => {
		const one: Hired = { worker, busy: 0 }
		if (worker.on) {
			worker.on('message', (value) => answered(value as BuildAnswer))
			worker.on('error', (error) => broke(one, error))
		} else {
			worker.addEventListener?.('message', (event) => answered(event.data as BuildAnswer))
			worker.addEventListener?.('error', (error) => broke(one, error))
		}
		hired.push(one)
		return one
	}
	// the one with the fewest builds under way; another made while each has some and there may be more
	const worker = (): Hired => {
		const idle = hired.reduce<Hired | undefined>((best, each) => (!best || each.busy < best.busy ? each : best), undefined)
		if (idle && (idle.busy === 0 || typeof given !== 'function' || hired.length >= Math.max(1, workers))) return idle
		return hire(typeof given === 'function' ? given() : given)
	}
	// a worker given made is listened to now; one given as what makes it is made at the first build
	if (typeof given !== 'function') hire(given)
	return (build) =>
		new Promise<Uint8Array>((done, failed) => {
			const id = ++next
			const by = worker()
			by.busy++
			waiting.set(id, { done, failed, by })
			// copies: the triangles are the terrain's, and stay where they are
			by.worker.postMessage({
				id,
				build: {
					positions: build.positions.slice(),
					indices: build.indices.slice(),
					config: build.config,
					...(build.speeds && { speeds: { ...build.speeds, values: build.speeds.values.slice() } })
				}
			})
		})
}

/**
 * Where a worker hears and answers: a page's worker scope, or Node's `parentPort`
 *
 * @beta
 */
export interface NavigationPort {
	/** Sends a message back to whoever started the worker; `transfer` lists the buffers handed over */
	postMessage(message: unknown, transfer?: unknown[]): void
	/** Listens for the messages sent to the worker, as a page's worker scope does */
	addEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void
	/** Listens for the messages sent to the worker, as Node's `parentPort` does */
	on?(type: 'message', listener: (value: unknown) => void): void
}

/**
 * What a navigation worker's file does: it builds what it is sent and sends back what it built. `port` is where it
 * hears: the worker's own scope when left out (a page's worker)
 *
 * @beta
 */
export function serveNavigationBuilds(port: NavigationPort = globalThis as unknown as NavigationPort): void {
	const asked = async (message: unknown) => {
		const { id, build } = message as { id: number; build: NavigationBuild }
		try {
			const data = await buildNavigationData(build)
			port.postMessage({ id, data } satisfies BuildAnswer, [data.buffer])
		} catch (error) {
			port.postMessage({ id, error: error instanceof Error ? error.message : String(error) } satisfies BuildAnswer)
		}
	}
	if (port.on) port.on('message', (value) => void asked(value))
	else port.addEventListener?.('message', (event) => void asked(event.data))
}

/**
 * Who builds a world's navigations and where what was built is kept (`CreateWorldOptions.navigation.builds`): this
 * thread when the builder is left out (a worker of the page's own: `navigationWorker`), the process's memory when the
 * cache is, `cache: null` for nowhere (every world built anew). What an app hands every world it makes (`launch`,
 * `startApp`, `GameServer.start`)
 *
 * @beta
 */
export interface NavigationBuilds {
	/** Builds a navigation on this thread, or somewhere else when set to a worker's; this thread when left out */
	builder?: NavigationBuilder
	/** Where what was built is kept between worlds; the process's memory when left out, nowhere for `null` */
	cache?: NavigationCache | null
}

/** Where a world says nothing: this thread, and kept in the process's memory, which every world's ground may read */
const defaults: { readonly builder: NavigationBuilder; readonly cache: NavigationCache } = {
	builder: buildNavigationData,
	cache: memoryNavigationCache()
}

/**
 * What was built from this: kept, or built now (by the builder set) and kept. A builder that fails falls back to this
 * thread once, and says why in what it throws only when that fails too
 */
export async function navigationData(build: NavigationBuild, using: NavigationBuilds = {}): Promise<Uint8Array> {
	// `using`: who builds this one and where it is kept (a page's worker, a game's worker asked by its page: S54)
	const cache = using.cache !== undefined ? using.cache : defaults.cache
	const builder = using.builder ?? defaults.builder
	const key = cache ? navigationKey(build) : ''
	// the same ground asked again while it is built (each side's navigation, asked side by side): that build
	const building = cache ? buildsOf(cache) : undefined
	const under = building?.get(key)
	if (under) return under
	const made = (async () => {
		const kept = cache ? await cache.get(key) : undefined
		if (kept) return kept
		let data: Uint8Array
		try {
			data = await builder(build)
		} catch (error) {
			if (builder === buildNavigationData) throw error
			data = await buildNavigationData(build)
		}
		if (cache) await cache.set(key, data)
		return data
	})()
	if (!building) return made
	building.set(key, made)
	try {
		return await made
	} finally {
		building.delete(key)
	}
}

/** The last of the works on this thread asked to go one after another (`inTurn`): settled once it is done */
let turn: Promise<unknown> = Promise.resolve()

/**
 * Runs `work` once every work asked before it this way is done, failed or not: Recast's WebAssembly on this thread, a
 * navigation built and read before the next is built (`RecastNavigation.create`)
 *
 * @internal
 */
export function inTurn<T>(work: () => Promise<T>): Promise<T> {
	const done = turn.then(work, work)
	turn = done.catch(() => undefined)
	return done
}

/** The builds under way for what a cache keeps, by their key */
const underWay = new WeakMap<NavigationCache, Map<string, Promise<Uint8Array>>>()
const buildsOf = (cache: NavigationCache) => {
	let builds = underWay.get(cache)
	if (!builds) underWay.set(cache, (builds = new Map()))
	return builds
}

/**
 * What each makes, made side by side and given back in their order: where one fails, those the others made are freed
 * (WebAssembly memory) once all are settled, and the first failure is thrown
 *
 * @internal
 */
export async function allOrFreed<T extends { dispose(): void } | undefined>(makes: readonly (() => Promise<T>)[]): Promise<T[]> {
	const settled = await Promise.allSettled(makes.map((make) => make()))
	const failed = settled.find((each) => each.status === 'rejected')
	if (!failed) return settled.map((each) => (each as PromiseFulfilledResult<T>).value)
	for (const each of settled) if (each.status === 'fulfilled') each.value?.dispose()
	throw failed.reason
}
