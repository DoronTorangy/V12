/**
 * What the units on the renderer (`lite/units`) read of a model beside its skin: an animation file retargeted onto
 * its rig (its keys and poses pinned where they were checked against the old client's retargeting), the clips a rig's
 * models share, the owner's colour in the cells of its picture beside the paint written out here, a file with no skin read as one, its places by name, its
 * lighter levels, the cap on skeletons, and the marks on units
 */
import { LocalSession } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { ModelDef } from '#client/client/looks'
import { openGlb } from '#client/lite/scenery/gltf'
import { isAnimationFile, retargetedClip } from '#client/lite/units/animationFile'
import { bakeRest } from '#client/lite/units/bake'
import { clipsOnto, fileNodes, parseSkinnedGlb, type SkinGltf } from '#client/lite/units/gltfSkin'
import type { UnitVisual } from '#client/lite/units/looks'
import { FLAG_PARTS } from '#client/lite/units/marks'
import { animationFilesOf, modelKey } from '#client/lite/units/models'
import { boxChanged, PICK_SLACK, UnitPicks } from '#client/lite/units/picks'
import { pointInto, pointOn } from '#client/lite/units/points'
import { paletteInto, POSE_FLOATS, posedWorlds, sampleInto, Skeleton } from '#client/lite/units/skeleton'
import { byTeamCell, lightness, teamCells, teamPainted } from '#client/lite/units/team'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { art, keptRenderer } from './liteUnitsStage'
import { mixamoRigClip } from './mixamoRig'

const knightFile = art('characters/models/characters/knight.glb')
const knight = parseSkinnedGlb(knightFile)
const { rig } = knight
/** A clip of a Mixamo-named rig, made by the tests (`./mixamoRig`): the repository carries none of Mixamo's files */
const mixamo = mixamoRigClip()

/** Which of the knight's bones each of the file's is: a Mixamo rig onto the shared art's */
const BONES: Record<string, string> = Object.fromEntries(
	Object.entries({
		Hips: 'hips',
		Spine: 'spine',
		Spine2: 'chest',
		Head: 'head',
		LeftArm: 'upperarm.l',
		LeftForeArm: 'lowerarm.l',
		LeftHand: 'hand.l',
		RightArm: 'upperarm.r',
		RightForeArm: 'lowerarm.r',
		RightHand: 'hand.r',
		LeftUpLeg: 'upperleg.l',
		LeftLeg: 'lowerleg.l',
		LeftFoot: 'foot.l',
		LeftToeBase: 'toes.l',
		RightUpLeg: 'upperleg.r',
		RightLeg: 'lowerleg.r',
		RightFoot: 'foot.r',
		RightToeBase: 'toes.r'
	}).map(([from, to]) => [`mixamorig:${from}`, to])
)

