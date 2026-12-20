import type { MapEnvironment } from '@v12-engine/engine'
import type { GameClientApi } from '../clientApi'
import type { GameView, ViewFiles } from '../view'
import type { CellLayerViewFactories } from '../cellLayerViews'
import type { FxDef } from '../fx/types'

/*
 * A file of the game's laid over what its view's code says (decision 5: "editor files win over code"): `fx.json` over
 * the effects, `hud.json` over the units' HUD, `quality.json` over the quality... Each is a `ViewFile`: how it is read
 * and written, which fields of the view it is laid over, and how. A game lays its files with `layFiles`, and the view
 * keeps what each was laid over (`GameView.files.laid`), so the editor can lay a file again as it is written (`relayFile`)
 * over what the code said, and a game played from the editor takes it at once (`GameClient.takeFile`). What a file was
 * laid over is kept in the view itself, not by the identity of what it made: a copy of the view keeps it too.
 */

/**
 * A file of the game's laid over fields of its view (`GameView`): what it is called, how it is read (checked, throwing
 * on what is wrong, with where) and written, which fields it is laid over and how, and how a world drawing it and a
 * game playing it take it as it changes
 *
 * @beta
 */
export interface ViewFile<T> {
	/** The file's name in the game's folder: `hud.json` */
	readonly name: string
	/** The file as data, checked: throws on what is wrong, saying where */
	read(data: unknown): T
	/** The file as it is written: tidy, a field a line */
	text(file: T): string
	/** The fields of the view the file is laid over */
	readonly fields: readonly (keyof GameView)[]
	/** Those fields as the code says them with the file laid over them: new values, the code's own left as they were */
	lay(code: Partial<GameView>, file: T): Partial<GameView>
	/**
	 * What a world drawing the view does as the file is laid again (`before`: the fields as they were; none when it is
	 * taken whole, as a game starts): draws the effects, the layers' looks... `environment` is what the map says of its
	 * looks now
	 */
	world?(world: ViewFileWorld, view: GameView, before: Partial<GameView> | undefined, environment: MapEnvironment): void
	/** What a game being played does besides its world: its HUD, its floats, its pings, its quality */
	game?(client: GameClientApi, view: GameView, before: Partial<GameView> | undefined): void
}

/**
 * What a world drawing a view is to a file laid again (`ViewFile.world`): its layers of cells, its effects
 *
 * @beta
 */
export interface ViewFileWorld {
	/** The layers of cells: a layer's look set again */
	cellLayers: { set(layer: string, look: CellLayerViewFactories | null | undefined): void }
	/** The effects' defs, played from then on */
	renderer: { kit: { fx: { defs: Record<string, FxDef> } } }
}

/**
 * A file laid over a view: what its fields were before (as the code said, with the files laid before it), the file,
 * and whether the view's own code laid it (`layFiles`) or only the editor since (`relayFile`)
 *
 * @beta
 */
export interface LaidFile<T = unknown> {
	/** The view definition the file was laid over (its name, reader and fields) */
	readonly def: ViewFile<T>
	/** The view's fields as the code said them, before this file and the ones laid after it changed them */
	readonly code: Partial<GameView>
	/** The file's parsed content as laid */
	readonly file: T
	/** Whether the view's own code laid the file; false when only the editor laid it since (`relayFile`) */
	readonly read: boolean
}

/**
 * A file of the game's laid over its view: `defineViewFile({ name: 'waves.json', read, text, fields: ['waves'], lay })`
 *
 * @beta
 */
export function defineViewFile<T>(def: ViewFile<T>): ViewFile<T> {
	return def
}

const pick = (view: Partial<GameView>, fields: readonly (keyof GameView)[]): Partial<GameView> =>
	Object.fromEntries(fields.map((field) => [field, view[field]]))

/**
 * A game's view with its files laid over what its code says, in the order given (a file laid later is laid over what
 * those before it made of a field: `hud.json` over the looks `looks.json` made). Each file's data is read, and
 * throws on what is wrong. `layFiles({ fx: presetFx(), ... }, [[FX_FILE, fxJson], [QUALITY_FILE, qualityJson]])`
 *
 * @public
 */
export function layFiles<V extends GameView>(
	// a field the view has not (one of an older shape) said, not dropped unseen
	view: V & { [field in Exclude<keyof V, keyof GameView>]: never },
	files: readonly (readonly [ViewFile<unknown>, unknown])[]
): V & { files: ViewFiles & { laid: readonly LaidFile[] } } {
	let out: V = { ...view }
	const laid: LaidFile[] = [...(view.files?.laid ?? [])]
	for (const [def, data] of files) {
		const file = def.read(data)
		const code = pick(out, def.fields)
		out = { ...out, ...def.lay(code, file) }
		laid.push({ def, code, file, read: true })
	}
	return {
		...out,
		files: {
			...out.files,
			laid: laid
		}
	}
}

/**
 * What a file of the view's was laid over, and the file: none where it was not laid (the game's view does not read it)
 *
 * @beta
 */
export function laidFile<T>(view: GameView, def: ViewFile<T>): LaidFile<T> | undefined {
	return view.files?.laid?.find((laid) => laid.def.name === def.name) as LaidFile<T> | undefined
}

/**
 * Lays a file again over a view, in place, as it is now (the editor, as it writes it): over what its fields were before
 * it was laid, and the files laid after it over the same fields laid again over that. A file the view never laid is laid
 * over what its fields are now, and kept as laid by the editor alone. Gives back what the fields were before
 *
 * @beta
 */
export function relayFile<T>(view: GameView, def: ViewFile<T>, file: T): Partial<GameView> {
	const laid = [...(view.files?.laid ?? [])]
	let at = laid.findIndex((each) => each.def.name === def.name)
	if (at < 0) {
		laid.push({ def: def as ViewFile<unknown>, code: pick(view, def.fields), file, read: false })
		at = laid.length - 1
	} else laid[at] = { ...laid[at], file }
	const touched = new Set<keyof GameView>(def.fields)
	const before = pick(view, def.fields)
	// what the view's fields were before this file was laid, then it and the files after it over the same fields
	Object.assign(view, laid[at].code)
	for (let i = at; i < laid.length; i++) {
		const each = laid[i]
		const later = each.def
		if (i > at) {
			if (!later.fields.some((field) => touched.has(field))) continue
			for (const field of later.fields) if (!(field in before)) before[field] = view[field] as never
			laid[i] = {
				...each,
				code: {
					...each.code,
					...pick(
						view,
						later.fields.filter((field) => touched.has(field))
					)
				}
			}
		}
		Object.assign(view, later.lay(laid[i].code, laid[i].file))
		for (const field of later.fields) touched.add(field)
	}
	view.files = { ...view.files, laid }
	return before
}
