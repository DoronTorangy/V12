import type { FloatDef, FloatMotion } from '@v12-engine/client'

/*
 * The floats' defs as the Words panel edits them (indicators-plan F5; its model is `createFloatsModel`): a float's def changed by path (`style.color`, `merge.window`), its
 * motions as a list (added, taken away, moved, a field set), and what each kind of motion has to set. Pure, so a test
 * reads it without the panel.
 */

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * A def to change: a copy of it all, data as it is (a def in the file has no code in it)
 *
 * @internal
 */
export const copyFloat = (def: FloatDef): FloatDef => JSON.parse(JSON.stringify(def)) as FloatDef

/**
 * A field of a def by its path (`style.color`)
 *
 * @internal
 */
export function getAt(def: object, path: string): unknown {
	let at: unknown = def
	for (const key of path.split('.')) {
		if (!isObject(at)) return undefined
		at = at[key]
	}
	return at
}

/**
 * A field of a def set by its path, in place: `undefined` takes it away, and an object left with nothing in it (a
 * style with no field) goes with it
 *
 * @beta
 */
export function setAt(def: object, path: string, value: unknown): void {
	const keys = path.split('.')
	const chain: Record<string, unknown>[] = [def as Record<string, unknown>]
	for (const key of keys.slice(0, -1)) {
		const at = chain[chain.length - 1]
		if (!isObject(at[key])) {
			if (value === undefined) return
			at[key] = {}
		}
		chain.push(at[key] as Record<string, unknown>)
	}
	const last = keys[keys.length - 1]
	const at = chain[chain.length - 1]
	if (value === undefined) delete at[last]
	else at[last] = value
	// what is left empty goes, up the path
	for (let i = chain.length - 1; i > 0; i--) {
		if (Object.keys(chain[i]).length) break
		delete chain[i - 1][keys[i - 1]]
	}
}

/**
 * The kinds of motion, as the panel adds them: a label, what each starts as
 *
 * @internal
 */
export const NEW_MOTIONS: Record<string, { label: string; made: () => FloatMotion; tip: string }> = {
	rise: { label: 'Rise', made: () => ({ rise: 1.5, ease: 'outQuad' }), tip: 'Up so many world units over its life' },
	drift: { label: 'Drift', made: () => ({ drift: { x: 24, up: 1 }, ease: 'outQuad' }), tip: 'Aside in pixels and up in world units' },
	arc: { label: 'Arc', made: () => ({ arc: { x: 30, height: 1 } }), tip: 'Lobbed aside, up and down again' },
	pop: { label: 'Pop', made: () => ({ pop: { from: 1.6, seconds: 0.15, ease: 'outBack' } }), tip: 'Its size from so many times, at the start' },
	bounce: { label: 'Bounce', made: () => ({ bounce: { height: 0.6, times: 3 } }), tip: 'Hops, lower each time' },
	shake: { label: 'Shake', made: () => ({ shake: { amount: 3, seconds: 0.2 } }), tip: 'Shaken so many pixels, less and less' },
	scaleBy: { label: 'Size by amount', made: () => ({ scaleBy: { small: 10, big: 400, most: 1.6 } }), tip: 'Bigger for a bigger number' }
}

/**
 * Which kind a motion is
 *
 * @internal
 */
export const motionKind = (motion: FloatMotion): string =>
	['rise', 'drift', 'arc', 'pop', 'bounce', 'shake', 'scaleBy', 'custom'].find((kind) => kind in motion) ?? 'custom'

/**
 * A field of a motion: its path in the motion, what it is called, its step and what it is when left out
 *
 * @internal
 */
export interface MotionField {
	/** Its path in the motion (`to.y`) */
	path: string
	/** What its row says */
	label: string
	/** A number's step */
	step?: number
	/** What it is when left out */
	placeholder?: string
	/** What its tooltip says */
	tip?: string
}

/**
 * What each kind of motion has to set (its ease apart)
 *
 * @internal
 */
