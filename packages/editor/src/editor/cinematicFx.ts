import type { Vec2 } from '@v12-engine/engine'
import type { FxHandle, FxDef, FxParams } from '@v12-engine/client'
import { fxLength as defFxLength } from '#editor/editor/sides'
import { mergeParams, PRESET_FX } from '@v12-engine/client/common'
import type { LaneDef, LaneItem } from '@v12-engine/client'
import type { CinematicModelHost } from './cinematicModel'

/*
 * The effects of a cinematic, as the editor sees them: an effect by its name (the game's, else a ready-made one not
 * taken yet), how long it plays by itself, and one played for a look as its name is pointed at in a list
 */

/** What the editor reaches to find an effect: the scene's effects, and the files they change with */
type FxHost = Pick<CinematicModelHost, 'drawing' | 'changes'>

/**
 * An effect by its name, as it would play: the game's (its file's over its code's), else a ready-made one the game has
 * not taken (`PRESET_FX`). Nothing for a name of neither (one the code is to have)
 *
 * @internal
 */
export function fxDefOf(editor: FxHost, name: string): FxDef | undefined {
	editor.changes.of('files')
	const { fx } = editor.drawing.renderer.kit
	const preset = (PRESET_FX as Record<string, FxDef>)[name]
	return fx.get(name) ?? (preset && fx.get(preset))
}

/**
 * How long an effect plays by itself, with these knobs: `Infinity` for one that goes on until stopped (a fire), nothing
 * for no such effect
 *
 * @internal
 */
export function fxLength(editor: FxHost, name: string, params?: FxParams): number | undefined {
	const def = fxDefOf(editor, name)
	if (!def) return undefined
	const { fx } = editor.drawing.renderer.kit
	return defFxLength(def, mergeParams(def.params, params), (effect) => fx.get(effect))
}

/** The field of a lane that names the effect its items are (the effects lane's `fx`): nothing for a lane of other things */
export function fxFieldOf(lane: LaneDef | undefined) {
	const first = lane?.editor?.fields?.[0]
	return first?.kind === 'fx' ? first : undefined
}

/**
 * How long an item of an effects lane plays by itself (`fxLength`), its knobs read: what the timeline draws of one with
 * no `for`, and where one that lasts plays again. Nothing for an item of another lane, or an effect not known
 *
 * @internal
 */
export function itemFxLength(editor: FxHost, lane: LaneDef | undefined, item: LaneItem): number | undefined {
	const field = fxFieldOf(lane)
	if (!field) return undefined
	const record = item as unknown as Record<string, unknown>
	const name = record[field.key]
	if (typeof name !== 'string' || !name) return undefined
	const params = field.knobs ? (record[field.knobs] as FxParams | undefined) : undefined
	const length = fxLength(editor, name, params)
	return length !== undefined && length > 0 ? length : undefined
}

/**
 * Plays an effect once for a look, in the editor's scene (`at`, else where the view looks): what is pointed at in a
 * list of effects. Gives back what stops it
 *
 * @internal
 */
export function lookAtFx(
	editor: FxHost & Pick<CinematicModelHost, 'camera'>,
	name: string,
	options: { at?: Vec2; params?: FxParams; scale?: number } = {}
): () => void {
	const def = fxDefOf(editor, name)
	if (!def) return () => {}
	const at = options.at ?? { x: editor.camera.focus.x, z: editor.camera.focus.z }
	let handle: FxHandle | undefined
	try {
		handle = editor.drawing.renderer.kit.fx.play(def, { at, params: options.params, scale: options.scale })
	} catch {
		handle = undefined
	}
	return () => handle?.stop({ mode: 'at-once' })
}
