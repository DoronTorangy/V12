import { CAPTURE_FIELDS, CAPTURE_KIND } from '@v12-engine/engine'
import type { MapKindDef } from './kinds'

/*
 * Capture points in the editor (master plan FI2): a kind of thing of the game's own, placed with a click, drawn as
 * a ring as far as it reaches, with its fields in the Inspector. The rules are the engine's `capturePack`, which
 * reads the map's things of this kind
 */

/**
 * The capture point as a kind the editor places: for an editor extension's `kinds` (or `EditorScene.kinds`). Its
 * fields are the engine's `CAPTURE_FIELDS`: the reach, the seconds to take, what it does contested, whose it is at the
 * start; the ring is as far as it reaches
 *
 * @beta
 */
export const captureKind: MapKindDef = {
	id: CAPTURE_KIND,
	name: 'Capture point',
	hint: 'A place a side takes by standing in it: click to put one down',
	icon: 'tool.circle',
	key: 'KeyU',
	color: [0.45, 0.9, 0.6],
	fields: [...CAPTURE_FIELDS],
	reach: 'radius',
	label: (thing) => thing.name ?? 'Capture point'
}