export const MOTION_FIELDS: Record<string, readonly MotionField[]> = {
	rise: [{ path: 'rise', label: 'Up', step: 0.1, tip: 'World units' }],
	drift: [
		{ path: 'drift.x', label: 'Aside', step: 1, tip: 'Pixels to the right (left below 0)' },
		{ path: 'drift.up', label: 'Up', step: 0.1, placeholder: '0', tip: 'World units' }
	],
	arc: [
		{ path: 'arc.x', label: 'Aside', step: 1, tip: 'Pixels' },
		{ path: 'arc.height', label: 'Height', step: 0.1, tip: 'World units at the top' }
	],
	pop: [
		{ path: 'pop.from', label: 'From', step: 0.1, tip: 'Times its size at the start' },
		{ path: 'pop.to', label: 'To', step: 0.1, placeholder: '1' },
		{ path: 'pop.seconds', label: 'Seconds', step: 0.05 }
	],
	bounce: [
		{ path: 'bounce.height', label: 'Height', step: 0.1, tip: 'World units, the first hop' },
		{ path: 'bounce.times', label: 'Times', step: 1, placeholder: '2' },
		{ path: 'bounce.seconds', label: 'Seconds', step: 0.1, placeholder: 'its life' }
	],
	shake: [
		{ path: 'shake.amount', label: 'Pixels', step: 1 },
		{ path: 'shake.seconds', label: 'Seconds', step: 0.05 }
	],
	scaleBy: [
		{ path: 'scaleBy.small', label: 'Small', step: 1, tip: 'At this amount and below, its size' },
		{ path: 'scaleBy.big', label: 'Big', step: 10, tip: 'At this amount and above, the most' },
		{ path: 'scaleBy.most', label: 'Most', step: 0.1, tip: 'Times its size for a big number' }
	]
}

/**
 * Where a motion's ease is: on it, or in its pop
 *
 * @internal
 */
export const easePath = (kind: string): string | undefined =>
	kind === 'pop' ? 'pop.ease' : kind === 'rise' || kind === 'drift' || kind === 'arc' ? 'ease' : undefined

/**
 * A def's motions (or a merge's pulse) as a list: none, one, or many
 *
 * @internal
 */
export const motionList = (motions: FloatMotion | readonly FloatMotion[] | false | undefined): FloatMotion[] =>
	!motions ? [] : Array.isArray(motions) ? [...(motions as readonly FloatMotion[])] : [motions as FloatMotion]

/**
 * Where a list of motions is in a def: its own (`motion`) or its merge's pulse (`merge.pulse`)
 *
 * @internal
 */
export type MotionsAt = 'motion' | 'merge.pulse'

/**
 * A def's motions at a place, as a list to change; written back with `putMotions`
 *
 * @internal
 */
export const motionsAt = (def: FloatDef, at: MotionsAt): FloatMotion[] => motionList(getAt(def, at) as FloatMotion | FloatMotion[] | undefined)

/**
 * A list of motions written back: none takes the field away (a def's own then rise as the client does)
 *
 * @internal
 */
export function putMotions(def: FloatDef, at: MotionsAt, motions: FloatMotion[]): void {
	setAt(def, at, motions.length ? motions : undefined)
}

/**
 * A motion added at the end of a list
 *
 * @internal
 */
export function addMotion(def: FloatDef, at: MotionsAt, kind: string): void {
	const list = motionsAt(def, at)
	// a def that said no motion rose as the client's: it keeps rising beside what is added
	if (at === 'motion' && !list.length && def.motion === undefined && kind !== 'rise') list.push({ rise: 1.5 })
	list.push(NEW_MOTIONS[kind].made())
	putMotions(def, at, list)
}

/**
 * A motion taken away
 *
 * @internal
 */
export function removeMotion(def: FloatDef, at: MotionsAt, index: number): void {
	const list = motionsAt(def, at)
	list.splice(index, 1)
	// (an empty list of its own motions is no motion: the client's rise; said as none, it stays)
	if (at === 'motion' && !list.length) setAt(def, 'motion', [])
	else putMotions(def, at, list)
}

/**
 * A motion moved up (-1) or down (1): where it is now
 *
 * @internal
 */
export function moveMotion(def: FloatDef, at: MotionsAt, index: number, by: -1 | 1): number {
	const list = motionsAt(def, at)
	const to = index + by
	if (to < 0 || to >= list.length) return index
	const [motion] = list.splice(index, 1)
	list.splice(to, 0, motion)
	putMotions(def, at, list)
	return to
}

/**
 * A field of a motion set: a number, an ease (undefined takes it away)
 *
 * @internal
 */
export function setMotionField(def: FloatDef, at: MotionsAt, index: number, path: string, value: unknown): void {
	const list = motionsAt(def, at)
	const motion = list[index]
	if (!motion) return
	const copy = JSON.parse(JSON.stringify(motion)) as FloatMotion
	setAt(copy, path, value)
	list[index] = copy
	putMotions(def, at, list)
}

/**
 * A motion said in words, for its row: `Rise 1.5`, `Pop 1.6× 0.15 s`
 *
 * @internal
 */
export function motionLabel(motion: FloatMotion): string {
	const kind = motionKind(motion)
	const label = NEW_MOTIONS[kind]?.label ?? 'In code'
	const m = motion as Record<string, unknown>
	if (kind === 'rise') return `${label} ${m.rise}`
	if (kind === 'pop') return `${label} ${(m.pop as { from: number }).from}×`
	if (kind === 'scaleBy')
		return typeof m.scaleBy === 'number' ? `Size ×${m.scaleBy}` : typeof m.scaleBy === 'function' ? 'Size by amount, in code' : label
	return label
}
