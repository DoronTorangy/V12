/*
 * The ids of a game, written from its data files (CG1): the editor writes `<game>.ids.ts` next to the game's files as it
 * writes a map's `.names.ts`, anew with every change of the data, the looks, the effects, the sounds or a cinematic,
 * and the game's code takes its ids from it (`UNIT.footman`, `GameView<WardenUnit>`) as it does from a hand-written
 * `defineIds` list. Nothing here reads a file: the editor's plugin hands over what the files say.
 */

/**
 * What the game's files say, as the editor reads them: every part is optional, and what is not the shape described is
 * passed over (a file written by hand may be wrong; it is the game's loader that says so)
 *
 * @beta
 */
export interface GameIdSources {
	/** The `data.json`: definitions by kind (`units`, `abilities`, `items`, `upgrades`), the `removed` ids, `rules.resources` */
	data?: unknown
	/** The `looks.json`: a look by unit type id */
	looks?: unknown
	/** The `fx.json`: effects by id */
	fx?: unknown
	/** The `sounds.json`: how each sound is played, by id */
	sounds?: unknown
	/** The cinematics: each file's `id` and its lanes (the speakers of its dialog); `file` is its name without `.json`, the id of one that says none */
	cinematics?: readonly { file: string; data: unknown }[]
}

const record = (value: unknown): Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
const strings = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter((each): each is string => typeof each === 'string' && each !== '') : []

/** A word as the start of a type's name: `my-game` is `MyGame`, `warden` is `Warden` */
function pascal(game: string): string {
	const name = game
		.split(/[^A-Za-z0-9]+/)
		.filter(Boolean)
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join('')
	return /^[0-9]/.test(name) || !name ? `Game${name}` : name
}

/** A name as TypeScript writes text, in single quotes */
const quoted = (name: string) => `'${JSON.stringify(name).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`

/**
 * The ids the game's files name, by what they are the ids of: the unit types (the data's and the looks'), abilities,
 * items, upgrades, resources (`rules.resources` and what any cost is paid in), speakers (of the cinematics' dialog),
 * cinematics, effects and sounds. Each sorted and without repeats; what the data `removed` is not there
 *
 * @beta
 */
export function gameIds(
	sources: GameIdSources
): Record<'unit' | 'ability' | 'item' | 'upgrade' | 'resource' | 'speaker' | 'cinematic' | 'fx' | 'sound', string[]> {
	const data = record(sources.data)
	const removed = record(data.removed)
	const kind = (name: string) => Object.keys(record(data[name])).filter((id) => !strings(removed[name]).includes(id))
	const resources = new Set<string>()
	for (const resource of Array.isArray(record(data.rules).resources) ? (record(data.rules).resources as unknown[]) : [])
		if (typeof record(resource).id === 'string') resources.add(record(resource).id as string)
	// a cost is paid in resources: the data names them as it prices things
	for (const name of ['units', 'abilities', 'items', 'upgrades'])
		for (const entry of Object.values(record(data[name]))) {
			for (const id of Object.keys(record(record(entry).cost))) resources.add(id)
		}
	const speakers = new Set<string>()
	const cinematics = new Set<string>()
	for (const { file, data: cinematic } of sources.cinematics ?? []) {
		const body = record(cinematic)
		cinematics.add(typeof body.id === 'string' && body.id ? body.id : file)
		for (const lane of Array.isArray(body.lanes) ? body.lanes : [])
			for (const item of Array.isArray(record(lane).items) ? (record(lane).items as unknown[]) : [])
				if (typeof record(item).speaker === 'string' && record(item).speaker) speakers.add(record(item).speaker as string)
		for (const line of Array.isArray(body.lines) ? body.lines : [])
			if (typeof record(line).speaker === 'string' && record(line).speaker) speakers.add(record(line).speaker as string)
	}
	const sorted = (ids: Iterable<string>) => [...new Set(ids)].sort()
	return {
		unit: sorted([...kind('units'), ...Object.keys(record(sources.looks))]),
		ability: sorted(kind('abilities')),
		item: sorted(kind('items')),
		upgrade: sorted(kind('upgrades')),
		resource: sorted(resources),
		speaker: sorted(speakers),
		cinematic: sorted(cinematics),
		fx: sorted(Object.keys(record(sources.fx))),
		sound: sorted(Object.keys(record(sources.sounds)))
	}
}

/** The package the written file imports from: the text of the game's code, not an import of this one (the engine imports no package of the library) */
const ENGINE_PACKAGE = ['@v12-engine', 'engine'].join('/')

/** What each list is called, with the words that say what it is */
const LISTS = [
	['unit', 'UNIT', 'Unit', "The unit types: the data's, and those the looks give a look"],
	['ability', 'ABILITY', 'Ability', 'The abilities the data defines or tunes'],
	['item', 'ITEM', 'Item', 'The items the data defines or tunes'],
	['upgrade', 'UPGRADE', 'Upgrade', 'The upgrades the data defines or tunes'],
	['resource', 'RESOURCE', 'Resource', "What costs are paid in: the rules' resources and the keys of every cost"],
	['speaker', 'SPEAKER', 'Speaker', "Who speaks in the cinematics' dialog"],
	['cinematic', 'CINEMATIC', 'Cinematic', 'The cinematics, by the id the rules play them by'],
	['fx', 'FX', 'Fx', "The effects tuned in the game's fx.json"],
	['sound', 'SOUND', 'Sound', "The sounds the game's sounds.json plays"]
] as const

/**
 * The ids of a game as TypeScript, for its code to use: `UNIT.footman`, and `WardenUnit` for `GameView<WardenUnit>`.
 * The editor writes it as `<game>.ids.ts` next to the game's files, anew with every change of the files it reads
 *
 * @beta
 */
export function gameIdsSource(game: string, sources: GameIdSources): string {
	const ids = gameIds(sources)
	const type = pascal(game)
	return [
		`// Written by the editor from ${game}'s data, looks, effects, sounds and cinematics, anew with every change: not to be changed by hand`,
		`import { defineIds, type IdOf } from '${ENGINE_PACKAGE}'`,
		...LISTS.flatMap(([key, constant, name, what]) => [
			'',
			`/** ${what} */`,
			ids[key].length
				? `export const ${constant} = defineIds(\n${ids[key].map((id) => `\t${quoted(id)}`).join(',\n')}\n)`
				: `export const ${constant} = defineIds<never>()`,
			`export type ${type}${name} = IdOf<typeof ${constant}>`
		]),
		''
	].join('\n')
}
