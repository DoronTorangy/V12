/**
 * What a model file is made of, read from its bytes: a KayKit character of the shared assets (nine meshes, a skeleton
 * of 23 bones, its rig's 38 clips in a file beside it, a WebP picture in the file), the rig's clips, and a file made here for what those do not have: a mesh of several
 * parts, a strip, shapes to blend, a texture in two materials, pictures of each kind
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { modelAnatomy, pictureSize } from '#client/client/modelAnatomy'

const KNIGHT = new URL('../../assets/groups/characters/models/characters/knight.glb', import.meta.url)
const RIG = new URL('../../assets/groups/characters/models/characters/rig_medium_clips.glb', import.meta.url)
const bytesOf = (path: URL) => {
	const file = readFileSync(path)
	return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer
}
const json = (value: object) => new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer

describe('modelAnatomy', () => {
	it('reads a character: its meshes, skeleton, clips and the picture in it', () => {
		const anatomy = modelAnatomy(bytesOf(KNIGHT))
		expect(anatomy.file.generator).toMatch(/glTF-Transform/)
		expect(anatomy.totals).toMatchObject({ meshes: 9, primitives: 9, bones: 23, animations: 0, materials: anatomy.materials.length })
		// its clips are its rig's, in a file beside it
		expect(anatomy.file.clipsIn).toEqual(['rig_medium_clips.glb'])
		expect(anatomy.totals.triangles).toBeGreaterThan(1000)
		expect(anatomy.skins).toEqual([expect.objectContaining({ bones: 23, influences: 4 })])
		// a part, as the loader names the mesh it makes of it: the node's name, its one primitive
		const parts = (nodes: typeof anatomy.tree): string[] =>
			nodes.flatMap((node) => [...(node.mesh?.primitives.map((p) => p.drawnAs) ?? []), ...parts(node.children)])
		expect(parts(anatomy.tree)).toContain('Knight_Body')
		const body = anatomy.tree
			.flatMap(function all(node): typeof anatomy.tree {
				return [node, ...node.children.flatMap(all)]
			})
			.find((node) => node.name === 'Knight_Body')!
		expect(body.kind).toBe('mesh')
		expect(body.mesh!.primitives[0].attributes).toEqual(['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'])
		const texture = anatomy.textures[0]
		expect(texture.mime).toBe('image/webp')
		expect(texture.width).toBeGreaterThan(0)
		expect(texture.memory).toBe(Math.round((texture.width! * texture.height! * 16) / 3))
		expect(texture.usedBy).toContain(0)
		// the rig's: nodes and clips, nothing drawn. Every clip moves something; all but its poses (one frame: Death_A_Pose) take time
		const rig = modelAnatomy(bytesOf(RIG))
		expect(rig.totals).toMatchObject({ meshes: 0, animations: 38 })
		expect(rig.file.clipsIn).toBeUndefined()
		expect(rig.animations.every((clip) => clip.channels > 0)).toBe(true)
		expect(rig.animations.filter((clip) => clip.seconds === 0).every((clip) => /Pose/.test(clip.name))).toBe(true)
	})

	it('reads what the file does not have: parts of a mesh, strips, shapes, a texture shared, an unlit material', () => {
		const anatomy = modelAnatomy(
			json({
				asset: { version: '2.0' },
				extensionsUsed: ['KHR_materials_unlit'],
				accessors: [
					{ componentType: 5126, count: 8, type: 'VEC3', min: [0, 0, 0], max: [1, 2, 3] },
					{ componentType: 5123, count: 36, type: 'SCALAR' },
					{ componentType: 5126, count: 6, type: 'VEC3' }
				],
				meshes: [
					{
						name: 'crate',
						primitives: [
							{ attributes: { POSITION: 0 }, indices: 1, material: 0 },
							{ attributes: { POSITION: 2 }, mode: 5, material: 1, targets: [{ POSITION: 2 }, { POSITION: 2 }] }
						]
					}
				],
				materials: [
					{ name: 'wood', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } },
					{ name: 'glow', extensions: { KHR_materials_unlit: {} }, alphaMode: 'MASK', pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }
				],
				textures: [{ source: 0 }],
				images: [{ uri: 'wood.png' }],
				nodes: [{ name: 'root', children: [1] }, { mesh: 0 }],
				scenes: [{ nodes: [0] }]
			})
		)
		const [root] = anatomy.tree
		expect(root.kind).toBe('node')
		const crate = root.children[0]
		expect(crate.name).toBe('node1')
		expect(crate.mesh!.primitives.map((p) => [p.drawnAs, p.vertices, p.triangles, p.mode, p.targets])).toEqual([
			['node1_primitive0', 8, 12, 'triangles', 0],
			['node1_primitive1', 6, 4, 'strip', 2]
		])
		expect(crate.mesh!.primitives[0]).toMatchObject({ vertexBytes: 96, indexBytes: 72, min: [0, 0, 0], max: [1, 2, 3] })
		expect(anatomy.totals).toMatchObject({ primitives: 2, vertices: 14, triangles: 16, morphTargets: 2 })
		expect(anatomy.materials.map((m) => [m.name, m.kind, m.alpha, m.metallic])).toEqual([
			['wood', 'pbr', 'opaque', 0],
			['glow', 'unlit', 'mask', 1]
		])
		// a picture next to the file: its size is not known from here
		expect(anatomy.textures[0]).toMatchObject({ name: 'wood.png', usedBy: [0, 1], width: undefined, memory: undefined })
	})

	it('knows the size of a picture from its first bytes', () => {
		const png = new Uint8Array(24)
		png.set([0x89, 0x50, 0x4e, 0x47], 0)
		png.set([0, 0, 2, 0, 0, 0, 1, 0], 16)
		expect(pictureSize(png)).toEqual({ width: 512, height: 256 })
		// a JPEG: its start, a segment to step over, then the frame's header
		const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 64, 0, 128, 3, 0, 0, 0, 0])
		expect(pictureSize(jpeg)).toEqual({ width: 128, height: 64 })
		const webp = new Uint8Array(30)
		webp.set(
			[...'RIFF'].map((c) => c.charCodeAt(0)),
			0
		)
		webp.set(
			[...'WEBPVP8X'].map((c) => c.charCodeAt(0)),
			8
		)
		webp.set([255, 0, 0, 127, 0, 0], 24)
		expect(pictureSize(webp)).toEqual({ width: 256, height: 128 })
		const ktx = new Uint8Array(28)
		ktx.set([0xab, ...'KTX 20'.split('').map((c) => c.charCodeAt(0))], 0)
		ktx.set([0, 4, 0, 0, 0, 2, 0, 0], 20)
		expect(pictureSize(ktx)).toEqual({ width: 1024, height: 512 })
		expect(pictureSize(new Uint8Array(8))).toBeUndefined()
	})
})
