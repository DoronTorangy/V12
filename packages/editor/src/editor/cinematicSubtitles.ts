import type { CinematicDef, LaneItem } from '@v12-engine/client'
import type { CinematicSelection, EditOptions } from './cinematic'
import { scriptLines } from './cinematicScript'
import { readCsv, writeCsv } from './csv'

export { readCsv } from './csv'

/*
 * A cinematic's lines out of the editor and back (CN42): as subtitles (SubRip `.srt`, WebVTT `.vtt`), and as words to
 * translate, a row a line by its key (`.csv`: key, speaker, text; `.json`: key to words, as `GameView.hud.messages`
 * takes them). A translation read back puts its words in the place of the lines' (one step of the history).
 *
 * The game says a line in the player's language by its key: a dialog clip with `key` is said in the words the game has
 * for that message (`GameView.hud.messages`, a translation's), its `text` where it has none. A line with no key is
 * known here by its place among the lines (`<cinematic>.<n>`, from 1); `keyLines` writes those keys into the lines, so
 * that a line put in later does not move the others' keys.
 */

/**
 * A line as subtitles show it: from when to when, who says it (their name), what
 *
 * @beta
 */
export interface SubtitleCue {
	/** The time the cue appears, in seconds */
	at: number
	/** The time the cue goes away, in seconds */
	end: number
	/** The name of the one who says the cue */
	speaker: string
	/** The words shown */
	text: string
}

/**
 * A line to translate: its key, who says it (their id), its words
 *
 * @beta
 */
export interface LocalizedLine {
	/** The line's key (`GameView.hud.messages`), written by `keyLines` where the line has none */
	key: string
	/** The id of the one who says the line */
	speaker: string
	/** The line's words */
	text: string
}

/** The shortest a subtitle shows, in seconds: a line with no length still shows */
const LEAST = 0.5

/**
 * The lines of a cinematic as subtitles, in the order said: a speaker by their name where `names` has one
 *
 * @beta
 */
export function subtitleCues(def: CinematicDef, options: EditOptions & { names?: (speaker: string) => string | undefined } = {}): SubtitleCue[] {
	return scriptLines(def, options)
		.filter((line) => line.text.trim())
		.map((line) => ({
			at: line.at,
			end: Math.max(line.end, line.at + LEAST),
			speaker: (line.speaker && options.names?.(line.speaker)) || line.speaker,
			text: line.text
		}))
}

/** A time as subtitles write it: `00:01:02,500` (`,` for SubRip, `.` for WebVTT) */
function stamp(t: number, comma: boolean): string {
	const ms = Math.max(0, Math.round(t * 1000))
	const two = (n: number) => String(n).padStart(2, '0')
	const hours = Math.floor(ms / 3600000)
	const minutes = Math.floor(ms / 60000) % 60
	const seconds = Math.floor(ms / 1000) % 60
	return `${two(hours)}:${two(minutes)}:${two(seconds)}${comma ? ',' : '.'}${String(ms % 1000).padStart(3, '0')}`
}

/** A line's words as one cue holds them: no blank line inside, which would end it */
const cueText = (text: string) =>
	text
		.replace(/\r\n?/g, '\n')
		.replace(/\n\s*\n/g, '\n')
		.trim()

/**
 * Subtitles as SubRip (`.srt`): a cue a line, numbered from 1, the speaker before the words (`Aldric: Hold the road.`)
 * unless `speakers` is false
 *
 * @beta
 */
export function toSrt(cues: readonly SubtitleCue[], options: { speakers?: boolean } = {}): string {
	return cues
		.map((cue, i) => {
			const words = cueText(cue.text)
			const said = options.speakers !== false && cue.speaker ? `${cue.speaker}: ${words}` : words
			return `${i + 1}\n${stamp(cue.at, true)} --> ${stamp(cue.end, true)}\n${said}\n`
		})
		.join('\n')
}

/** Words of a WebVTT cue: what would start a tag or an entity written as one */
const vttText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Subtitles as WebVTT (`.vtt`): a cue a line, the speaker as its voice (`<v Aldric>Hold the road.`) unless `speakers`
 * is false
 *
 * @beta
 */
export function toVtt(cues: readonly SubtitleCue[], options: { speakers?: boolean } = {}): string {
	const body = cues.map((cue) => {
		const words = vttText(cueText(cue.text))
		const said = options.speakers !== false && cue.speaker ? `<v ${vttText(cue.speaker)}>${words}` : words
		return `${stamp(cue.at, false)} --> ${stamp(cue.end, false)}\n${said}\n`
	})
	return ['WEBVTT\n', ...body].join('\n')
}

/**
 * The key a line is known by: its own (`key`), else its place among the cinematic's lines (`td.intro.3`, from 1)
 *
 * @beta
 */
export const lineKey = (def: CinematicDef, line: { key?: string }, place: number): string => line.key ?? `${def.id}.${place + 1}`

/**
 * The lines of a cinematic to translate, in the order said: each by its key (`lineKey`), who says it and its words
 *
 * @beta
 */
export function localizationRows(def: CinematicDef, options: EditOptions = {}): LocalizedLine[] {
	return scriptLines(def, options).map((line, i) => ({ key: lineKey(def, line, i), speaker: line.speaker, text: line.text }))
}