describe('an animation file on a model', () => {
	const source = (() => {
		const { gltf, read } = openGlb(mixamo)
		return fileNodes(gltf as SkinGltf, read)
	})()
	const round = (values: ArrayLike<number>) => Array.from(values, (value) => Math.round(value * 1e4) / 1e4)

	it('knows an animation file by its path, and the files a model’s look names', () => {
		expect(isAnimationFile('animations/walk.anim.glb')).toBe(true)
		expect(isAnimationFile('characters/rig_medium_clips.glb')).toBe(false)
		const def: ModelDef = {
			src: 'a.glb',
			scale: 1,
			animations: { walk: 'animations/walk.anim.glb', idle: 'Idle_A' },
			casts: { bolt: 'animations/bolt.anim.glb', quiet: '' },
			animationFiles: { 'animations/wave.anim.glb': { bones: { a: 'b' } } }
		}
		expect(animationFilesOf(def)).toEqual(['animations/walk.anim.glb', 'animations/bolt.anim.glb', 'animations/wave.anim.glb'])
		expect(modelKey(def)).not.toBe(modelKey({ ...def, animationFiles: undefined }))
	})

	it('makes keys on the bones of the model, by a table of bones', () => {
		const ours = retargetedClip(mixamo, rig, knight.nodes, 'animations/wave.anim.glb', BONES)!
		expect(ours.name).toBe('animations/wave.anim.glb')
		expect(ours.to - ours.from).toBeGreaterThan(30)
		// a track a joint: every joint of the rig turned and placed, those the file moves and those it holds
		let moved = 0
		for (const track of ours.tracks) {
			expect(rig.joints).toContain(track.node)
			if (!track.constant) moved++
		}
		expect(moved).toBeGreaterThanOrEqual(18)
		expect(source.length).toBeGreaterThan(20)
		// its keys, a few of each track
		const keys = ours.tracks.map((track) => {
			const frames = ours.timelines[track.timeline]
			const size = track.path === 1 ? 4 : 3
			const step = Math.max(1, Math.floor(frames.length / 4))
			const picked = []
			for (let i = 0; i < frames.length; i += step)
				picked.push([Math.round(frames[i] * 1e3) / 1e3, ...round(track.values.subarray(i * size, i * size + size))])
			return { bone: rig.names[track.node], path: track.path, constant: !!track.constant, picked }
		})
		expect({ from: Math.round(ours.from * 1e3) / 1e3, to: Math.round(ours.to * 1e3) / 1e3, keys }).toMatchSnapshot()
	})

	it('poses the model as the file moves its bones, frame for frame', () => {
		const ours = retargetedClip(mixamo, rig, knight.nodes, 'wave', BONES)!
		const pose = rig.rest.slice()
		const poses: number[][] = []
		for (const share of [0, 0.13, 0.37, 0.5, 0.71, 0.96]) {
			sampleInto(ours, ours.from + (ours.to - ours.from) * share, pose, null)
			poses.push(round(pose))
		}
		expect(poses).toMatchSnapshot()
		// and it is a pose of the file's: the arms no longer where the knight rests them
		const arm = rig.names.indexOf('upperarm.l') * POSE_FLOATS + 3
		expect(Math.hypot(...[0, 1, 2, 3].map((k) => pose[arm + k] - rig.rest[arm + k]))).toBeGreaterThan(0.05)
	})

	it('guesses the bones by their names where no table is given, and makes nothing where none is the model’s', () => {
		// (a Mixamo rig's names less what its tool adds: its hips, its spine and its head are the knight's by name, its limbs are not)
		const guessed = retargetedClip(mixamo, rig, knight.nodes, 'wave')!
		const moving = (name: string) => guessed.tracks.some((track) => rig.names[track.node] === name && !track.constant)
		expect(['hips', 'spine', 'head'].every(moving)).toBe(true)
		expect(['upperarm.l', 'lowerleg.r', 'hand.r'].some(moving)).toBe(false)
		expect(guessed.tracks.length).toBe(retargetedClip(mixamo, rig, knight.nodes, 'wave', BONES)!.tracks.length)
		// none of its bones the model's: nothing
		expect(retargetedClip(mixamo, rig, knight.nodes, 'wave', { 'mixamorig:Hips': 'no such bone' })).toBeUndefined()
		// the rig's own file of clips, as an animation file: its first clip, by the same names
		const same = retargetedClip(art('characters/models/characters/rig_medium_clips.glb'), rig, knight.nodes, 'first')!
		expect(same.tracks.length).toBeGreaterThan(20)
	})
})

