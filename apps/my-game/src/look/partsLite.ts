import type { ShapeDef, UnitVisual } from '@v12-engine/client'
import { DRIFTWOOD, HEARTH_GOLD, type Rgb, RUSSET, SKIN, STONE_GREY, UNDYED, VARREK_BLACK } from './palette'

/**
 * The part recipes (`parts.ts`, the same recipes) for the units drawn on the client's own renderer
 * (`UnitVisual`): looks made of boxes, cylinders, cones, spheres and pyramids until models come.
 * A recipe gives the parts and the height of a look as that renderer's units read them (`UnitVisual`: a look with no
 * Babylon node in it). Sizes are metres: a person 1.7 high, a hero 1.9. No part moves.
 * Beside `parts.ts` while the game is drawn by either renderer; the one file once it is drawn by the new one alone
 */

type Look = Pick<UnitVisual, 'height'> & { shapes: ShapeDef[] }

const part = (
	shape: ShapeDef['shape'],
	size: [number, number, number],
	offset: [number, number, number],
	color: ShapeDef['color'],
	more: Partial<ShapeDef> = {}
): ShapeDef => ({
	shape,
	size,
	offset,
	color,
	...more
})

/** What a person may wear besides their cloth */
export interface PersonOptions {
	height?: number
	hood?: boolean
	pack?: boolean
	hat?: boolean
	/** A cape behind: a hero's, in their colour */
	cape?: Rgb
	/** The skin of the face and hands */
	skin?: Rgb
}

/** A person: a cylinder body, a sphere head, a hood or a hat, a pack on the back, and their side's colour as a sash across the chest */
export function person(cloth: Rgb, { height = 1.7, hood, pack, hat, cape, skin = SKIN }: PersonOptions = {}): Look {
	const k = height / 1.7
	const parts: ShapeDef[] = [
		part('cylinder', [0.5 * k, 0.9 * k, 0.5 * k], [0, 0.6 * k, 0], cloth),
		part('cylinder', [0.36 * k, 0.4 * k, 0.36 * k], [0, 0.18 * k, 0], cloth),
		part('sphere', [0.35 * k, 0.35 * k, 0.35 * k], [0, 1.25 * k, 0], skin),
		part('box', [0.52 * k, 0.1 * k, 0.06 * k], [0, 0.85 * k, 0.24 * k], 'team', { turn: 0, tilt: 0.5 })
	]
	if (hood) parts.push(part('cone', [0.42 * k, 0.3 * k, 0.42 * k], [0, 1.42 * k, -0.02], cloth))
	if (hat)
		parts.push(
			part('cylinder', [0.62 * k, 0.05 * k, 0.62 * k], [0, 1.42 * k, 0], cloth),
			part('cylinder', [0.3 * k, 0.16 * k, 0.3 * k], [0, 1.5 * k, 0], cloth)
		)
	if (pack) parts.push(part('box', [0.36 * k, 0.4 * k, 0.2 * k], [0, 0.8 * k, -0.3 * k], DRIFTWOOD))
	if (cape) parts.push(part('box', [0.55 * k, 0.95 * k, 0.05 * k], [0, 0.65 * k, -0.28 * k], cape, { tilt: -0.12 }))
	return { height: height + 0.1, shapes: parts }
}

/** A hero: a person at 1.9 with a cape of their own colour */
export const hero = (cloth: Rgb, cape: Rgb, more: PersonOptions = {}): Look => person(cloth, { height: 1.9, cape, ...more })

/** A look with parts added */
export const withParts = (look: Look, ...parts: ShapeDef[]): Look => ({ height: look.height, shapes: [...look.shapes, ...parts] })

/** A long thing held upright in the right hand: a spear, a staff, a hoe's shaft */
const held = (look: Look, length: number, color: Rgb, top?: ShapeDef): Look => {
	const k = (look.height - 0.1) / 1.7
	const shaft = part('cylinder', [0.05, length, 0.05], [0.32 * k, length / 2 + 0.1, 0.1], color)
	return withParts(look, shaft, ...(top ? [top] : []))
}

