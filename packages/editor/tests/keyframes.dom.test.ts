/**
 * The keys of a model's clips as the Animation panel edits them (E2E plan AN2, AN4), with no page and a stand-in for the
 * stage: a clip picked as its keys on the timeline's lanes, the playhead scrubbing the stage, keys moved by the timeline's edits in phases and put back on
 * cancel, a pose from the stage written as a key at the playhead, a mark put on the ruler and dragged (into the model's
 * `ClipDef`), the loop's in and out, the clip trimmed and retimed, a clip made of the pose, the bones eased, the blends,
 * and the clips edited written to the file of clips as bytes that read back
 */
import { createRoot, createSignal } from 'solid-js'
import { Document } from '@gltf-transform/core'
import { describe, expect, it } from 'vitest'
import type { ModelDef } from '@v12-engine/client'
import { clipKeyTimes, type KeyedClip } from '#editor/clipEdit'
import { createKeyframes, degreesOf, type KeyframesHost, markKind, rotationOf } from '#editor/editor/keyframes'
import type { BonePose, ModelStage } from '#editor/editor/ModelStage'
import { readModel } from '#editor/gltfFiles'
import { readClip } from '#editor/retarget'

const turn = (angle: number): number[] => [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)].map((value) => Math.round(value * 1e6) / 1e6)

/** The swing: the arm in three keys over two seconds, the hips in three */
const swing = (): KeyedClip => ({
	name: 'Swing',
	tracks: [
		{
			bone: 'arm',
			path: 'rotation',
			ease: 'linear',
			keys: [
				{ at: 0, value: turn(0) },
				{ at: 1, value: turn(1) },
				{ at: 2, value: turn(0) }
			]
		},
		{
			bone: 'hips',
			path: 'translation',
			ease: 'linear',
			keys: [
				{ at: 0, value: [0, 1, 0] },
				{ at: 0.5, value: [0, 1.2, 0] },
				{ at: 2, value: [0, 1, 0] }
			]
		}
	]
})