/**
 * The lines to translate as CSV: `key,speaker,text`, a row a line (RFC 4180: fields quoted where they need it)
 *
 * @beta
 */
export function toCsv(rows: readonly LocalizedLine[]): string {
	return writeCsv([['key', 'speaker', 'text'], ...rows.map((row) => [row.key, row.speaker, row.text])])
}

/**
 * The lines to translate as the game's messages take them (`GameView.hud.messages`): key to words. A translation is
 * another such table
 *
 * @beta
 */
export function toMessages(rows: readonly LocalizedLine[]): Record<string, string> {
	return Object.fromEntries(rows.map((row) => [row.key, row.text]))
}

/**
 * The words of a translation by key: CSV with a header naming `key` and `text` (or rows of key, speaker, text), JSON as
 * the game's messages (`{ "td.intro.1": "…" }`, or `{ key: { text } }`), or a list of `{ key, text }`. Throws with what
 * it could not read
 *
 * @beta
 */
export function readTranslation(text: string): Map<string, string> {
	const out = new Map<string, string>()
	const trimmed = text.trim().replace(/^﻿/, '')
	if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
		const json = JSON.parse(trimmed) as unknown
		const entries: [unknown, unknown][] = Array.isArray(json)
			? json.map((each: { key?: unknown; text?: unknown } | null) => [each?.key, each?.text])
			: Object.entries(json as Record<string, unknown>).map(([key, value]) => [
					key,
					value && typeof value === 'object' ? (value as { text?: unknown }).text : value
				])
		for (const [key, words] of entries) {
			if (typeof key !== 'string' || typeof words !== 'string') throw new Error(`A translation in JSON is { "key": "words" } or [{ "key", "text" }]`)
			out.set(key, words)
		}
		return out
	}
	const rows = readCsv(trimmed)
	if (!rows.length) return out
	const header = rows[0].map((cell) => cell.trim().toLowerCase())
	const named = header.includes('key') && header.includes('text')
	const keyAt = named ? header.indexOf('key') : 0
	const textAt = named ? header.indexOf('text') : rows[0].length >= 3 ? 2 : 1
	for (const row of named ? rows.slice(1) : rows) {
		const key = row[keyAt]?.trim()
		if (!key) continue
		if (row[textAt] === undefined) throw new Error(`The row of ${key} has no words: a translation in CSV is key, speaker, text`)
		out.set(key, row[textAt])
	}
	return out
}

/**
 * A cinematic with a translation's words in the place of its lines' (a line by its key, `lineKey`): what changed, the
 * lines it had no words for, and its keys no line has
 *
 * @beta
 */
export function applyTranslation(
	def: CinematicDef,
	words: ReadonlyMap<string, string>,
	selection: CinematicSelection,
	options: EditOptions = {}
): { def: CinematicDef; selection: CinematicSelection; changed: number; missing: string[]; unknown: string[] } {
	const byRef = new Map<string, string>()
	const missing: string[] = []
	const known = new Set<string>()
	scriptLines(def, options).forEach((line, i) => {
		const key = lineKey(def, line, i)
		known.add(key)
		const translated = words.get(key)
		if (translated === undefined) missing.push(key)
		else if (translated !== line.text && !options.locked?.has(line.ref.lane)) byRef.set(`${line.ref.lane}:${line.ref.index}`, translated)
	})
	const lanes = def.lanes.map((lane) =>
		lane.items.some((_, index) => byRef.has(`${lane.id}:${index}`))
			? {
					...lane,
					items: lane.items.map((item, index) => {
						const text = byRef.get(`${lane.id}:${index}`)
						return text === undefined ? item : ({ ...item, text } as LaneItem)
					})
				}
			: lane
	)
	return {
		def: byRef.size ? { ...def, lanes } : def,
		selection,
		changed: byRef.size,
		missing,
		unknown: [...words.keys()].filter((key) => !known.has(key))
	}
}

/**
 * Every line without a key given its place's (`<cinematic>.<n>`, `lineKey`), one not taken by another line: the game
 * says it by that message from then on, and the line keeps its key as others are put in
 *
 * @beta
 */
export function keyLines(
	def: CinematicDef,
	selection: CinematicSelection,
	options: EditOptions = {}
): { def: CinematicDef; selection: CinematicSelection } {
	const lines = scriptLines(def, options)
	const taken = new Set(lines.flatMap((line) => (line.key ? [line.key] : [])))
	const keys = new Map<string, string>()
	lines.forEach((line, i) => {
		if (line.key || options.locked?.has(line.ref.lane)) return
		let key = lineKey(def, {}, i)
		for (let n = 2; taken.has(key); n++) key = `${lineKey(def, {}, i)}-${n}`
		taken.add(key)
		keys.set(`${line.ref.lane}:${line.ref.index}`, key)
	})
	if (!keys.size) return { def, selection }
	const lanes = def.lanes.map((lane) =>
		lane.items.some((_, index) => keys.has(`${lane.id}:${index}`))
			? {
					...lane,
					items: lane.items.map((item, index) =>
						keys.has(`${lane.id}:${index}`) ? ({ ...item, key: keys.get(`${lane.id}:${index}`) } as LaneItem) : item
					)
				}
			: lane
	)
	return { def: { ...def, lanes }, selection }
}
