/** The iron as `art/ironname/build.py` wrote it, read: the word and a link as shapes, and the pictures laid on them */
import type { Geometry, Renderer } from '@v12-engine/client/lite'

const FOLDER = '/models/ironname/'

/** The streams the iron's shapes have beside their places */
export const IRON_STREAMS = [
	{ name: 'normal', format: 'float32x3' },
	{ name: 'uv', format: 'float32x2' }
] as const

interface Gltf {
	nodes: { name: string; mesh: number; translation: number[]; scale: number[] }[]
	meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
	accessors: { bufferView: number; componentType: number; count: number; type: 'SCALAR' | 'VEC2' | 'VEC3' }[]
	bufferViews: { byteOffset: number; byteLength: number; byteStride?: number }[]
}

export interface Shape {
	positions: Float32Array
	normals: Float32Array
	/** How open each point is to the sky, and how much of an edge */
	uvs: Float32Array
	indices: Uint32Array
}

async function fetched(name: string): Promise<Response> {
	const answer = await fetch(FOLDER + name)
	if (!answer.ok) throw new Error(`${FOLDER + name}: ${answer.status}`)
	return answer
}

/** Reads the shapes of the iron's file by their names: whole numbers in it, made into what they stand for */
export function shapesOf(file: ArrayBuffer): Record<string, Shape> {
	const head = new DataView(file)
	const long = head.getUint32(12, true)
	const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))) as Gltf
	const start = 28 + long
	const read = (accessor: number, move: readonly number[] = [0, 0, 0], scale: readonly number[] = [1, 1, 1]): Float32Array => {
		const { bufferView, componentType, count, type } = gltf.accessors[accessor]
		const { byteOffset, byteStride } = gltf.bufferViews[bufferView]
		const across = type === 'VEC3' ? 3 : 2
		const out = new Float32Array(count * across)
		for (let i = 0; i < count; i++)
			for (let k = 0; k < across; k++) {
				const at = start + byteOffset + i * byteStride!
				const share =
					componentType === 5123
						? head.getUint16(at + k * 2, true) / 65535
						: componentType === 5120
							? head.getInt8(at + k) / 127
							: head.getUint8(at + k) / 255
				out[i * across + k] = move[k] + share * scale[k]
			}
		return out
	}
	const shapes: Record<string, Shape> = {}
	for (const { name, mesh, translation, scale } of gltf.nodes) {
		const { attributes, indices } = gltf.meshes[mesh].primitives[0]
		const view = gltf.bufferViews[gltf.accessors[indices].bufferView]
		shapes[name] = {
			positions: read(attributes.POSITION, translation, scale),
			normals: read(attributes.NORMAL),
			uvs: read(attributes._WEAR),
			indices: new Uint32Array(file.slice(start + view.byteOffset, start + view.byteOffset + view.byteLength))
		}
	}
	return shapes
}

export interface IronFiles {
	shapes: Record<string, Shape>
	face: ImageBitmap
	stain: ImageBitmap
	grain: ImageBitmap
}

/** All of it fetched (once: the browser keeps it), the pictures' numbers untouched by any colour space */
export async function ironFiles(): Promise<IronFiles> {
	const bitmap = async (name: string) =>
		createImageBitmap(await (await fetched(name)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
	const [iron, face, stain, grain] = await Promise.all([
		fetched('iron.glb').then((it) => it.arrayBuffer()),
		bitmap('face.webp'),
		bitmap('stain.webp'),
		bitmap('grain.webp')
	])
	return { shapes: shapesOf(iron), face, stain, grain }
}

/** A flat square of 1 by 1 about its middle, or from its foot up (`along`: y from 0 to 1) */
export function square(renderer: Renderer, along = false): Geometry {
	const low = along ? 0 : -0.5
	return renderer.geometry({
		positions: Float32Array.of(-0.5, low, 0, 0.5, low, 0, 0.5, low + 1, 0, -0.5, low + 1, 0),
		indices: Uint32Array.of(0, 1, 2, 0, 2, 3)
	})
}

/** A tube of length 1: x along it, y and z round it. What a drop or a string of blood is bent out of */
export function tube(renderer: Renderer, along = 26, around = 10): Geometry {
	const positions = new Float32Array((along + 1) * around * 3)
	const indices: number[] = []
	for (let i = 0; i <= along; i++)
		for (let j = 0; j < around; j++) {
			const turn = (j / around) * 2 * Math.PI
			positions.set([i / along, Math.cos(turn), Math.sin(turn)], (i * around + j) * 3)
			if (i === along) continue
			const [a, b] = [i * around + j, i * around + ((j + 1) % around)]
			indices.push(a, b, a + around, b, b + around, a + around)
		}
	return renderer.geometry({ positions, indices: Uint32Array.from(indices) })
}