describe('the clips the example’s units share', () => {
	const rigClips = art('characters/models/characters/rig_medium_clips.glb')
	const boneClips = art('characters/models/characters/rig_medium_skeleton_clips.glb')

	it('lays one file of clips on every model of the rig by its nodes’ names: the same keys, each on its own nodes', () => {
		const models = ['knight', 'barbarian', 'mage', 'ranger', 'rogue', 'skeleton_minion'].map((name) =>
			parseSkinnedGlb(art(`characters/models/characters/${name}.glb`))
		)
		const laid = models.map((model) => clipsOnto(rigClips, model.rig))
		for (let i = 0; i < models.length; i++) {
			expect(models[i].clipFiles[0]).toBe('rig_medium_clips.glb')
			expect(laid[i].map((clip) => clip.name)).toEqual(laid[0].map((clip) => clip.name))
			const walk = laid[i].find((clip) => clip.name === 'Running_A')!
			const first = laid[0].find((clip) => clip.name === 'Running_A')!
			// every joint of the model is moved by it, and by the same keys as the knight's of that name
			for (const track of walk.tracks) {
				const name = models[i].rig.names[track.node]
				const same = first.tracks.find((each) => models[0].rig.names[each.node] === name && each.path === track.path)!
				expect(same).toBeDefined()
				expect(track.values).toEqual(same.values)
			}
			expect(new Set(walk.tracks.map((track) => track.node)).size).toBeGreaterThanOrEqual(models[i].rig.joints.length - 1)
		}
		// the skeletons' own clips beside the rig's, as their files say
		const minion = models[5]
		expect(minion.clipFiles).toEqual(['rig_medium_clips.glb', 'rig_medium_skeleton_clips.glb'])
		expect(clipsOnto(boneClips, minion.rig).length).toBe(6)
	})

	it('poses two models of the rig alike from one clip: each joint where the other’s of that name is, under its own rest', () => {
		const mage = parseSkinnedGlb(art('characters/models/characters/mage.glb'))
		const clip = (model: typeof knight) => clipsOnto(rigClips, model.rig).find((each) => each.name === 'Melee_1H_Attack_Chop')!
		const poses = [knight, mage].map((model) => {
			const pose = model.rig.rest.slice()
			const played = clip(model)
			sampleInto(played, played.from + (played.to - played.from) * 0.4, pose, null)
			return { model, worlds: posedWorlds(model.rig, pose).slice() }
		})
		for (const name of ['hand.r', 'head', 'foot.l']) {
			const [a, b] = poses.map(({ model, worlds }) => {
				const node = model.rig.names.indexOf(name)
				return [worlds[node * 16 + 12], worlds[node * 16 + 13], worlds[node * 16 + 14]]
			})
			expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.02)
		}
	})
})

/** The paint of a picture's cells as the old client wrote it on the picture: the tint, then each cell by its mean */
function clientPaint(pixels: Uint8Array, width: number, height: number, cells: [number, number][], color: number[], tint?: number[]): Uint8Array {
	const luminance = (data: Uint8Array, i: number) => (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255
	const data = new Uint8Array(pixels)
	if (tint) for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c] * tint[c])
	const cw = width / 8
	const ch = height / 4
	for (const [cx, cy] of cells) {
		let sum = 0
		for (let y = cy * ch; y < (cy + 1) * ch; y++) for (let x = cx * cw; x < (cx + 1) * cw; x++) sum += luminance(data, (y * width + x) * 4)
		const average = sum / (cw * ch) || 1
		for (let y = cy * ch; y < (cy + 1) * ch; y++)
			for (let x = cx * cw; x < (cx + 1) * cw; x++) {
				const i = (y * width + x) * 4
				const light = luminance(data, i) / average
				for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.round(color[c] * light * 255))
			}
	}
	return data
}

