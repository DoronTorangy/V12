/**
 * Where the pointer takes hold of a made thing (`prop.ts`): a box about its moving part that is not seen and hears the
 * pointer for it. A model has no part in that itself. Where the pointer is on the box is told in shares of its width and
 * height, so that a weight goes to where its chain was taken, a bead to where its rail was
 */
import type { KitCopy, KitHit, LiteRenderKit } from '@v12-engine/client'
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

/** A box for the pointer about a thing: its middle from the thing's own (that itself when left out), and its size */
export interface HoldBox {
	middle?: [number, number, number]
	size: [number, number, number]
}

/**
 * What the pointer finds in a thing's place, never seen. The thing itself is not what is pressed where it moves as it is lit or
 * pressed: a board swings out from under a pointer at its edge, and the press is lost
 */
export async function hold(kit: LiteRenderKit, box: HoldBox, place: Parameters<KitCopy['set']>[0]): Promise<{ copy: KitCopy; dispose(): void }> {
	// a picture with nothing in it: every pixel of the box is cut away, its box is still met by the pointer
	const picture = await kit.draw.picture(new ImageData(4, 4))
	const mesh = new Mesh()
	mesh.block(box.middle ?? [0, 0, 0], box.size, WHOLE)
	const set = kit.draw.once(mesh.done(), { picture })
	return {
		copy: set.add(place),
		dispose() {
			set.dispose()
			picture.dispose()
		}
	}
}

/** How many times as large a zone is while it is held: a hand that slides something strays from it */
const STRAYS = 5

/** A zone on the stage, and its touch for what shows the thing lit */
export async function zone(stage: Stage, { kit }: Parts, def: ZoneDef): Promise<{ thing: Pressable; touch: Touch }> {
	const place = { ...def.at, yaw: def.facing + Math.PI }
	const { copy, dispose } = await hold(kit, { size: [def.width, def.height, def.deep ?? 0.3] }, place)
	let scale = 1
	const share = (along: number, whole: number) => clamp(0.5 + along / whole, 0, 1)
	// (from where it was met in the world: what is met may as well be the tag beside it, or the zone as large as it is while held)
	const right = { x: -Math.cos(def.facing), z: Math.sin(def.facing) }
	const slid =
		def.slid &&
		(({ point }: KitHit) => {
			const across = (point.x - def.at.x) * right.x + (point.z - def.at.z) * right.z
			def.slid?.(share(across, def.width), share(point.y - def.at.y, def.height))
		})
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
			const now = slid && touch.held ? STRAYS : 1
			if (now === scale) return
			scale = now
			copy.set({ ...place, scale: [scale, scale, 1] })
		},
		dispose
	}
	stage.add(thing)
	return { thing, touch }
}