/** A spear: a shaft and a bronze or iron point */
export const withSpear = (look: Look, point: Rgb = STONE_GREY): Look =>
	held(look, 2, DRIFTWOOD, part('cone', [0.1, 0.25, 0.1], [0.32, 2.2, 0.1], point))

/** A bow in the left hand */
export const withBow = (look: Look): Look => withParts(look, part('box', [0.05, 1.3, 0.05], [-0.34, 0.95, 0.12], DRIFTWOOD, { tilt: 0.1 }))

/** A shield on the left arm */
export const withShield = (look: Look, color: Rgb, { tall = false } = {}): Look =>
	withParts(
		look,
		tall
			? part('box', [0.5, 0.9, 0.08], [-0.34, 0.7, 0.18], color)
			: part('cylinder', [0.55, 0.06, 0.55], [-0.34, 0.8, 0.16], color, { tilt: Math.PI / 2 })
	)

/** A hoe: a shaft and an iron edge */
export const withHoe = (look: Look): Look => held(look, 1.5, DRIFTWOOD, part('box', [0.22, 0.06, 0.12], [0.32, 1.65, 0.18], STONE_GREY))

/** A staff with something at its top: a glass float, an antler */
export const withStaff = (look: Look, top: Rgb = DRIFTWOOD): Look =>
	held(look, 1.8, DRIFTWOOD, part('sphere', [0.16, 0.16, 0.16], [0.32, 1.95, 0.1], top))

/** A lantern, lit: a small gold sphere on a short cord in the left hand */
export const withLantern = (look: Look): Look =>
	withParts(
		look,
		part('cylinder', [0.02, 0.25, 0.02], [-0.32, 0.9, 0.16], VARREK_BLACK),
		part('sphere', [0.16, 0.18, 0.16], [-0.32, 0.72, 0.16], HEARTH_GOLD)
	)

/** A torch: a short shaft with a flame */
export const withTorch = (look: Look): Look => held(look, 0.8, DRIFTWOOD, part('cone', [0.16, 0.3, 0.16], [0.32, 1.05, 0.1], HEARTH_GOLD))

/** A long shovel (a Dredger's) */
export const withShovel = (look: Look): Look => held(look, 1.6, DRIFTWOOD, part('box', [0.2, 0.25, 0.04], [0.32, 0.2, 0.18], STONE_GREY))

/** An oar over the shoulder */
export const withOar = (look: Look): Look => withParts(look, part('box', [0.06, 2, 0.06], [0.3, 1.1, -0.1], DRIFTWOOD, { tilt: 0.9 }))

/** A crook */
export const withCrook = (look: Look): Look =>
	held(look, 1.7, DRIFTWOOD, part('cylinder', [0.18, 0.05, 0.18], [0.32, 1.85, 0.1], DRIFTWOOD, { tilt: Math.PI / 2 }))

/** A horse: a box body, a cylinder neck, a box head, four thin legs */
export function horse(coat: Rgb): Look {
	return {
		height: 1.8,
		shapes: [
			part('box', [0.6, 0.6, 1.5], [0, 1.05, 0], coat),
			part('cylinder', [0.25, 0.7, 0.25], [0, 1.45, 0.75], coat, { tilt: 0.6 }),
			part('box', [0.24, 0.24, 0.5], [0, 1.75, 1.0], coat),
			...[-0.22, 0.22].flatMap((x) => [-0.55, 0.55].map((z) => part('cylinder', [0.12, 0.8, 0.12], [x, 0.4, z], coat))),
			part('box', [0.62, 0.08, 0.6], [0, 1.38, -0.05], 'team')
		]
	}
}

/** A rider: the person sat on the horse */
export function rider(who: Look, mount: Look): Look {
	const up = 1.0
	return {
		height: who.height + up,
		shapes: [
			...mount.shapes,
			...who.shapes.map((each) => ({ ...each, offset: [each.offset[0], each.offset[1] + up, each.offset[2] * 0.6] as [number, number, number] }))
		]
	}
}

