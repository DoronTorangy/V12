import { entityDied } from '@v12-engine/engine'
import {
	defineCommand,
	defineComponent,
	defineEvent,
	defineGameFile,
	defineListener,
	defineTimer,
	earn,
	type Registry,
	type World
} from '@v12-engine/engine'
import { ENEMY, MSG, PLAYER, UNIT } from './ids'
import wavesData from './waves.json'

/*
 * The waves of the siege (mission two): who comes out of the war camp, how often, and what beating a wave pays. They
 * are the file `waves.json`, a file of the game's own (`wavesFile`, in `Rules.files`): each world's registry holds
 * what it plays (`siegeWaves(world)`), which the editor's Waves panel changes as it writes the file (saved with the
 * map, undone like the rest). They go by timers and events: nothing looks at them every tick
 */

export interface Wave {
	/** Who comes, in order */
	units: { type: string; count: number }[]
	/** Seconds between one coming out of the camp and the next */
	interval: number
	/** Gold for beating the wave */
	bonus: number
}

/** The waves' file, a file of the game's own: what the game lists (`Rules.files`), read as waves */
export const wavesFile = defineGameFile({ id: 'waves.json', data: wavesData, read: readWaves })

/** The waves a world, a screen or the editor plays, in order: its registry's (`registry.file`) */
export const siegeWaves = (of: { readonly registry: Registry }): Wave[] => of.registry.file(wavesFile)

/** The waves as the game was built with them, for what has no game to ask (a lane's label in the editor) */
export const builtWaves = (): Wave[] => wavesFile.read(wavesFile.data)

/** Waves as a file says them: what is not a wave of who comes, how often and for how much gold is left out */
export function readWaves(data: unknown): Wave[] {
	if (!Array.isArray(data)) return []
	return data.flatMap((wave): Wave[] => {
		if (!wave || typeof wave !== 'object' || !Array.isArray(wave.units)) return []
		const units = (wave.units as unknown[]).flatMap((unit) =>
			unit && typeof unit === 'object' && typeof (unit as { type?: unknown }).type === 'string' && Number((unit as { count?: unknown }).count) > 0
				? [{ type: (unit as { type: string }).type, count: Math.floor(Number((unit as { count: number }).count)) }]
				: []
		)
		const interval = Number(wave.interval)
		const bonus = Number(wave.bonus)
		return units.length ? [{ units, interval: interval > 0 ? interval : 1, bonus: bonus >= 0 ? bonus : 0 }] : []
	})
}

/** Seconds before the first wave, and between one wave being beaten and the next coming */
export const FIRST_WAIT = 45
export const BETWEEN_WAVES = 25

/** Where the waves come out, and what they go for: points and names of the fort's map */
export const WAR_CAMP = 'warcamp'
export const HALL = 'hall'

export type Phase = 'idle' | 'waiting' | 'coming' | 'fighting' | 'over'

interface WaveState {
	/** The wave that comes next, or is coming: 0 for the first */
	wave: number
	/** `idle` until a mission starts the waves */
	phase: Phase
	/** The timer the next wave waits for, while waiting */
	timer: number
	/** Who of the wave is still to come out, in order */
	queue: string[]
}

/**
 * The state of the waves, kept in the world: what the waves remember belongs to the world, not to the game module,
 * which every world shares. As world state it goes into a save, and so do the timers it waits for
 */
export const waves = defineComponent<WaveState>({ id: 'campaign.waves', default: () => ({ wave: 0, phase: 'idle', timer: 0, queue: [] }) })

export const wavesOf = (world: World): WaveState => world.state(waves)

/** The Red Hand still standing */
function raiders(world: World): number {
	let count = 0
	for (const entity of world.index.ownedBy(ENEMY)) if (entity.alive && entity.def.kind === 'unit') count++
	return count
}

/** A wave was beaten: how many are, now. For whoever keeps count, like the mission */
export const waveBeaten = defineEvent<{ wave: number }>({ id: 'campaign.waveBeaten' })
/** A wave is coming out of the camp: for the mission (the gate shuts) and the screen (the horn, the flare) */
export const waveComing = defineEvent<{ wave: number; x: number; z: number }>({ id: 'campaign.waveComing', replicate: 'everyone' })

