/**
 * Waves that come along a path of the map and fight their way down it, then on to where the path ends for.
 *
 *     wavesAlong(world, {
 *     	id: 'harbor', player: ENEMY, path: 'eastRoad', then: 'gate', first: 90, every: 150,
 *     	waves: [{ shardrunner: 5 }, { shardrunner: 6, slagbarrel: 4 }, { cinderhart: 1, kilnback: 2, slagbarrel: 6 }]
 *     })
 *     mission.on(waveCame, (world, { of, wave, last }) => { … })     // each as it sets out
 *     mission.on(waveBeaten, (world, { of, wave, last }) => { … })   // each as the last of it falls
 *     stopWaves(world, 'harbor')
 *
 * A path is walked from its first point to its last. The numbers and the pauses go by the difficulty (`difficulty.ts`)
 */
import { defineComponent, defineEvent, defineTimer, type GamePack, type PlayerId, type World } from '@v12-engine/engine'
import { difficultyOf, NUMBERS } from '../difficulty'
import { type Band, reinforce } from './reinforce'
import { order, type Place, placeOf } from './units'

export interface Waves {
	/** What the mission calls them, one set of waves to a name */
	id: string
	player: PlayerId
	path: string
	/** Where they go from the end of the path: a place, or a name of the map */
	then?: Place
	/** Seconds until the first, and between one and the next */
	first: number
	every: number
	waves: Band[]
}
interface Coming extends Waves {
	timer: number
	/** How many have set out */
	sent: number
	/** Who is left of each that did, by its number from 1 */
	out: Record<number, number[]>
}

export const waveCame = defineEvent<{ of: string; wave: number; last: boolean; units: number[] }>({ id: 'oathbone.waveCame' })
export const waveBeaten = defineEvent<{ of: string; wave: number; last: boolean }>({ id: 'oathbone.waveBeaten' })
const coming = defineComponent<Record<string, Coming>>({ id: 'oathbone.waves', default: () => ({}) })

const comes = defineTimer<{ id: string }>({
	id: 'oathbone.waveComes',
	run(world, { id }) {
		const all = world.state(coming)
		const set = all[id]
		if (!set) return
		const wave = set.sent + 1
		const units = sendWave(world, set, set.waves[set.sent])
		const last = wave === set.waves.length
		const timer = last ? 0 : world.timers.after(set.every * NUMBERS[difficultyOf(world)].pause, comes, { id })
		world.setState(coming, { ...all, [id]: { ...set, timer, sent: wave, out: { ...set.out, [wave]: units } } })
		world.events.emit(waveCame, { of: id, wave, last, units })
	}
})

/** One wave now, along a path and on: gives the units' ids */
export function sendWave(world: World, { player, path, then }: Pick<Waves, 'player' | 'path' | 'then'>, units: Band): number[] {
	const start = world.map.path(path).at(0)
	const band = reinforce(world, { player, units, at: start, facing: start.facing })
	order(world, band, { type: 'attackPath', path, towards: 'last' })
	if (then !== undefined) order(world, band, { type: 'attackMove', point: placeOf(world, then) }, true)
	return band.map(({ id }) => id)
}

export function wavesAlong(world: World, waves: Waves): void {
	stopWaves(world, waves.id)
	const timer = world.timers.after(waves.first * NUMBERS[difficultyOf(world)].pause, comes, { id: waves.id })
	world.setState(coming, { ...world.state(coming), [waves.id]: { ...waves, timer, sent: 0, out: {} } })
}

/** No more of them come; those under way go on */
export function stopWaves(world: World, id: string): void {
	const { [id]: set, ...rest } = world.state(coming)
	if (!set) return
	world.timers.cancel(set.timer)
	world.setState(coming, rest)
}

/** Seconds until the next of them sets out, for a countdown or a warning; nothing once the last has */
export const nextWave = (world: World, id: string): number | undefined => {
	const set = world.state(coming)[id]
	return set && world.timers.left(set.timer)
}

const system = {
	name: 'oathbone.waves',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		const all = world.state(coming)
		for (const set of Object.values(all)) {
			for (const [wave, units] of Object.entries(set.out)) {
				if (units.some((id) => world.get(id)?.alive)) continue
				const { [Number(wave)]: _, ...out } = world.state(coming)[set.id].out
				world.setState(coming, { ...world.state(coming), [set.id]: { ...world.state(coming)[set.id], out } })
				world.events.emit(waveBeaten, { of: set.id, wave: Number(wave), last: Number(wave) === set.waves.length })
			}
		}
	}
}

export const wavesPack: GamePack = {
	id: 'oathbone.waves',
	components: [coming],
	events: [waveCame, waveBeaten],
	timers: [comes],
	systems: [system]
}
