/**
 * Where the pointer takes hold of a made thing (`prop.ts`): a box about its moving part that is not seen and hears the
 * pointer for it. A model has no part in that itself. Where the pointer is on the box is told in shares of its width and
 * height, so that a weight goes to where its chain was taken, a bead to where its rail was
 */
import type { KitHit } from '@v12-engine/client'
import { Mesh, WHOLE } from './mesh'
import { clamp, type Point } from './motion'
import type { Parts, Pressable, Stage } from './stage'
import { Touch, type TouchOptions } from './touch'

export interface ZoneDef {
	id: string
	/** Its middle */
	at: Point
	/** Which way its front looks, as the maps say a facing */
	facing: number
	width: number
	height: number
	deep?: number
	touch?: Omit<TouchOptions, 'dragged'>
	/** Held and slid: where on it, 0 to 1 across as it is seen from its front and 0 to 1 up */
	slid?(across: number, up: number): void
}

/** A zone on the stage, and its touch for what shows the thing lit */
export async function zone(stage: Stage, { kit }: Parts, def: ZoneDef): Promise<{ thing: Pressable; touch: Touch }> {
	// a picture with nothing in it: every pixel of the box is cut away, its box is still met by the pointer
	const canvas = Object.assign(document.createElement('canvas'), { width: 4, height: 4 })
	const picture = await kit.draw.picture(canvas)
	const mesh = new Mesh()
	mesh.block([0, 0, 0], [def.width, def.height, def.deep ?? 0.3], WHOLE)
	const set = kit.draw.once(mesh.done(), { picture })
	const copy = set.add({ x: def.at.x, y: def.at.y, z: def.at.z, yaw: def.facing + Math.PI })
	const slid = def.slid && ((hit: KitHit) => def.slid?.(clamp(0.5 - hit.local.x / def.width, 0, 1), clamp(0.5 + hit.local.y / def.height, 0, 1)))
	const touch = new Touch(stage, def.id, { ...def.touch, ...(slid && { dragged: slid }) })
	touch.listen(copy)
	const thing: Pressable = {
		id: def.id,
		focus: (on) => touch.focus(on),
		press: () => touch.press(),
		middle: () => def.at,
		frame(dt) {
			touch.frame(dt)
			if (touch.lit) stage.noticed = thing
		},
		dispose() {
			set.dispose()
			picture.dispose()
		}
	}
	stage.add(thing)
	return { thing, touch }
}
