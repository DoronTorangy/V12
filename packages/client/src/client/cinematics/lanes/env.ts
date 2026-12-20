import { defineLane, type Key, type MapEnvironment } from '#client/client/cinematics/api'
import { isObject, number } from '@v12-engine/engine'

/**
 * The environment lane (cinematic plan B6): the world's look as this screen shows it while the cinematic plays, keyed.
 * A key's `hour` is the hour the screen draws (the sky, the light, the lamps; the world's own hour goes on), sampled
 * between keys the short way round the clock along the later key's ease; its other fields are the map's look on this
 * screen (`MapEnvironment`: `weather`, `wind`, `fog`, `mist`, `cloudLayer`...), eased into over `over` seconds as the key
 * is reached (at once on a seek). All of it is put back when the cinematic is over
 */

/**
 * A key's value on the environment lane: an hour for the screen and fields of the map's look to ease into
 *
 * @beta
 */
export interface EnvValue extends Partial<MapEnvironment> {
	/** The hour of the day the screen draws, 0..24; the world's own when left out */
	hour?: number
	/** Seconds the look eases into as the key is reached: 1 when left out */
	over?: number
}

/**
 * A key of the environment lane: the look of the world at a moment
 *
 * @beta
 */
export interface EnvKey extends Key {
	/** The hour and the map's look fields this key sets */
	value: EnvValue
}

/** The look of a key: its fields but the hour and how it is reached */
const lookOf = (value: EnvValue): Partial<MapEnvironment> => {
	const { hour: _hour, over: _over, ...look } = value
	return look
}

export const envLane = defineLane<EnvKey>({
	kind: 'env',
	name: 'Environment',
	read(item, what) {
		if (!('value' in item) || !isObject(item.value)) throw new Error(`${what} is a key of the environment: { at, value: { hour, weather, fog... } }`)
		const value = { ...(item.value as Record<string, unknown>) } as EnvValue
		if (value.hour !== undefined) value.hour = number(value.hour, `${what}.value.hour`)
		if (value.over !== undefined) value.over = number(value.over, `${what}.value.over`)
		return { ...item, value } as EnvKey
	},
	sample(cut, keys, t) {
		if (!cut.stage.env) return
		// the hour, between the keys that name one
		const hours = keys.filter((key) => key.value.hour !== undefined)
		if (hours.length) {
			let i = 0
			while (i < hours.length && hours[i].at <= t) i++
			const before = hours[Math.max(i - 1, 0)]
			const after = hours[Math.min(i, hours.length - 1)]
			if (before === after || t <= before.at) cut.env.showHour(before.value.hour!)
			else {
				const from = before.value.hour!
				const span = ((((after.value.hour! - from) % 24) + 36) % 24) - 12
				const u = cut.eases.of(after.ease ?? 'linear')((t - before.at) / Math.max(after.at - before.at, 1e-9))
				cut.env.showHour(from + span * u)
			}
		}
		// the look of the last key reached that has one
		const state = cut.lane('env').state
		let reached: EnvKey | undefined
		for (const key of keys) if (key.at <= t && Object.keys(lookOf(key.value)).length) reached = key
		if (reached === state.applied) return
		const was = state.applied
		state.applied = reached
		// a key just reached eases its look in; one a seek went past is there at once
		if (reached) cut.env.apply(lookOf(reached.value), t - reached.at > 0.1 ? 0 : (reached.value.over ?? 1))
		else if (was) cut.env.reset(0)
	},
	editor: {
		hint: 'The hour, the weather and the mist as this screen shows them while the cinematic plays, keyed; the world’s own go on, and come back after',
		color: '#6cb8d6',
		icon: 'sun',
		fields: [
			{ key: 'value.hour', kind: 'number', label: 'Hour', optional: true },
			{ key: 'ease', kind: 'ease', label: 'Ease' }
		],
		label: (key) => [key.value.hour !== undefined && `${key.value.hour}h`, ...Object.keys(lookOf(key.value))].filter(Boolean).join(' · ') || 'env'
	}
})