/** The next wave is due: its raiders come out of the camp, one every so often */
const waveComes = defineTimer({ id: 'campaign.waveComes', run: (world) => {
	if (world.winner !== null) return
	const state = wavesOf(world)
	const { units, interval } = siegeWaves(world)[state.wave]
	// where Retry goes back to: the start of this wave
	world.checkpoint({ key: MSG.checkpointWave, params: { wave: state.wave + 1 } })
	state.phase = 'coming'
	state.queue = units.flatMap(({ type, count }) => Array.from({ length: count }, () => type))
	world.timers.every(interval, raiderComes, { times: state.queue.length, first: 0 })
	const camp = world.map.point(WAR_CAMP)
	world.events.emit(waveComing, { wave: state.wave + 1, x: camp.x, z: camp.z })
	world.message(PLAYER, { key: MSG.waveComing, params: { wave: state.wave + 1 } }, 'info')
} })

/** The next raider of the wave comes out, and goes for the hall. After the last, the wave is fought */
const raiderComes = defineTimer({ id: 'campaign.raiderComes', run: (world, _data, { left }) => {
	if (world.winner !== null) return
	const state = wavesOf(world)
	comeOut(world, state.queue.shift()!)
	if (left === 0) state.phase = 'fighting'
} })

/** The last raider of a wave died: the wave is beaten, for gold, and the next one is set to come */
const lastOfTheWave = defineListener({
	event: entityDied,
	id: 'campaign.lastOfTheWave',
	run(world, { entity }) {
		const state = wavesOf(world)
		if (entity.owner !== ENEMY || state.phase !== 'fighting' || raiders(world) > 0 || world.winner !== null) return
		const { bonus } = siegeWaves(world)[state.wave]
		earn(world.player(PLAYER).resources, 'gold', bonus)
		if (bonus) world.message(PLAYER, { key: MSG.waveBeaten, params: { wave: state.wave + 1, bonus } }, 'info')
		state.wave++
		world.events.emit(waveBeaten, { wave: state.wave })
		if (state.wave >= siegeWaves(world).length) state.phase = 'over'
		else waitForWave(world, BETWEEN_WAVES)
	}
})

/** Waits for the next wave, `seconds` from now */
function waitForWave(world: World, seconds: number): void {
	const state = wavesOf(world)
	state.phase = 'waiting'
	state.timer = world.timers.after(seconds, waveComes)
}

/** Sets the first wave to come. Called once, as the siege begins */
export const startWaves = (world: World) => waitForWave(world, FIRST_WAIT)

/**
 * A raider comes out of the camp and goes for the hall: `raider.order` goes in as a command of its owner's, the way
 * every order does
 */
function comeOut(world: World, type: string): void {
	const camp = world.map.point(WAR_CAMP)
	const raider = world.spawn(type, { at: camp, owner: ENEMY, facing: camp.facing })
	const hall = world.named(HALL)
	if (hall?.alive) raider.order('attack', hall)
	else raider.order('move', { x: world.terrain.width / 2, z: world.terrain.depth / 2 })
}

/** Brings the next wave on now, instead of waiting for it. The seconds that were left are paid out in gold */
export const nextWave = defineCommand('nextWave', {}, (world, player) => {
	const state = wavesOf(world)
	if (player !== PLAYER || state.phase !== 'waiting' || world.winner !== null) return
	earn(world.player(PLAYER).resources, 'gold', Math.ceil(world.timers.left(state.timer) ?? 0))
	world.timers.cancel(state.timer)
	waveComes.run(world, undefined, { id: state.timer, left: 0 })
})

/** What of the waves goes into the game module: the timers, so that a save finds them, and the listener */
export const waveTimers = [waveComes, raiderComes]
export const waveListeners = [lastOfTheWave]

/** What the player is told about the waves, for the HUD: see `Rules.report`. Nothing until a mission starts them */
export function reportWaves(world: World): Record<string, unknown> {
	const state = wavesOf(world)
	if (state.phase === 'idle') return {}
	return {
		wave: Math.min(state.wave + 1, siegeWaves(world).length),
		waves: siegeWaves(world).length,
		phase: world.winner !== null ? 'over' : state.phase,
		countdown: state.phase === 'waiting' ? Math.ceil(world.timers.left(state.timer) ?? 0) : 0,
		left: raiders(world) + state.queue.length
	}
}

/** The types the Waves panel offers */
export const WAVE_UNITS = [UNIT.raider, UNIT.warlock, UNIT.brute] as const