/** A model file of a chain of bones, as bytes */
async function rigBytes(): Promise<ArrayBuffer> {
	const document = new Document()
	document.createBuffer()
	const nodes = ['hips', 'arm', 'head'].map((name) => document.createNode(name))
	document.createScene().addChild(nodes[0])
	nodes[0].addChild(nodes[1])
	nodes[1].addChild(nodes[2])
	const skin = document.createSkin()
	for (const node of nodes) skin.addJoint(node)
	const { NodeIO } = await import('@gltf-transform/core')
	const bytes = await new NodeIO().writeBinary(document)
	return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

/** A stage that says what it was asked, holding the clips it is given */
function stageOf() {
	const did: string[] = []
	const clips = new Map<string, KeyedClip>([
		['Swing', swing()],
		[
			'Idle',
			{
				name: 'Idle',
				tracks: [
					{
						bone: 'arm',
						path: 'rotation',
						ease: 'linear',
						keys: [
							{ at: 0, value: turn(0) },
							{ at: 1, value: turn(0) }
						]
					}
				]
			}
		]
	])
	let listeners: ((bone: string, pose: BonePose) => void)[] = []
	let posedBone: string | undefined
	const stage = {
		clipOf: (name: string) => clips.get(name),
		setClip: (clip: KeyedClip) => {
			clips.set(clip.name, clip)
			did.push(`set ${clip.name}`)
		},
		scrub: (name: string, at: number) => did.push(`scrub ${name} ${Math.round(at * 1000) / 1000}`),
		play: (name: string, _speed: number, _ground: number, range?: { from: number; to: number }) =>
			did.push(`play ${name}${range ? ` ${range.from}-${range.to}` : ''}`),
		onFrame: () => () => {},
		timeOf: () => 0.5,
		poseOf: () => ({ arm: { rotation: turn(0.3), translation: [0, 0, 0] }, hips: { rotation: turn(0), translation: [0, 1, 0] } }),
		boneOf: (name: string): BonePose | undefined => (name === 'arm' ? { rotation: turn(0.3), translation: [0, 0, 0] } : undefined),
		// how the file rests each bone: the head alone, so the tests before this kept their keys as they were
		restOf: (name: string): BonePose | undefined => (name === 'head' ? { rotation: turn(0), translation: [0, 0.5, 0] } : undefined),
		poseBone: (name: string | undefined, how: string) => {
			posedBone = name
			did.push(`gizmo ${name} ${how}`)
		},
		onPosed: (listener: (bone: string, pose: BonePose) => void) => {
			listeners.push(listener)
			return () => (listeners = listeners.filter((each) => each !== listener))
		},
		setClips: async (src: string, file: string) => void did.push(`clips ${src} ${file}`),
		// what plays the clips as a game does, for a mask's preview: what it was told, and let go of
		actor: () => ({
			keep: (kind: string, speed: number) => did.push(`keep ${kind} ${speed}`),
			playClip: (name: string, options: { mask?: unknown }) => (did.push(`layer ${name} ${JSON.stringify(options.mask)}`), true),
			release: () => did.push('release')
		}),
		invalidate: () => {}
	}
	return {
		stage: stage as unknown as ModelStage,
		did,
		clips,
		posedBone: () => posedBone,
		/** The gizmo let go of: what listens hears the bone's pose */
		letGo: (bone: string, pose: BonePose) => listeners.forEach((listener) => listener(bone, pose))
	}
}

async function setup(options: { stageLater?: boolean; step?: KeyframesHost['step'] } = {}) {
	const bytes = await rigBytes()
	const written: { src: string; data: Uint8Array }[] = []
	const said: string[] = []
	let model: ModelDef = { src: 'knight.glb', scale: 1 }
	// (the bone picked is a signal, as the panel's is: the gizmo follows it)
	const [bone, setBone] = createSignal<string>()
	let clipsFile: string | undefined
	const { stage, did, clips, posedBone, letGo } = stageOf()
	// the stage comes after the model is made, as the panel's does (`attach`)
	const [staged, setStaged] = createSignal<ModelStage | undefined>(options.stageLater ? undefined : stage)
	const editor: KeyframesHost = {
		writeClips: async (src, data) => {
			written.push({ src, data })
			return 'knight.clips.glb'
		},
		modelBytes: async () => bytes,
		...(options.step && { step: options.step })
	}
	const dispose = { run: () => {} }
	const keys = createRoot((end) => {
		dispose.run = end
		return createKeyframes(editor, {
			src: 'knight.glb',
			stage: staged,
			clips: () => ['Swing', 'Idle'],
			bones: () => [
				{ name: 'hips', depth: 0 },
				{ name: 'arm', depth: 1 },
				{ name: 'head', depth: 2 }
			],
			model: () => model,
			patch: (next) => (model = next),
			clipsFile: () => clipsFile,
			setClipsFile: (file) => (clipsFile = file),
			show: async () => void did.push('show'),
			bone,
			pickBone: setBone,
			say: (words) => void said.push(words)
		})
	})
	return {
		keys,
		did,
		clips,
		written,
		said,
		model: () => model,
		setBone,
		posedBone,
		letGo,
		dispose: dispose.run,
		clipsFile: () => clipsFile,
		giveStage: () => setStaged(stage)
	}
}

describe('the keys of a model’s clips', () => {
	it('picks a clip as its keys: a lane of every bone’s times, the bone marked’s lane, held at the start', async () => {
		const { keys, did, setBone } = await setup()
		keys.pick('Swing')
		expect(keys.clip()).toBe('Swing')
		expect(keys.length()).toBe(2)
		expect(keys.lanes().map((lane) => [lane.id, lane.items.map((item) => item.at)])).toEqual([['all', [0, 0.5, 1, 2]]])
		expect(did.at(-1)).toBe('scrub Swing 0')
		setBone('arm')
		expect(keys.lanes()[1]).toMatchObject({ id: 'bone:arm' })
		expect(keys.lanes()[1].items.map((item) => item.at)).toEqual([0, 1, 2])
		keys.seek(1.5)
		expect(keys.playhead()).toBe(1.5)
		expect(did.at(-1)).toBe('scrub Swing 0.75')
		expect(keys.dirty()).toBe(false)
	})

	it('moves keys as the timeline’s edit goes, keeps them as it is done, and puts them back when it is called off', async () => {
		const { keys, did, clips } = await setup()
		keys.pick('Swing')
		const selection = { items: [{ lane: 'all', index: 2 }], markers: [] }
		keys.edit({ kind: 'select', selection })
		keys.edit({ kind: 'move', phase: 'start', selection, dt: 0, lanes: 0, copy: false })
		keys.edit({ kind: 'move', phase: 'live', selection, dt: 0.25, lanes: 0, copy: false })
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.5, 1.25, 2])
		expect(did.at(-2)).toBe('set Swing')
		keys.edit({ kind: 'move', phase: 'cancel', selection, dt: 0.25, lanes: 0, copy: false })
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.5, 1, 2])
		expect(keys.dirty()).toBe(false)
		keys.edit({ kind: 'move', phase: 'start', selection, dt: 0, lanes: 0, copy: false })
		keys.edit({ kind: 'move', phase: 'done', selection, dt: 0.5, lanes: 0, copy: false })
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.5, 1.5, 2])
		expect(keys.dirty()).toBe(true)
		expect(keys.selection().items).toEqual([{ lane: 'all', index: 2 }])
		expect(clips.get('Swing')).toEqual(keys.keyed())
		// a copy with Alt: the original stays
		keys.edit({ kind: 'move', phase: 'start', selection, dt: 0, lanes: 0, copy: true })
		keys.edit({ kind: 'move', phase: 'done', selection, dt: 0.25, lanes: 0, copy: true })
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.5, 1.5, 1.75, 2])
		// taken away, and let go of: as the stage had it
		keys.edit({ kind: 'select', selection: { items: [{ lane: 'all', index: 3 }], markers: [] } })
		keys.removeSelected()
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.5, 1.5, 2])
		keys.revert()
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.5, 1, 2])
		expect(keys.dirty()).toBe(false)
	})

	it('writes a bone’s pose from the stage as a key where the playhead is: the gizmo is on the bone picked unless put away', async () => {
		const { keys, did, setBone, letGo, posedBone } = await setup()
		keys.setOpen(true)
		keys.pick('Swing')
		expect(posedBone()).toBeUndefined()
		setBone('arm')
		// the bone picked has the gizmo at once (AN7: posing is the panel's first thing)
		expect(posedBone()).toBe('arm')
		expect(did.at(-1)).toBe('gizmo arm turn')
		keys.seek(0.5)
		// put away (P): a pose is not a key
		keys.setPosing(false)
		expect(posedBone()).toBeUndefined()
		letGo('arm', { rotation: turn(2), translation: [0, 0, 0] })
		expect(clipKeyTimes(keys.keyed()!, 'arm')).toEqual([0, 1, 2])
		keys.setPosing(true)
		expect(posedBone()).toBe('arm')
		expect(did.at(-1)).toBe('gizmo arm turn')
		letGo('arm', { rotation: turn(2), translation: [0, 0, 0] })
		expect(clipKeyTimes(keys.keyed()!, 'arm')).toEqual([0, 0.5, 1, 2])
		expect(keys.keyed()!.tracks[0].keys[1].value).toEqual(turn(2))
		// moving writes the place too
		keys.setHow('move')
		expect(did.at(-1)).toBe('gizmo arm move')
		letGo('arm', { rotation: turn(2), translation: [0, 0.1, 0] })
		expect(keys.keyed()!.tracks.find((track) => track.bone === 'arm' && track.path === 'translation')?.keys).toEqual([
			{ at: 0.5, value: [0, 0.1, 0] }
		])
		// the playhead goes past the end, where the next key is put: the clip grows to it, the timeline shows a second past
		expect(keys.span()).toBe(3)
		keys.seek(2.6)
		expect(keys.playhead()).toBe(2.6)
		expect(did.at(-1)).toBe('scrub Swing 1')
		letGo('arm', { rotation: turn(1), translation: [0, 0, 0] })
		expect(keys.length()).toBe(2.6)
		expect(keys.span()).toBe(3.6)
		keys.setOpen(false)
		expect(posedBone()).toBeUndefined()
	})

	it('poses on a stage that came after the model was made, as the panel’s does', async () => {
		const { keys, did, setBone, giveStage, posedBone, letGo } = await setup({ stageLater: true })
		keys.setOpen(true)
		setBone('arm')
		expect(did).toEqual([])
		giveStage()
		expect(keys.clip()).toBe('Swing')
		expect(posedBone()).toBe('arm')
		letGo('arm', { rotation: turn(2), translation: [0, 0, 0] })
		expect(keys.keyed()!.tracks[0].keys[0].value).toEqual(turn(2))
		keys.setPosing(false)
		expect(posedBone()).toBeUndefined()
	})

	it('puts a mark where the playhead is, drags it on the ruler, renames and removes it: into the model’s def of the clip', async () => {
		const { keys, model } = await setup()
		keys.pick('Swing')
		keys.seek(1)
		keys.markHere('hit')
		expect(model().clips).toEqual({ Swing: { marks: [{ name: 'hit', at: 0.5 }] } })
		expect(keys.markers()).toEqual([{ at: 1, name: 'hit', color: '#ff6b6b' }])
		keys.seek(0.2)
		keys.setMarkName('foot')
		keys.markHere()
		expect(model().clips!.Swing.marks).toEqual([
			{ name: 'foot', at: 0.1 },
			{ name: 'hit', at: 0.5 }
		])
		// the hit dragged half a second on: live it shows, done it is kept
		const selection = { items: [], markers: [1] }
		keys.edit({ kind: 'select', selection })
		keys.edit({ kind: 'move', phase: 'start', selection, dt: 0, lanes: 0, copy: false })
		keys.edit({ kind: 'move', phase: 'live', selection, dt: 0.5, lanes: 0, copy: false })
		expect(keys.markers()[1].at).toBeCloseTo(1.5)
		expect(model().clips!.Swing.marks![1].at).toBe(0.5)
		keys.edit({ kind: 'move', phase: 'done', selection, dt: 0.5, lanes: 0, copy: false })
		expect(model().clips!.Swing.marks![1].at).toBe(0.75)
		keys.renameMark(1, 'fx:flash')
		expect(model().clips!.Swing.marks![1].name).toBe('fx:flash')
		keys.removeSelected()
		expect(model().clips).toEqual({ Swing: { marks: [{ name: 'foot', at: 0.1 }] } })
	})

	it('sets the loop’s in and out, plays the loop, trims the clip to it, and retimes it', async () => {
		const { keys, model, did, said } = await setup()
		keys.pick('Swing')
		keys.seek(0.5)
		keys.setLoop('from')
		expect(model().clips).toEqual({ Swing: { loop: { from: 0.25, to: 1 } } })
		keys.seek(1.5)
		keys.setLoop('to')
		expect(model().clips!.Swing.loop).toEqual({ from: 0.25, to: 0.75 })
		expect(keys.inOut()).toEqual({ from: 0.5, to: 1.5, on: true })
		// an out before the in is refused
		keys.seek(0.2)
		keys.setLoop('to')
		expect(said.at(-1)).toContain('out point')
		expect(model().clips!.Swing.loop).toEqual({ from: 0.25, to: 0.75 })
		keys.play()
		expect(did.at(-1)).toBe('play Swing 0.5-1.5')
		expect(keys.playing()).toBe(true)
		keys.pause()
		expect(keys.playing()).toBe(false)
		// a mark in the stretch, then the trim: a second long, the mark at its new share, the loop gone (it is the whole)
		keys.seek(1)
		keys.markHere('hit')
		keys.trim()
		expect(keys.length()).toBe(1)
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.5, 1])
		expect(model().clips).toEqual({ Swing: { marks: [{ name: 'hit', at: 0.5 }] } })
		expect(keys.playhead()).toBe(0)
		// twice as long: the keys in step, the mark's share the same
		keys.retime(2)
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 1, 2])
		expect(model().clips!.Swing.marks).toEqual([{ name: 'hit', at: 0.5 }])
		keys.clearLoop()
		expect(model().clips!.Swing.loop).toBeUndefined()
	})

	it('sets the part of the body the clip plays on, adds the bone picked to it, and previews it over the walk', async () => {
		const { keys, model, did, setBone } = await setup()
		keys.pick('Swing')
		keys.setMask('upper')
		expect(model().clips).toEqual({ Swing: { mask: 'upper' } })
		// bones by name: the one picked added, once
		setBone('arm')
		keys.addMaskBone('arm')
		expect(model().clips!.Swing.mask).toEqual(['arm'])
		keys.addMaskBone('arm')
		keys.addMaskBone('head')
		expect(model().clips!.Swing.mask).toEqual(['arm', 'head'])
		expect(keys.pickedBone()).toBe('arm')
		// previewed as a game plays it: the walk kept, the clip layered on the bones, let go of when pressed again
		keys.previewMask()
		expect(keys.layering()).toBe(true)
		expect(did.slice(-2)).toEqual(['keep walk 5.5', 'layer Swing ["arm","head"]'])
		keys.previewMask()
		expect(keys.layering()).toBe(false)
		expect(did).toContain('release')
		// the whole body again: nothing left to say of the clip
		keys.setMask(undefined)
		expect(model().clips).toBeUndefined()
	})

	it('eases the bones selected, every bone with none, and adds a key holding the pose on a double-click', async () => {
		const { keys, setBone } = await setup()
		keys.pick('Swing')
		setBone('hips')
		keys.edit({ kind: 'select', selection: { items: [{ lane: 'bone:hips', index: 0 }], markers: [] } })
		keys.ease('hold')
		expect(keys.keyed()!.tracks.map((track) => track.ease)).toEqual(['linear', 'hold'])
		keys.edit({ kind: 'select', selection: { items: [], markers: [] } })
		keys.ease('smooth')
		expect(keys.keyed()!.tracks.map((track) => track.ease)).toEqual(['smooth', 'smooth'])
		keys.edit({ kind: 'add', lane: 'bone:hips', at: 1.5 })
		expect(clipKeyTimes(keys.keyed()!, 'hips')).toEqual([0, 0.5, 1.5, 2])
		expect(clipKeyTimes(keys.keyed()!, 'arm')).toEqual([0, 1, 2])
		expect(keys.playhead()).toBe(1.5)
		keys.edit({ kind: 'add', lane: 'all', at: 0.25 })
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 0.25, 0.5, 1, 1.5, 2])
	})

	it('New: a clip of one key of the pose, eased, that grows to its last key as bones are posed; every edit a step of the host’s history', async () => {
		const steps: { name: string; do(): void; undo(): void }[] = []
		const { keys, did, setBone, letGo } = await setup({ step: (step) => (steps.push(step), step.do()) })
		keys.setOpen(true)
		keys.pick('Swing')
		keys.newClip('Wave')
		expect(keys.clip()).toBe('Wave')
		expect(keys.clipNames()).toEqual(['Swing', 'Idle', 'Wave'])
		expect(keys.length()).toBe(0)
		expect(keys.keyed()!.tracks.map((track) => `${track.bone}.${track.path}:${track.ease}:${track.keys.length}`)).toEqual([
			'arm.rotation:smooth:1',
			'arm.translation:smooth:1',
			'hips.rotation:smooth:1',
			'hips.translation:smooth:1'
		])
		expect(did).toContain('set Wave')
		expect(keys.span()).toBe(2)
		setBone('arm')
		keys.seek(1)
		letGo('arm', { rotation: turn(1), translation: [0, 0, 0] })
		expect(keys.length()).toBe(1)
		expect(clipKeyTimes(keys.keyed()!)).toEqual([0, 1])
		expect(steps.map((step) => step.name)).toEqual(['New animation Wave', 'Turn arm at 1s of Wave'])
		steps[1].undo()
		expect(keys.length()).toBe(0)
		steps[1].do()
		expect(clipKeyTimes(keys.keyed()!, 'arm')).toEqual([0, 1])
		// a revert is a step too: undone, the edits come back
		keys.revert()
		expect(keys.clipNames()).toEqual(['Swing', 'Idle'])
		steps[2].undo()
		expect(keys.clipNames()).toEqual(['Swing', 'Idle', 'Wave'])
		expect(keys.clip()).toBe('Wave')
		expect(keys.length()).toBe(1)
		// a name taken is refused
		keys.newClip('Swing')
		expect(keys.clip()).toBe('Wave')
	})

	it('makes a clip of the pose on the stage, offered with the model’s, and keeps the blends', async () => {
		const { keys, did, model, said } = await setup()
		keys.pick('Swing')
		keys.newFromPose('Stand')
		expect(keys.clip()).toBe('Stand')
		expect(keys.clipNames()).toEqual(['Swing', 'Idle', 'Stand'])
		expect(keys.length()).toBe(1)
		expect(keys.keyed()!.tracks.map((track) => `${track.bone}.${track.path}`)).toEqual([
			'arm.rotation',
			'arm.translation',
			'hips.rotation',
			'hips.translation'
		])
		expect(did).toContain('set Stand')
		keys.newFromPose('Swing')
		expect(said.at(-1)).toContain('another name')
		keys.revert()
		expect(keys.clipNames()).toEqual(['Swing', 'Idle'])
		expect(keys.clip()).toBeUndefined()
		keys.setBlends([{ from: 'idle', to: 'attack', seconds: 0.05 }])
		expect(model().blends).toEqual([{ from: 'idle', to: 'attack', seconds: 0.05 }])
		keys.setBlends([])
		expect(model().blends).toBeUndefined()
	})

	it('writes the clips edited to the file of clips beside the model, and reads them back', async () => {
		const { keys, written, did, said, clipsFile, dispose } = await setup()
		keys.pick('Swing')
		await keys.write()
		expect(keys.problem()).toContain('Nothing is changed')
		keys.edit({ kind: 'select', selection: { items: [{ lane: 'all', index: 1 }], markers: [] } })
		keys.edit({ kind: 'move', phase: 'start', selection: keys.selection(), dt: 0, lanes: 0, copy: false })
		keys.edit({ kind: 'move', phase: 'done', selection: keys.selection(), dt: 0.25, lanes: 0, copy: false })
		keys.newFromPose('Stand')
		expect(Object.keys(keys.edits())).toEqual(['Swing', 'Stand'])
		await keys.write()
		expect(keys.problem()).toBe('')
		expect(written).toHaveLength(1)
		expect(written[0].src).toBe('knight.glb')
		const file = await readModel(written[0].data)
		expect(
			file
				.getRoot()
				.listAnimations()
				.map((clip) => clip.getName())
		).toEqual(['Swing', 'Stand'])
		expect(clipKeyTimes(readClip(file, 'Swing')!, 'hips')).toEqual([0, 0.75, 2])
		expect(readClip(file, 'Stand')!.tracks).toHaveLength(4)
		expect(clipsFile()).toBe('knight.clips.glb')
		expect(did).toContain('clips knight.glb knight.clips.glb')
		expect(did).toContain('show')
		expect(keys.edits()).toEqual({})
		expect(said.at(-1)).toMatch(/^2 clips in knight\.clips\.glb/)
		dispose()
	})

	it('marks the blow once and the rest as often as they come: two footsteps, an effect, a sound; moved and taken away by the list', async () => {
		const { keys, model, said } = await setup()
		keys.pick('Swing')
		keys.seek(0.4)
		keys.markHere('foot')
		keys.seek(1.4)
		keys.markHere('foot')
		keys.markHere('foot')
		keys.seek(0.2)
		keys.markHere('fx:frost')
		keys.markHere('sound:twang')
		keys.seek(0.8)
		keys.markHere('hit')
		keys.seek(1)
		keys.markHere('hit')
		expect(model().clips!.Swing.marks).toEqual([
			{ name: 'fx:frost', at: 0.1 },
			{ name: 'sound:twang', at: 0.1 },
			{ name: 'foot', at: 0.2 },
			{ name: 'hit', at: 0.5 },
			{ name: 'foot', at: 0.7 }
		])
		// the mark made is the one selected
		expect(keys.selection().markers).toEqual([3])
		expect(['hit', 'foot', 'fx:frost', 'sound:twang', 'swish'].map(markKind)).toEqual(['hit', 'foot', 'fx', 'sound', 'other'])
		// moved in seconds: re-sorted, still selected
		keys.moveMark(0, 1.8)
		expect(model().clips!.Swing.marks!.map((mark) => mark.name)).toEqual(['sound:twang', 'foot', 'hit', 'foot', 'fx:frost'])
		expect(model().clips!.Swing.marks![4].at).toBe(0.9)
		expect(keys.selection().markers).toEqual([4])
		keys.removeMark(4)
		expect(model().clips!.Swing.marks).toHaveLength(4)
		expect(keys.selection().markers).toEqual([])
		// a clip of no length has nowhere to mark: said
		keys.newClip('Still')
		keys.markHere('hit')
		expect(model().clips?.Still).toBeUndefined()
		expect(said.at(-1)).toMatch(/no length/)
	})

	it('keys a bone by numbers, puts it back, keys the whole pose, copies and pastes it, and goes from key to key', async () => {
		const { keys, setBone, said } = await setup()
		keys.pick('Swing')
		// degrees and quaternions both ways
		const there = degreesOf(rotationOf([10, 20, 30]))
		expect(there.map((value) => Math.round(value))).toEqual([10, 20, 30])
		// the arm's turn as numbers at 0.5 s: between its keys
		keys.seek(0.5)
		expect(degreesOf(keys.poseAt('arm')!.rotation)[1]).toBeCloseTo(28.65, 1)
		keys.keyBone('arm', { rotation: rotationOf([0, 45, 0]) })
		expect(keys.keyedHere('arm')).toBe(true)
		expect(clipKeyTimes(keys.keyed()!, 'arm')).toEqual([0, 0.5, 1, 2])
		// a bone the clip did not move, keyed partway: it starts from where the file rests it
		keys.seek(1)
		keys.keyBone('head', { translation: [0, 0.8, 0] })
		const head = keys.keyed()!.tracks.find((track) => track.bone === 'head' && track.path === 'translation')!
		expect(head.keys.map((key) => [key.at, key.value[1]])).toEqual([
			[0, 0.5],
			[1, 0.8]
		])
		// put back: keyed as it rests
		keys.seek(1.5)
		keys.resetBone('head')
		expect(keys.poseAt('head')!.translation).toEqual([0, 0.5, 0])
		// the whole pose keyed: every bone of the stage's pose, a place only where the clip moves it already
		keys.seek(1.75)
		keys.keyPose()
		expect(keys.keyedHere('arm') && keys.keyedHere('hips')).toBe(true)
		expect(keys.keyed()!.tracks.some((track) => track.bone === 'arm' && track.path === 'translation')).toBe(false)
		// copied at 0.5, pasted at 1.25
		keys.seek(0.5)
		keys.copyPose('arm')
		keys.seek(1.25)
		keys.pastePose()
		expect(degreesOf(keys.poseAt('arm')!.rotation)[1]).toBeCloseTo(45, 1)
		// from key to key: of the bone picked, else of any bone
		setBone('head')
		keys.seek(0.2)
		keys.seekKey(1)
		expect(keys.playhead()).toBe(1)
		keys.seekKey(1)
		expect(keys.playhead()).toBe(1.5)
		keys.seekKey(-1)
		expect(keys.playhead()).toBe(1)
		setBone(undefined)
		keys.seekKey(-1)
		expect(keys.playhead()).toBe(0.5)
		// the key here taken away; none there, said
		keys.removeKeyHere('arm')
		expect(keys.keyedHere('arm')).toBe(false)
		keys.removeKeyHere('arm')
		expect(said.at(-1)).toMatch(/no key here/)
	})
})