describe('the owner’s colour in the cells of a model’s picture', () => {
	// a picture of 8 by 4 swatches, 4 texels a side each, shaded down every swatch as the shared art's are
	const width = 32
	const height = 16
	const pixels = new Uint8Array(width * height * 4)
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const cell = Math.floor(y / 4) * 8 + Math.floor(x / 4)
			const shade = 1 - (y % 4) * 0.2 - (x % 4) * 0.03
			pixels.set(
				[((cell * 37) % 200) + 40, ((cell * 91) % 180) + 60, ((cell * 53) % 220) + 30].map((value) => Math.round(value * shade)).concat(255),
				(y * width + x) * 4
			)
		}
	const cells: [number, number][] = [
		[0, 1],
		[2, 2],
		[7, 3],
		[3, 0]
	]

	it('paints every texel as the picture’s paint does, for any owner, with a tint and without', () => {
		for (const tint of [undefined, [0.6, 0.8, 0.5] as [number, number, number]]) {
			const means = teamCells(pixels, width, height, cells, tint)
			expect(means.filter((mean) => mean > 0).length).toBe(cells.length)
			for (const team of [
				[0.9, 0.15, 0.1],
				[0.1, 0.3, 0.95],
				[1, 1, 1],
				[0.2, 0.7, 0.3]
			] as [number, number, number][]) {
				const painted = clientPaint(pixels, width, height, cells, team, tint)
				let worst = 0
				for (let y = 0; y < height; y++)
					for (let x = 0; x < width; x++) {
						const i = (y * width + x) * 4
						const ours = teamPainted(
							[pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255],
							(x + 0.5) / width,
							(y + 0.5) / height,
							means,
							team,
							tint
						)
						for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(ours[c] * 255 - painted[i + c]))
					}
				// (within the rounding of a byte; with a tint, of the byte the client rounds the tinted texel to before it paints)
				expect(worst).toBeLessThan(tint ? 4 : 0.51)
			}
		}
	})

	it('keeps a cell that is not the owner’s as it is, and a painted cell as light and dark as it was', () => {
		const means = teamCells(pixels, width, height, cells)
		const at = (x: number, y: number) =>
			[pixels[(y * width + x) * 4] / 255, pixels[(y * width + x) * 4 + 1] / 255, pixels[(y * width + x) * 4 + 2] / 255] as [number, number, number]
		// cell (5, 1) keeps its own colours
		expect(teamPainted(at(21, 5), 21.5 / width, 5.5 / height, means, [1, 0, 0])).toEqual(at(21, 5))
		// in cell (0, 1) the top row is lighter than the bottom, in the owner's colour and no other
		const top = teamPainted(at(1, 4), 1.5 / width, 4.5 / height, means, [0.1, 0.2, 0.4])
		const bottom = teamPainted(at(1, 7), 1.5 / width, 7.5 / height, means, [0.1, 0.2, 0.4])
		expect(lightness(...top)).toBeGreaterThan(lightness(...bottom))
		expect(top[1] / top[0]).toBeCloseTo(2, 5)
		expect(top[2] / top[0]).toBeCloseTo(4, 5)
		// the mean of a painted cell's lightness is the colour's own
		let sum = 0
		for (let y = 4; y < 8; y++)
			for (let x = 0; x < 4; x++) sum += lightness(...teamPainted(at(x, y), (x + 0.5) / width, (y + 0.5) / height, means, [0.1, 0.2, 0.4]))
		expect(sum / 16).toBeCloseTo(lightness(0.1, 0.2, 0.4), 5)
	})

	it('lets what is under a worn colour show: a third of what is grey, all of what has a colour of its own', () => {
		const means = new Float32Array(32).fill(0.5)
		const worn = (texel: [number, number, number], much: number) => teamPainted(texel, 0.1, 0.1, means, [0.9, 0.3, 0.1], undefined, much)
		// (as before where nothing is said of it)
		worn([0.5, 0.5, 0.5], 0).forEach((each, i) => expect(each).toBeCloseTo([0.9, 0.3, 0.1][i], 6))
		expect(worn([0.6, 0.3, 0.1], 1)).toEqual([0.6, 0.3, 0.1])
		// (its middle is no longer made the colour pure: dull cloth stays dull)
		for (const [i, mean] of teamCells(pixels, width, height, cells, undefined, 1).entries())
			expect(mean).toBeCloseTo(teamCells(pixels, width, height, cells)[i] > 0 ? 0.66 : 0, 5)
		const [r, g, b] = worn([0.5, 0.5, 0.5], 1)
		expect([r, g, b].map((each, i) => (each - [0.9, 0.3, 0.1][i]) / (0.5 - [0.9, 0.3, 0.1][i])).every((share) => Math.abs(share - 0.34) < 1e-6)).toBe(
			true
		)
	})

	it('parts the triangles of a model that breaks by the cell each is painted from, with its mean', () => {
		const means = teamCells(pixels, width, height, cells)
		// three triangles: two of cell (0, 1), and between them one of cell (5, 1), which keeps its own colours
		const inCell = (cx: number, cy: number) => [cx + 0.2, cy + 0.2, cx + 0.8, cy + 0.2, cx + 0.5, cy + 0.8].map((at, i) => at / (i % 2 ? 4 : 8))
		const triangles = {
			positions: Float32Array.from({ length: 27 }, (_, i) => i),
			uvs: new Float32Array([...inCell(0, 1), ...inCell(5, 1), ...inCell(0, 1)])
		}
		const [dyed, plain, ...more] = byTeamCell(triangles, means)
		expect(more).toEqual([])
		expect(dyed.mean).toBe(means[8])
		expect([...dyed.triangles.positions]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 21, 22, 23, 24, 25, 26])
		expect(plain.mean).toBeUndefined()
		expect([...plain.triangles.positions]).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17])
		expect(byTeamCell(triangles, undefined)).toEqual([{ triangles }])
	})

	it('is of the model: another colour is no other model, other cells are', () => {
		const def: ModelDef = { src: 'characters/knight.glb', scale: 1, team: [[0, 1]] }
		expect(modelKey(def)).not.toBe(modelKey({ ...def, team: [[2, 2]] }))
		expect(modelKey(def)).not.toBe(modelKey({ ...def, team: undefined }))
		// (what it holds painted too: another model than the same held as it is)
		const hold = { src: 'gear/shield.glb', at: 'handslot.l' }
		expect(modelKey({ ...def, hold: [hold] })).not.toBe(modelKey({ ...def, hold: [{ ...hold, team: [[1, 3]] }] }))
	})
})

