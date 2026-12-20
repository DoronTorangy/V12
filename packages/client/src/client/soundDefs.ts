import { type Bus, BUSES } from './mix'
import { defineViewFile } from './files/viewFile'

/*
 * How each sound is played, as data (campaign plan EQ9): the game's `sounds.json` beside its code, by the sound's name,
 * laid over the view's `sounds.defs` (`SOUNDS_FILE`). Not the shared `public/sounds/sounds.json`, which says how many
 * takes each file has: this one says how loud a sound is, how much higher or lower each time, how far it carries and on
 * which bus, wherever it is played from (a unit's, an ability's, a sound standing on the map, a cinematic's)
 */

/**
 * How one sound is played, wherever it is played from: what the game's `sounds.json` says of it (the editor's Sounds
 * panel), or the view's code (`GameView.sounds.defs`). What is left out is as what plays it asks
 *
 * @beta
 */
export interface SoundDef {
	/** How loud, times what plays it asks (a blow lands at 0.6): 1 when left out, above 1 louder */
	volume?: number
	/**
	 * How much higher or lower it plays each time, as the rates it is picked between, `[lowest, highest]` (1 as the file
	 * is, 2 an octave up): `[1, 1]` the same every time. Left out, a sound a little either way (0.94 to 1.06), a line
	 * said as it was recorded
	 */
	pitch?: [number, number]
	/** How far it is heard, in cells: loudest where it is, nothing at its reach. The game's hearing when left out (`SoundSet.hearing`) */
	reach?: number
	/**
	 * How far from where the player listens it is still started, in cells: past it, nothing is played (no voice taken)
	 * though it would be heard faintly. Its reach when left out, and never farther
	 */
	cutoff?: number
	/** The bus it is heard through (its volume the player's), over the one what plays it says */
	bus?: Bus
}

/**
 * A game's `sounds.json`: how each sound is played, by its name
 *
 * @beta
 */
export type SoundsFile = Record<string, SoundDef>

/** The fields of a sound's definition, in the order a file has them */
const FIELDS = ['volume', 'pitch', 'reach', 'cutoff', 'bus'] as const

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const amount = (value: unknown, what: string, least = 0): number => {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < least) throw new Error(`${what} is a number, ${least} or more`)
	return value
}

/**
 * A sound's definition, checked: throws on what is wrong, saying where. `buses`: the buses there are, a game's own among them
 *
 * @beta
 */
export function readSoundDef(data: unknown, what = 'sound', buses: readonly string[] = BUSES): SoundDef {
	if (!isObject(data)) throw new Error(`${what} is how a sound is played: { volume, pitch, reach, cutoff, bus }`)
	for (const key of Object.keys(data))
		if (!(FIELDS as readonly string[]).includes(key)) throw new Error(`${what}.${key}: a sound has no such field (${FIELDS.join(', ')})`)
	const def: SoundDef = {}
	if (data.volume !== undefined) def.volume = amount(data.volume, `${what}.volume`)
	if (data.pitch !== undefined) {
		const pitch = data.pitch
		if (!Array.isArray(pitch) || pitch.length !== 2) throw new Error(`${what}.pitch is [lowest, highest], rates of playing`)
		const low = amount(pitch[0], `${what}.pitch[0]`, 0.01)
		const high = amount(pitch[1], `${what}.pitch[1]`, 0.01)
		if (high < low) throw new Error(`${what}.pitch is [lowest, highest]: ${high} is under ${low}`)
		def.pitch = [low, high]
	}
	if (data.reach !== undefined) def.reach = amount(data.reach, `${what}.reach`, 0.1)
	if (data.cutoff !== undefined) def.cutoff = amount(data.cutoff, `${what}.cutoff`, 0.1)
	if (data.bus !== undefined) {
		if (!buses.includes(data.bus as Bus)) throw new Error(`${what}.bus is one of ${buses.join(', ')}`)
		def.bus = data.bus as Bus
	}
	return def
}

/**
 * A `sounds.json`, checked. Throws on what is wrong. `buses`: the buses there are, a game's own among them
 *
 * @beta
 */
export function readSoundsFile(data: unknown, buses: readonly string[] = BUSES): SoundsFile {
	if (!isObject(data)) throw new Error('sounds.json is how sounds are played, by their names')
	const file: SoundsFile = {}
	for (const [name, def] of Object.entries(data)) {
		if (!/^[\w./-]+$/.test(name) || name.includes('..')) throw new Error(`"${name}" is not the name of a sound`)
		file[name] = readSoundDef(def, name, buses)
	}
	return file
}

/**
 * A `sounds.json` as its file has it: by name, in order, each field in its order, a sound with nothing said left out
 *
 * @beta
 */
export function soundsText(file: SoundsFile): string {
	const out: Record<string, SoundDef> = {}
	for (const name of Object.keys(file).sort()) {
		const def = writtenSound(file[name])
		if (def) out[name] = def
	}
	return `${JSON.stringify(out, null, '\t').replace(/\[\s+([\d.]+),\s+([\d.]+)\s+\]/g, '[$1, $2]')}\n`
}

/**
 * A sound's definition as a file writes it: its fields in order, what is left out not there; nothing for one that says
 * nothing
 *
 * @beta
 */
export function writtenSound(def: SoundDef | undefined): SoundDef | undefined {
	if (!def) return undefined
	const out: Record<string, unknown> = {}
	for (const key of FIELDS) if (def[key] !== undefined) out[key] = def[key]
	return Object.keys(out).length ? (out as SoundDef) : undefined
}

/**
 * The view's definitions of its sounds (`GameView.sounds.defs`) with a `sounds.json` laid over them: a sound's fields the
 * file says over the code's, field by field
 *
 * @beta
 */
export function laySounds(code: Readonly<Record<string, SoundDef>> = {}, file: SoundsFile = {}): Record<string, SoundDef> {
	const out: Record<string, SoundDef> = { ...code }
	for (const [name, def] of Object.entries(file)) out[name] = { ...code[name], ...def }
	return out
}

/**
 * A game's `sounds.json`, laid over the view's `sounds.defs` (`laySounds`): a game played hears every sound as it
 * says now, at once (a sound standing on the map as it is put there again)
 *
 * @beta
 */
export const SOUNDS_FILE = defineViewFile<SoundsFile>({
	name: 'sounds.json',
	read: readSoundsFile,
	text: soundsText,
	fields: ['sounds'],
	lay: (code, file) => ({ sounds: { ...code.sounds, defs: laySounds(code.sounds?.defs, file) } }),
	game(client, view) {
		client.sounds.define(view.sounds?.defs)
	}
})
