/**
 * A shape drawn by a shader of one's own: a material kind of WGSL (`MaterialKind`), its copies each carrying floats of
 * their own beside their place (a colour, the time, a blow's ripple). What the shield's and the portal's looks draw
 * with (`./shield.look.ts`, `./portal.look.ts`)
 */
import type { Batch, Geometry, Material, MaterialKind, Renderer } from '@v12-engine/client/lite'

/** A copy's place: where, turned about y then tipped about x, as big as `scale` */
export interface KindPlace {
	x: number
	y: number
	z: number
	yaw?: number
	pitch?: number
	scale?: number
}

export interface KindCopy {
	set(place: KindPlace): void
	/** Its own floats, from the first (as many as the kind's `floats`) */
	floats(values: ArrayLike<number>): void
	remove(): void
}

export interface KindCopies {
	add(place: KindPlace): KindCopy
	dispose(): void
}

/** The vertex shader's input of such a kind: the shape's place, normal and uv, the copy's matrix, its own floats in fours from location 7 */
export const kindInput = (fours: number): string => /* wgsl */ `
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) world0: vec4f,
	@location(4) world1: vec4f,
	@location(5) world2: vec4f,
	@location(6) world3: vec4f,
${Array.from({ length: fours }, (_, i) => `\t@location(${7 + i}) own${i}: vec4f,`).join('\n')}
}
`

/** A kind of one's own: its shader (`vertexMain`, `fragmentMain`, after `kindInput`), `floats` of its own a copy (a multiple of four) */
export const ownKind = (name: string, floats: number, view: string): MaterialKind => ({
	name,
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' }
	],
	copyFloats: () => floats,
	view: () => view,
	cascade: () => undefined
})

/** The copies of one shape drawn with a kind, blended over what is behind (writing no depth), seen from both sides */
export function kindCopies(
	renderer: Renderer,
	kind: MaterialKind,
	shape: { positions: Float32Array; normals: Float32Array; uvs: Float32Array; indices: Uint32Array },
	capacity = 16
): KindCopies {
	const floats = kind.copyFloats('')
	const geometry: Geometry = renderer.geometry({ positions: shape.positions, normals: shape.normals, uvs: shape.uvs, indices: shape.indices })
	const material: Material = renderer.kindMaterial(kind, { bindings: [], resources: {}, backFaceCulling: false, blend: true, order: 3 })
	const matrices = new Float32Array(capacity * 16)
	const extra = new Float32Array(capacity * floats)
	const batch: Batch = renderer.batch(geometry, material, matrices, 0, { extra, moving: true, velocity: false })
	/** Which copy is in each slot, the first `count` of them drawn */
	const slots: { at: number }[] = []
	const write = (copy: { at: number }, place: KindPlace) => {
		const { x, y, z, yaw = 0, pitch = 0, scale = 1 } = place
		const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)]
		// T * Ry(yaw) * Rx(pitch) * S, by columns
		matrices.set([cy * scale, 0, -sy * scale, 0, sy * sp * scale, cp * scale, cy * sp * scale, 0, sy * cp * scale, -sp * scale, cy * cp * scale, 0, x, y, z, 1], copy.at * 16)
		batch.touch(slots.length)
	}
	return {
		add(place) {
			if (slots.length >= capacity) throw new Error(`${kind.name}: more than ${capacity} copies`)
			const copy = { at: slots.length }
			slots.push(copy)
			write(copy, place)
			return {
				set: (next) => write(copy, next),
				floats: (values) => {
					extra.set(values, copy.at * floats)
					batch.touchExtra(copy.at, copy.at + 1)
				},
				remove: () => {
					const index = slots.indexOf(copy)
					if (index < 0) return
					// the last copy moved into its slot
					const last = slots.pop()!
					if (last !== copy) {
						matrices.copyWithin(copy.at * 16, last.at * 16, last.at * 16 + 16)
						extra.copyWithin(copy.at * floats, last.at * floats, last.at * floats + floats)
						last.at = copy.at
						slots[index] = last
					}
					batch.touch(slots.length)
				}
			}
		},
		dispose() {
			slots.length = 0
			batch.dispose()
			geometry.dispose()
		}
	}
}

/** A sphere `diameter` across, with uvs */
export function sphereShape(diameter: number, segments = 32) {
	const positions: number[] = []
	const normals: number[] = []
	const uvs: number[] = []
	const indices: number[] = []
	const rings = segments
	const around = segments * 2
	for (let ring = 0; ring <= rings; ring++) {
		const v = ring / rings
		const phi = v * Math.PI
		for (let step = 0; step <= around; step++) {
			const u = step / around
			const theta = u * Math.PI * 2
			const n = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)]
			positions.push(n[0] * diameter * 0.5, n[1] * diameter * 0.5, n[2] * diameter * 0.5)
			normals.push(...n)
			uvs.push(u, v)
		}
	}
	for (let ring = 0; ring < rings; ring++)
		for (let step = 0; step < around; step++) {
			const a = ring * (around + 1) + step
			const b = a + around + 1
			indices.push(a, b, a + 1, b, b + 1, a + 1)
		}
	return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}

/** A disc `radius` across in x and y, facing z, its uv from a corner to the other  */
export function discShape(radius: number, tessellation = 64) {
	const positions = [0, 0, 0]
	const normals = [0, 0, -1]
	const uvs = [0.5, 0.5]
	const indices: number[] = []
	for (let i = 0; i <= tessellation; i++) {
		const angle = (i / tessellation) * Math.PI * 2
		const [c, s] = [Math.cos(angle), Math.sin(angle)]
		positions.push(c * radius, s * radius, 0)
		normals.push(0, 0, -1)
		uvs.push((c + 1) / 2, (1 - s) / 2)
		if (i > 0) indices.push(0, i, i + 1)
	}
	return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
}
