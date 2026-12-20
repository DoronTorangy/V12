/**
 * Three runes orbiting every adept, made as one
 * comes into view and taken away as it goes, moved every frame round where the client draws it. Made once from the
 * renderer's kit (`LiteRenderKit`): `draw` for a shape copied for every rune, `drawn` for where a unit is this frame, `timers` for a tween
 */
import { ease } from '@v12-engine/client/common'
import type { KitCopy, KitShape, LiteFeatureRenderer, LiteRenderKit } from '@v12-engine/client/lite'

/** How many runes go round each, how far out, how fast (turns a second) */
const RUNES = 3
const RADIUS = 0.95
const SPEED = 0.35

/** An eight-faced gem `size` from its middle to each point, flat-shaded */
function octahedron(size: number): KitShape {
	const points = [
		[size, 0, 0],
		[-size, 0, 0],
		[0, size, 0],
		[0, -size, 0],
		[0, 0, size],
		[0, 0, -size]
	]
	const faces = [
		[0, 2, 4],
		[2, 1, 4],
		[1, 3, 4],
		[3, 0, 4],
		[2, 0, 5],
		[1, 2, 5],
		[3, 1, 5],
		[0, 3, 5]
	]
	const positions = new Float32Array(faces.length * 9)
	const normals = new Float32Array(faces.length * 9)
	const indices = new Uint32Array(faces.length * 3)
	faces.forEach((face, f) => {
		const [a, b, c] = face.map((i) => points[i])
		const n = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]]
		const length = Math.hypot(n[0], n[1], n[2])
		face.forEach((i, k) => {
			positions.set(points[i], f * 9 + k * 3)
			normals.set([n[0] / length, n[1] / length, n[2] / length], f * 9 + k * 3)
			indices[f * 3 + k] = f * 3 + k
		})
	})
	return { positions, normals, indices }
}

/** The runes round the units of a type: `type` is the unit type's id */
export const runesRenderer =
	(type: string, color: [number, number, number]) =>
	(kit: LiteRenderKit): LiteFeatureRenderer => {
		// one shape, every rune a copy of it, unlit in its colour
		const runes = kit.draw.shape('examples.rune', () => octahedron(0.13), { unlit: true })
		/** Each adept's runes, by its id: the copies, how big they have popped in, the tween doing it */
		const orbits = new Map<number, { copies: KitCopy[]; size: number; tween?: number }>()
		let time = 0

		const add = (id: number) => {
			if (orbits.has(id)) return
			const orbit: { copies: KitCopy[]; size: number; tween?: number } = {
				copies: Array.from({ length: RUNES }, () => runes.add({ x: 0, y: -100, z: 0, scale: 0 }, { colour: color })),
				size: 0
			}
			// popping in: from nothing to its size and a little past, and back (`ease.outBack`), over half a second
			orbit.tween = kit.timers.tween(0.5, (t) => void (orbit.size = ease.outBack(t)))
			orbits.set(id, orbit)
		}
		const remove = (id: number) => {
			const orbit = orbits.get(id)
			if (!orbit) return
			if (orbit.tween !== undefined) kit.timers.cancel(orbit.tween)
			for (const copy of orbit.copies) copy.remove()
			orbits.delete(id)
		}

		return {
			sync: (changes) => {
				for (const entity of changes.added) if (entity.def.id === type) add(entity.id)
				for (const entity of changes.removed) remove(entity.id)
				// one that died stays in the state a while, lying: its runes go at once
				for (const entity of changes.changed ?? []) if (entity.health <= 0) remove(entity.id)
			},
			frame: (_alpha, dt) => {
				time += dt
				for (const [id, orbit] of orbits) {
					const drawn = kit.drawn(id)
					orbit.copies.forEach((copy, i) => {
						if (!drawn?.visible) return copy.set({ x: 0, y: -100, z: 0, scale: 0 })
						const angle = (time * SPEED + i / RUNES) * Math.PI * 2 + id
						// round in a ring that tilts as it turns, each rune bobbing on a beat of its own, spinning
						copy.set({
							x: drawn.x + Math.cos(angle) * RADIUS * orbit.size,
							y: drawn.y + 1.1 + Math.sin(angle * 2 + i) * 0.18 * orbit.size,
							z: drawn.z + Math.sin(angle) * RADIUS * orbit.size,
							pitch: time * 2 + i,
							yaw: time * 3,
							scale: orbit.size
						})
					})
				}
			},
			dispose: () => {
				for (const id of [...orbits.keys()]) remove(id)
			}
		}
	}