/** A cow: a long box, a box head, two cones for horns */
export function cow(coat: Rgb = RUSSET): Look {
	return {
		height: 1.4,
		shapes: [
			part('box', [0.7, 0.7, 1.4], [0, 0.85, 0], coat),
			part('box', [0.4, 0.4, 0.45], [0, 1.0, 0.85], coat),
			part('cone', [0.08, 0.35, 0.08], [0.25, 1.25, 0.9], UNDYED, { tilt: 0.2, turn: 0.9 }),
			part('cone', [0.08, 0.35, 0.08], [-0.25, 1.25, 0.9], UNDYED, { tilt: 0.2, turn: -0.9 }),
			...[-0.25, 0.25].flatMap((x) => [-0.5, 0.5].map((z) => part('cylinder', [0.14, 0.55, 0.14], [x, 0.27, z], coat)))
		]
	}
}

/** A hut: a round or square body with a cone or pyramid roof */
export function hut(w: number, h: number, color: Rgb, roof: Rgb, { round = true } = {}): Look {
	return {
		height: h * 1.8,
		shapes: [
			part(round ? 'cylinder' : 'box', [w, h, w], [0, h / 2, 0], color),
			part(round ? 'cone' : 'pyramid', [w * 1.15, h * 0.8, w * 1.15], [0, h + h * 0.4, 0], roof)
		]
	}
}

/** A hall: a long box with a pyramid roof and a box chimney */
export function hall(w: number, d: number, h: number, walls: Rgb, roof: Rgb): Look {
	return {
		height: h * 2,
		shapes: [
			part('box', [w, h, d], [0, h / 2, 0], walls),
			part('pyramid', [w * 1.1, h * 0.8, d * 1.05], [0, h + h * 0.4, 0], roof),
			part('box', [0.5, h * 0.7, 0.5], [w * 0.3, h * 1.5, d * 0.25], STONE_GREY)
		]
	}
}

/** A stretch of wall a cell long */
export const wallSegment = (len: number, h: number, color: Rgb): Look => ({
	height: h + 0.4,
	shapes: [part('box', [len, h, 0.9], [0, h / 2, 0], color)]
})

/** A tower: a cylinder with a cone on top */
export const tower = (h: number, color: Rgb, roof: Rgb): Look => ({
	height: h + 1.2,
	shapes: [part('cylinder', [1.2, h, 1.2], [0, h / 2, 0], color), part('cone', [1.5, 1.2, 1.5], [0, h + 0.6, 0], roof)]
})

/** A tent: a pyramid of canvas */
export const tent = (w: number, color: Rgb = UNDYED): Look => ({ height: w * 0.9, shapes: [part('pyramid', [w, w * 0.8, w], [0, w * 0.4, 0], color)] })

/** A tree of the Lowmarch, wind-bent: a cone on a cylinder */
export const treeParts = (h: number, crown: Rgb, trunk: Rgb = DRIFTWOOD): Look => ({
	height: h,
	shapes: [
		part('cylinder', [0.25, h * 0.5, 0.25], [0, h * 0.25, 0], trunk, { tilt: 0.15 }),
		part('cone', [h * 0.45, h * 0.6, h * 0.45], [0.15, h * 0.7, 0], crown, { tilt: 0.25 })
	]
})

/** A rock: a grey sphere, flattened */
export const rock = (size: number, color: Rgb = STONE_GREY): Look => ({
	height: size,
	shapes: [part('sphere', [size * 1.3, size * 0.8, size], [0, size * 0.35, 0], color)]
})

/** Reeds: a cluster of thin cylinders */
export const reedClump = (color: Rgb = [0.55, 0.5, 0.3]): Look => ({
	height: 2,
	shapes: [-0.3, 0, 0.3].flatMap((x, i) =>
		[-0.25, 0.25].map((z, j) => part('cylinder', [0.06, 1.6 + 0.2 * ((i + j) % 2), 0.06], [x, 0.8, z], color, { tilt: 0.1 * (i - 1) }))
	)
})

export { part }
