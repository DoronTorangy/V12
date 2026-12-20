/**
 * The lite twin of `animationFile.test.ts` (with `liteUnitsLooks` in the client: the same keys on the same bones as
 * the client's group for the shared art's Mixamo files, posed as Babylon poses them, bones guessed by their names):
 * an animation file (AN5) made by the editor and played by the units' models of the renderer of our own
 * (`UnitModels` of `@v12-engine/client/lite-views`, `lite/units/animationFile.ts`). The editor's file is the clip as it
 * is, with its bones and rest and nothing the model draws and who it came from, a skin's bind folded into its nodes'
 * rest, its place in animations/; applied by the table in a look's def to a model whose bones have other names and
 * another rest, on that model's bones by the table, the bone it does not move held, not ready until it is
 * laid; to the same keys as the editor's bake (`retargetClips`); by the bones' names where no table says, the same
 * but for spelling; written into a look with its table, what plays it and its marks.
 *
 * Laid at run time and taken away (`UnitModels.setAnimation`, the client's `ModelLibrary.setAnimation` and
 * `applyAnimation`), its marks and loop put on the look that says none; a file none of whose bones is the model's, or
 * one that did not load, said and the model drawn without it, as the client's.
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { createTestRenderer } from '@v12-engine/render/testing'
import type { ModelDef } from '@v12-engine/client'
import { clientLog } from '@v12-engine/client/common'
import { PART_SHADOWS, PoseRows, ROTATION, UnitModels } from '@v12-engine/client/lite-views'
import { describe, expect, it, vi } from 'vitest'
import type { KeyedClip } from '#editor/clipEdit'
import {
	animationFileFacts,
	animationFilePath,
	appliedLook,
	clipBones,
	emptyClipsFile,
	makeAnimationFile,
	readClip,
	retargetClips
} from '#editor/retarget'

const quarter = (axis: 0 | 1 | 2): [number, number, number, number] => {
	const q: [number, number, number, number] = [0, 0, 0, Math.SQRT1_2]
	q[axis] = Math.SQRT1_2
	return q
}

/** A chain of three bones by these names, each up from the last; `rest` the middle bone's turn; `skinned` with a mesh bound to them */
function rig(names: [string, string, string], rest: [number, number, number, number] = [0, 0, 0, 1], skinned = false) {
	const document = new Document()
	const buffer = document.createBuffer()
	const [a, b, c] = names.map((name) => document.createNode(name))
	a.setTranslation([0, 1, 0]).addChild(b)
	b.setTranslation([0, 1, 0]).setRotation(rest).addChild(c)
	c.setTranslation([0, 1, 0])
	const scene = document.createScene().addChild(a)
	if (skinned) {
		// a triangle on each bone, bound to it wholly
		const accessor = (type: 'VEC3' | 'VEC4' | 'MAT4' | 'SCALAR', array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>) =>
			document.createAccessor().setType(type).setArray(array).setBuffer(buffer)
		const positions = new Float32Array([0, 1, 0, 0.1, 1, 0, 0, 1.1, 0, 0, 2, 0, 0.1, 2, 0, 0, 2.1, 0, 0, 3, 0, 0.1, 3, 0, 0, 3.1, 0])
		const joints = new Uint16Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0])
		const weights = new Float32Array(Array.from({ length: 9 }, () => [1, 0, 0, 0]).flat())
		const primitive = document
			.createPrimitive()
			.setAttribute('POSITION', accessor('VEC3', positions))
			.setAttribute('JOINTS_0', accessor('VEC4', joints))
			.setAttribute('WEIGHTS_0', accessor('VEC4', weights))
			.setIndices(accessor('SCALAR', new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8])))
			.setMaterial(document.createMaterial('skin'))
		const binds = [1, 2, 3].map((y) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -y, 0, 1]).flat()
		const skin = document
			.createSkin()
			.addJoint(a)
			.addJoint(b)
			.addJoint(c)
			.setInverseBindMatrices(accessor('MAT4', new Float32Array(binds)))
		const body = document.createNode('body-mesh').setMesh(document.createMesh('body').addPrimitive(primitive)).setSkin(skin)
		scene.addChild(body)
	}
	return { document, buffer, a, b, c }
}

const swing: KeyedClip = {
	name: 'Swing',
	tracks: [
		{
			bone: 'arm',
			path: 'rotation',
			ease: 'linear',
			keys: [
				{ at: 0, value: [0, 0, 0, 1] },
				{ at: 1, value: quarter(0) }
			]
		}
	]
}

const FILE = 'animations/swing.anim.glb'
const TABLE = { body: 'torso', arm: 'limb', hand: 'end' }