describe('a file with no skin, read as one', () => {
	const barracks = art('rts/models/rts/barracks.glb')

	it('is not a model with a skeleton unless asked; asked, each node with a mesh is a joint its mesh is bound to wholly', () => {
		expect(() => parseSkinnedGlb(barracks)).toThrow()
		const read = parseSkinnedGlb(barracks, { rigid: 32 })
		expect(read.rig.joints.length).toBe(1)
		expect(read.pieces.length).toBeGreaterThan(1)
		for (const piece of read.pieces) {
			expect(piece.joints.every((joint, i) => (i % 4 === 0 ? joint === 0 : joint === 0))).toBe(true)
			expect(piece.weights.every((weight, i) => weight === (i % 4 === 0 ? 1 : 0))).toBe(true)
		}
		// at rest no vertex moves: its one joint's matrix leaves a vertex where it is
		const row = new Float32Array(16)
		paletteInto(read.rig, read.rig.rest, row, 0)
		const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
		for (let k = 0; k < 16; k++) expect(row[k]).toBeCloseTo(identity[k], 5)
		// and its bake is that one row: every building of it a copy of its rest
		const rest = bakeRest(read.rig)
		expect(rest.rows).toBe(1)
		expect(Array.from(rest.data)).toEqual(Array.from(row))
	})

	it('leaves out the nodes a look hides, and takes the nodes at the top for joints where there are too many', () => {
		const whole = parseSkinnedGlb(knightFile)
		const bare = parseSkinnedGlb(knightFile, { hide: ['Knight_Cape', 'Knight_Helmet'] })
		expect(bare.triangles).toBeLessThan(whole.triangles)
		expect(bare.rig.joints.length).toBe(whole.rig.joints.length)
	})
})

