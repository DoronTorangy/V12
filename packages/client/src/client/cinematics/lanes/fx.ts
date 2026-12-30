import { type Clip, defineLane, playCutFx, type Vec2 } from '#client/client/cinematics/api'
import { isObject, number, point, text } from '@v12-engine/engine'

/**
 * The effects lane: an effect of the game's (`GameView.fx.defs`, `client.fx`) played at a moment, at a place of the map
 * (`where: { x, z }`) or on a unit (`where: 'hero'`, with a `point` of its model), with its knobs (`params`) and
 * `scale`. One that lasts (`for`) plays for all of it, again as it ends by itself sooner, and is stopped as the item
 * ends; one that does not ends on its own. Either is stopped by a seek and as the cinematic is over (as `cut.fx`'s are),
 * played from its start when seeked into, and held while the cinematic is paused
 */

/**
 * A clip of the effects lane: an effect played at a place or on a unit
 *
 * @beta
 */
export interface FxClip extends Clip {
	/** The name of the effect, one of the game's (`GameView.fx.defs`) or a ready-made one */
	fx: string
	/** Where it plays: a spot in cells, or a unit by its name */
	where: Vec2 | string
	/** For an effect on a unit: the point of the unit's model it plays at */
	point?: string
	/** The effect's knobs, by name */
	params?: Record<string, unknown>
	/** How big the effect is, times its own size; 1 when left out */
	scale?: number
}

export const fxLane = defineLane<FxClip>({
	kind: 'fx',
	name: 'Effects',
	read(item, what) {
		const out: FxClip = {
			...item,
			fx: text(item.fx, `${what}.fx`),
			where: typeof item.where === 'string' ? item.where : point(item.where, `${what}.where`)
		}
		if (item.point !== undefined) out.point = text(item.point, `${what}.point`)
		if (item.params !== undefined) {
			if (!isObject(item.params)) throw new Error(`${what}.params is knobs by name`)
			out.params = item.params
		}
		if (item.scale !== undefined) out.scale = number(item.scale, `${what}.scale`)
		return out
	},
	run(cut, item, from) {
		const on = typeof item.where === 'string' ? cut.entity(item.where) : undefined
		if (typeof item.where === 'string' && on === undefined) {
			cut.log.warn('cinematic', `no unit is called "${item.where}" here`, { unit: item.where })
			return
		}
		const play = () =>
			cut.stage.fx(item.fx, {
				...(on !== undefined ? { on } : { at: item.where as Vec2, overFog: true }),
				point: item.point,
				params: item.params,
				scale: item.scale
			})
		// seeked into (a scrub, ▶ from the playhead): played from its start there, unless one that ends by itself is over by then
		return playCutFx(
			cut,
			() => {
				const handle = play()
				if (handle && from > 0 && item.for === undefined && from >= handle.length) {
					handle.stop({ mode: 'at-once' })
					return undefined
				}
				return handle
			},
			{ lasts: item.for !== undefined }
		)
	},
	editor: {
		hint: 'The game’s effects played at a point of the map or on a unit, for a time',
		color: '#c76cd6',
		icon: 'fx',
		fields: [
			{ key: 'fx', kind: 'fx', label: 'Effect', knobs: 'params' },
			{ key: 'where', kind: 'point', label: 'Where', hint: 'A point, or a unit by name' },
			{ key: 'scale', kind: 'number', label: 'Scale' },
			{ key: 'for', kind: 'seconds', label: 'For' }
		],
		label: (item) => item.fx
	}
})