/** The units' models over the test renderer, reading these files */
function modelsOf(files: Record<string, Uint8Array>) {
	;(globalThis as Record<string, unknown>).fetch = async (url: string) => {
		const own = files[url]
		return own
			? { ok: true, status: 200, arrayBuffer: async () => own.slice().buffer }
			: { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }
	}
	const globals = globalThis as Record<string, unknown>
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
	globals.ImageData ??= class {
		constructor(
			readonly data: Uint8ClampedArray,
			readonly width: number,
			readonly height: number
		) {}
	}
	const renderer = createTestRenderer()
	return new UnitModels(renderer, { modelUrl: (src) => src }, new PoseRows(renderer), { skeletons: 4, copies: 4, shadows: PART_SHADOWS })
}

async function files() {
	const source = rig(['body', 'arm', 'hand'])
	const target = rig(['torso', 'limb', 'end'], quarter(2), true)
	return {
		source,
		target,
		data: {
			[FILE]: await makeAnimationFile(source.document, swing, { from: 'knight.glb', def: { marks: [{ name: 'hit', at: 0.5 }] } }),
			'other.glb': await new NodeIO().writeBinary(target.document)
		}
	}
}

/** A clip's turns on a bone of a model, by its name: four floats a key */
function turnsOf(model: Awaited<ReturnType<UnitModels['load']>>, clip: string, bone: string): number[][] | undefined {
	const node = model.rig.names.indexOf(bone)
	const track = model.clips.get(clip)?.tracks.find((each) => each.node === node && each.path === ROTATION)
	if (!track) return undefined
	return Array.from({ length: track.values.length / 4 }, (_, i) => Array.from(track.values.subarray(i * 4, i * 4 + 4)))
}