describe('the places on a model by name', () => {
	it('is where the node is in the pose a unit is drawn in: by its joint’s matrix of that pose’s row', () => {
		const clip = clipsOnto(art('characters/models/characters/rig_medium_clips.glb'), rig).find((each) => each.name === 'Melee_1H_Attack_Chop')!
		const skeleton = new Skeleton(rig)
		sampleInto(clip, clip.from + 20, skeleton.pose, null)
		const row = new Float32Array(rig.joints.length * 16)
		skeleton.palette(row, 0)
		const worlds = posedWorlds(rig, skeleton.pose).slice()
		const model = new Float32Array([0.7, 0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0.7, 0, 5, 1, 9, 1])
		const out = { x: 0, y: 0, z: 0 }
		for (const name of ['handslot.r', 'head', 'foot.l']) {
			pointInto(pointOn(rig, {}, name)!, row, 0, model, out)
			const node = rig.names.indexOf(name) * 16
			expect(out.x).toBeCloseTo(worlds[node + 12] * 0.7 + 5, 4)
			expect(out.y).toBeCloseTo(worlds[node + 13] * 0.7 + 1, 4)
			expect(out.z).toBeCloseTo(worlds[node + 14] * 0.7 + 9, 4)
		}
		// a point the look declares on a node, a way off it: turned with the node
		const def = {
			points: {
				tip: { at: 'handslot.r', offset: [0, 0.5, 0] as [number, number, number] },
				feet: {},
				over: { offset: [0, 2, 0] as [number, number, number] }
			}
		}
		pointInto(pointOn(rig, def, 'tip')!, row, 0, model, out)
		const hand = rig.names.indexOf('handslot.r') * 16
		const tip = [0, 1, 2].map((axis) => worlds[hand + 4 + axis] * 0.5 + worlds[hand + 12 + axis])
		expect([out.x, out.y, out.z].map((value, axis) => value - (tip[axis] * 0.7 + [5, 1, 9][axis])).every((off) => Math.abs(off) < 1e-4)).toBe(true)
		// a way further off a node, in its own units along its own axes (a streak's offset toward a blade's tip), and off a declared point
		pointInto(pointOn(rig, {}, 'handslot.r', [0, 0.5, 0])!, row, 0, model, out)
		expect([out.x, out.y, out.z].map((value, axis) => value - (tip[axis] * 0.7 + [5, 1, 9][axis])).every((off) => Math.abs(off) < 1e-4)).toBe(true)
		pointInto(pointOn(rig, def, 'tip', [0, 0.25, 0])!, row, 0, model, out)
		const further = [0, 1, 2].map((axis) => worlds[hand + 4 + axis] * 0.75 + worlds[hand + 12 + axis])
		expect([out.x, out.y, out.z].map((value, axis) => value - (further[axis] * 0.7 + [5, 1, 9][axis])).every((off) => Math.abs(off) < 1e-4)).toBe(
			true
		)
		// on no node: on the model itself; a name that is neither a point nor a node is no place
		pointInto(pointOn(rig, def, 'over')!, row, 0, model, out)
		expect([out.x, out.y, out.z]).toEqual([5, expect.closeTo(2.4, 5), 9])
		expect(pointOn(rig, def, 'feet')).toEqual({ joint: -1, at: [0, 0, 0] })
		expect(pointOn(rig, def, 'nowhere')).toBeUndefined()
	})
})

describe('the units in the pick index, kept up cheaply', () => {
	it('writes a box where it is new, out of the box kept or much smaller than it; a matrix alone where it only moved; nothing otherwise', () => {
		const calls: string[] = []
		const picks = new UnitPicks({
			set: (_kind, id, shape) => calls.push(`set ${id} ${shape.box.min.y.toFixed(2)} ${shape.box.max.y.toFixed(2)}`),
			move: (_kind, id) => calls.push(`move ${id}`),
			hide: (_kind, id, hidden) => calls.push(`hide ${id} ${hidden}`),
			remove: (_kind, id) => calls.push(`remove ${id}`)
		})
		const matrix = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 4, 1])
		const box = new Float32Array([-0.4, 0, -0.4, 0.4, 1.8, 0.4])
		expect(picks.movedOf(1, matrix)).toBe(true)
		picks.write(1, matrix, box, true)
		expect(calls.splice(0)).toEqual([`set 1 ${(-PICK_SLACK).toFixed(2)} ${(1.8 + PICK_SLACK).toFixed(2)}`])
		// standing as it was, its pose's box a little other: nothing
		expect(picks.movedOf(1, matrix)).toBe(false)
		box[4] = 1.84
		picks.write(1, matrix, box, false)
		box[4] = 1.75
		picks.write(1, matrix, box, false)
		expect(calls).toEqual([])
		// moved: its matrix alone
		matrix[12] = 3.5
		expect(picks.movedOf(1, matrix)).toBe(true)
		picks.write(1, matrix, box, true)
		expect(calls.splice(0)).toEqual(['move 1'])
		// an arm raised out of the box, then down again by much: the box each time
		box[4] = 2.3
		picks.write(1, matrix, box, false)
		box[4] = 1.8
		picks.write(1, matrix, box, false)
		expect(calls.splice(0).map((call) => call.split(' ')[0])).toEqual(['set', 'set'])
		// hidden and seen again, gone
		picks.hide(1)
		picks.hide(1)
		picks.write(1, matrix, box, false)
		picks.remove(1)
		expect(calls).toEqual(['hide 1 true', 'hide 1 false', 'remove 1'])
		expect(picks.stats).toEqual({ boxes: 3, moves: 1 })
		expect(boxChanged([0, 0, 0, 1, 1, 1], 0, [0.05, 0.05, 0.05, 0.95, 0.95, 0.95])).toBe(false)
		expect(boxChanged([0, 0, 0, 1, 1, 1], 0, [0.05, 0.05, 0.05, 0.95, 1.01, 0.95])).toBe(true)
	})
})

const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 0.7 }
const PARTS: UnitVisual = { height: 1.8, shapes: [{ shape: 'cylinder', size: [0.5, 1.2, 0.5], offset: [0, 0.6, 0], color: 'team' }] }

async function stage(looks: Record<string, UnitVisual>, options: Partial<ConstructorParameters<typeof UnitsView>[1]> = {}) {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const kept = keptRenderer()
	const view = new UnitsView(kept.renderer, {
		ground: session.terrain,
		state,
		visualOf: (entity) => looks[entity.def.id],
		assets: { modelUrl: (src) => src },
		aspect: () => 1.5,
		baked: false,
		...options
	})
	const tick = (dt = 1 / 20) => {
		for (const taken of session.update(dt)) view.sync(state.apply(taken))
		view.frame(session.alpha, dt)
	}
	const settle = async () => {
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
	}
	const stats = () =>
		view.stats as {
			rows: number
			models: { batches: number; copies: number }
			bodies: { skeletons: number; copies: number }
			marks: { flags: number; markers: number }
			parts: { copies: number }
		}
	return { world, session, state, view, kept, tick, settle, stats }
}

describe('the units’ view: owners, levels, the cap on skeletons, marks', () => {
	it('draws every owner’s units of a model from the same batches, each copy carrying its owner’s colour', async () => {
		const team: ModelDef = {
			...KNIGHT,
			team: [
				[0, 1],
				[2, 2]
			]
		}
		const { world, view, tick, kept, state } = await stage({ soldier: { ...PARTS, model: team } })
		const mine = world.spawn('soldier', PLAYER, { x: 22, z: 22 })
		const theirs = world.spawn('soldier', 2, { x: 24, z: 22 })
		;(view as unknown as { models: { pixelsOf: unknown } }).models.pixelsOf = async () => ({
			data: new Uint8Array(32 * 16 * 4).fill(128),
			width: 32,
			height: 16
		})
		tick()
		await view.prepare([team])
		tick()
		const drawn = kept.batches.filter((batch) => !batch.gone && batch.count > 0 && batch.material.kind.name === 'unit model')
		// one batch, both in it; its variant the one that paints, its copies four floats longer
		expect(drawn.length).toBe(1)
		expect(drawn[0].count).toBe(2)
		expect(drawn[0].material.flags).toContain('team')
		const floats = drawn[0].extra!.length / (drawn[0].matrices.length / 16)
		expect(floats).toBe(16)
		const colours = [0, 1].map((copy) => Array.from(drawn[0].extra!.subarray(copy * floats + 12, copy * floats + 15)))
		expect(colours.map((colour) => colour.map((value) => +value.toFixed(4)))).toEqual(
			[mine, theirs].map((unit) => state.player(unit.owner).color.map((value) => +value.toFixed(4)))
		)
		expect(colours[0]).not.toEqual(colours[1])
	})

	it('draws a unit at the lighter level its distance says, from the level’s own file, and its shadow by another where its level says', async () => {
		const levels = [{}, { ratio: 0.4, from: 20 }, { ratio: 0.15, from: 40, shadow: 1 }]
		const { world, view, tick, settle, kept } = await stage({ soldier: { ...PARTS, model: KNIGHT, detail: levels } })
		world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		tick()
		await view.prepare([KNIGHT])
		const camera = (kept.renderer as unknown as { camera: { position: number[]; target: number[] } }).camera
		const standing = () => kept.batches.filter((batch) => !batch.gone && batch.count > 0 && batch.material.kind.name === 'unit model')
		const from = (distance: number) => {
			camera.position = [24, distance * 0.8, 24 - distance * 0.6]
			camera.target = [24, 0, 24]
		}
		from(10)
		tick()
		const full = standing()
		expect(full.length).toBe(1)
		// past twenty cells: the lighter file, read as it is first wanted; its own triangles until then
		from(25)
		tick()
		expect(standing()).toEqual(full)
		await settle()
		tick()
		const lighter = standing()
		expect(lighter.length).toBe(1)
		expect(lighter[0]).not.toBe(full[0])
		expect(lighter[0].options).toMatchObject({ castsShadows: true })
		// held a fifth nearer once at it; back at full nearer than that
		from(17)
		tick()
		expect(standing()).toEqual(lighter)
		from(15)
		tick()
		expect(standing()).toEqual(full)
		// the lightest, its shadow cast by the level before it: one copy for the view that casts nothing, one for the shadows alone
		from(50)
		tick()
		await settle()
		tick()
		const far = standing()
		expect(far.length).toBe(2)
		expect(far.map((batch) => `${batch.options.castsShadows} ${batch.options.seen}`).sort()).toEqual(['false true', 'true false'])
	})

	it('gives skeletons to the nearest few alone where the game caps them, a copy to the rest', async () => {
		const { world, view, tick, stats, kept } = await stage({ soldier: { ...PARTS, model: KNIGHT } }, { baked: { near: 100, most: 3 } })
		for (let i = 0; i < 8; i++) world.spawn('soldier', PLAYER, { x: 22, z: 20 + i * 3 })
		const camera = (kept.renderer as unknown as { camera: { position: number[]; target: number[] } }).camera
		camera.position = [22, 8, 10]
		camera.target = [22, 0, 30]
		tick()
		await view.prepare([KNIGHT])
		for (let i = 0; i < 5; i++) tick()
		expect(stats().bodies).toMatchObject({ skeletons: 3, copies: 5 })
		expect(stats().rows).toBe(3)
	})

	it('flags a selected building’s rally point and hangs a ball over a unit that carries a buff with a colour', async () => {
		let selected = 0
		const { world, session, tick, stats, kept } = await stage(
			{ soldier: PARTS, barracks: { ...PARTS, height: 3 } },
			{
				selected: (id) => id === selected,
				rallyFlag: { scale: 2 },
				buffMarker: {},
				buffColour: (buff) => (buff === 'guarded' ? [0.2, 0.9, 0.4] : undefined)
			}
		)
		const barracks = world.spawn('barracks', PLAYER, { x: 20, z: 20 })
		const soldier = world.spawn('soldier', PLAYER, { x: 26, z: 26 })
		tick()
		expect(stats().marks).toEqual({ flags: 0, markers: 0 })
		selected = barracks.id
		tick()
		// selected, but with no rally point yet
		expect(stats().marks.flags).toBe(0)
		session.send({ type: 'rally', buildings: [barracks.id], point: { x: 25, z: 21 } })
		tick()
		tick()
		expect(stats().marks.flags).toBe(1)
		const flag = kept.batches.filter((batch) => batch.count > 0 && batch.material.flags === 'mark')
		expect(flag.length).toBe(FLAG_PARTS.length)
		// neither casts a shadow; the pole stands at the rally point, twice as big as it is made
		expect(flag.every((batch) => batch.options.castsShadows === false)).toBe(true)
		const pole = flag.find((batch) => batch.matrices[5] > 3)!
		expect([pole.matrices[12], pole.matrices[14]]).toEqual([25, 21])
		expect(pole.matrices[5]).toBeCloseTo(3.2, 5)
		selected = 0
		tick()
		expect(stats().marks.flags).toBe(0)
		expect(kept.copies((batch) => batch.material.flags === 'mark')).toBe(0)
		// a buff with a colour: a ball of it over its head, moving with it, gone with the buff
		const { applyBuff, removeBuff } = await import('@v12-engine/engine')
		applyBuff(world, soldier, 'guarded', 60)
		tick()
		tick()
		expect(stats().marks.markers).toBe(1)
		const ball = kept.batches.find((batch) => batch.count > 0 && batch.material.flags === 'unlit mark')!
		expect([ball.matrices[12], ball.matrices[13], ball.matrices[14]]).toEqual([26, expect.closeTo(1.8 + 0.25, 5), 26])
		expect(Array.from(ball.extra!.subarray(0, 3)).map((value) => +value.toFixed(3))).toEqual([0.2, 0.9, 0.4])
		removeBuff(world, soldier, 'guarded')
		tick()
		tick()
		expect(stats().marks.markers).toBe(0)
		expect(kept.copies((batch) => batch.material.flags === 'unlit mark')).toBe(0)
	})
})