describe('An animation file on lite (animationFile.test.ts)', () => {
	it('is the clip as it is, with its bones and rest, nothing the model draws and who it came from', async () => {
		const source = rig(['body', 'arm', 'hand'])
		const material = source.document.createMaterial('skin')
		const primitive = source.document.createPrimitive().setMaterial(material)
		source.c.setMesh(source.document.createMesh('blade').addPrimitive(primitive))
		const read = await new NodeIO().readBinary(await makeAnimationFile(source.document, swing, { from: 'knight.glb' }))
		const root = read.getRoot()
		expect(root.listMeshes()).toEqual([])
		expect(root.listMaterials()).toEqual([])
		expect(root.listNodes().map((node) => node.getName())).toEqual(['body', 'arm', 'hand'])
		expect(root.listNodes()[1].getTranslation()).toEqual([0, 1, 0])
		expect(animationFileFacts(read)).toEqual({ clip: 'Swing', from: 'knight.glb' })
		expect(readClip(read, 'Swing')?.tracks[0].bone).toBe('arm')
		expect(readClip(read, 'Swing')?.tracks[0].keys.at(-1)?.value[0]).toBeCloseTo(Math.SQRT1_2, 5)
		expect(clipBones(read).map((bone) => bone.name)).toEqual(['arm'])
	})

	it('folds a skin’s bind into its nodes’ rest, so a file saved out of its bind pose keeps it', async () => {
		const { document, a, b, c, buffer } = rig(['body', 'arm', 'hand'], quarter(1))
		const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
		document
			.createSkin()
			.addJoint(a)
			.addJoint(b)
			.addJoint(c)
			.setInverseBindMatrices(
				document
					.createAccessor()
					.setType('MAT4')
					.setArray(new Float32Array([...identity, ...identity, ...identity]))
					.setBuffer(buffer)
			)
		const read = await new NodeIO().readBinary(await makeAnimationFile(document, swing))
		expect(read.getRoot().listNodes()[1].getRotation()).toEqual([0, 0, 0, 1])
	})

	it('has its place in animations/, by a name fit for a file', () => {
		expect(animationFilePath('Melee|Slash 2.0')).toBe('animations/Slash 2_0.anim.glb')
		expect(animationFilePath('walk.anim.glb')).toBe('animations/walk.anim.glb')
		expect(animationFilePath('...')).toBe('animations/_.anim.glb')
	})

	it('plays on a model of other bones, by the table in its def, under the file’s path, once it is laid', async () => {
		const { data } = await files()
		const models = modelsOf(data)
		const model = { src: 'other.glb', scale: 1, animations: { walk: FILE }, animationFiles: { [FILE]: { bones: TABLE } } }
		const loading = models.load(model)
		expect(models.loaded(model)).toBeUndefined()
		const loaded = await loading
		expect(models.loaded(model)).toBe(loaded)
		expect(loaded.clipNames).toContain(FILE)
		// on this model's bone, by the table: not on the source's
		const keys = turnsOf(loaded, FILE, 'limb')!
		expect(keys.length).toBe(2)
		expect(keys[0]).not.toEqual(keys[1])
		expect(turnsOf(loaded, FILE, 'arm')).toBeUndefined()
		// the bone the clip does not move is held
		expect(turnsOf(loaded, FILE, 'end')?.length).toBeGreaterThanOrEqual(1)
		const clip = loaded.clips.get(FILE)!
		expect(clip.to).toBeGreaterThan(clip.from)
	})

	it('is laid at run time, and taken away; its marks and loop on the look that says none', async () => {
		const { data } = await files()
		const models = modelsOf(data)
		const model: ModelDef = { src: 'other.glb', scale: 1 }
		expect((await models.load(model)).clipNames).not.toContain(FILE)
		const laid = await models.setAnimation('other.glb', FILE, { bones: TABLE })
		expect(laid?.keys.size).toBe(1)
		laid?.retire()
		const now = models.loaded(model)!
		expect(now.clipNames).toContain(FILE)
		expect(turnsOf(now, FILE, 'limb')?.length).toBe(2)
		expect(model.clips?.[FILE]).toEqual({ marks: [{ name: 'hit', at: 0.5 }] })
		;(await models.setAnimation('other.glb', FILE, null))?.retire()
		expect(models.loaded(model)!.clipNames).not.toContain(FILE)
	})

	it('says one none of whose bones is the model’s, and one that did not load, and draws the model', async () => {
		const { data } = await files()
		const models = modelsOf(data)
		const said: unknown[] = []
		const error = vi.spyOn(clientLog, 'error').mockImplementation((...given: unknown[]) => void said.push(given))
		const none = await models.load({ src: 'other.glb', scale: 1, animationFiles: { [FILE]: {} } })
		expect(none.clipNames).not.toContain(FILE)
		expect(JSON.stringify(said[0])).toContain('none of its bones')
		const gone = await models.load({ src: 'other.glb', scale: 1, animations: { walk: 'animations/gone.anim.glb' } })
		expect(gone.pieces.length).toBeGreaterThan(0)
		expect(said).toHaveLength(2)
		error.mockRestore()
	})

	it('comes to the same keys as baking it (`retargetClips`)', async () => {
		const { target, data } = await files()
		const models = modelsOf(data)
		const loaded = await models.load({ src: 'other.glb', scale: 1, animationFiles: { [FILE]: { bones: TABLE } } })
		const saved = await new NodeIO().readBinary(data[FILE])
		const into = await emptyClipsFile(target.document)
		retargetClips(saved, target.document, into, { bones: TABLE, clips: [{ from: 'Swing', name: 'Baked' }] })
		const baked = readClip(into, 'Baked')!
		const track = baked.tracks.find((each) => each.bone === 'limb' && each.path === 'rotation')!
		const keys = turnsOf(loaded, FILE, 'limb')!
		// (either sign of a turn is the same turn)
		track.keys.forEach((key, i) => {
			const sign = key.value.reduce((sum, part, axis) => sum + part * keys[i][axis], 0) < 0 ? -1 : 1
			key.value.forEach((part, axis) => expect(keys[i][axis] * sign).toBeCloseTo(part, 5))
		})
	})

	it('goes by the bones’ names where no table says, the same but for spelling too', async () => {
		const source = rig(['Body', 'Upper_Arm', 'hand'])
		const target = rig(['body', 'upperarm', 'hand'], [0, 0, 0, 1], true)
		const clip = { ...swing, tracks: [{ ...swing.tracks[0], bone: 'Upper_Arm' }] }
		const models = modelsOf({ [FILE]: await makeAnimationFile(source.document, clip), 'other.glb': await new NodeIO().writeBinary(target.document) })
		const loaded = await models.load({ src: 'other.glb', scale: 1, animationFiles: { [FILE]: {} } })
		expect(turnsOf(loaded, FILE, 'upperarm')?.at(-1)?.[0]).toBeCloseTo(Math.SQRT1_2, 5)
	})

	it('is written into a look with its table, what plays it and its marks, not over the look’s own', () => {
		const look = { src: 'other.glb', scale: 1, animations: { idle: 'Idle' }, clips: { [FILE]: { marks: [] } } }
		expect(appliedLook(look, FILE, TABLE, { marks: [{ name: 'hit', at: 0.5 }] }, 'walk')).toEqual({
			src: 'other.glb',
			scale: 1,
			animations: { idle: 'Idle', walk: FILE },
			animationFiles: { [FILE]: { bones: TABLE } },
			clips: { [FILE]: { marks: [] } }
		})
		expect(appliedLook({ src: 'a.glb', scale: 1 }, FILE, TABLE).animations).toBeUndefined()
	})
})
