/**
 * The Animation panel's model (E2E plan AN4), with no page and a stand-in for its stage: opened at a unit type (its look's
 * model shown, its def the look's), at a model file (the type's whose look it is, else the file alone), at a clip picked
 * once the stage has the model; the keys' edits let go of with another model; what the look says of the clips written
 * into looks.json for the type, refused for a file that is no type's; its keys while the keyboard is in the panel
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import type { ModelDef, UnitLook } from '@v12-engine/client'
import { type AnimationHost, createAnimationModel } from '#editor/editor/animationModel'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelProps, EditorPanelState } from '#editor/editor/panels'
import type { KeyedClip } from '#editor/clipEdit'

const turn = (angle: number): number[] => [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)].map((value) => Math.round(value * 1e6) / 1e6)

/** A clip of two keys over a second */
const clipOf = (name: string): KeyedClip => ({
	name,
	tracks: [
		{
			bone: 'arm',
			path: 'rotation',
			ease: 'linear',
			keys: [
				{ at: 0, value: turn(0) },
				{ at: 1, value: turn(1) }
			]
		}
	]
})

/** A stage that says what it was asked, with these clips on every model */
function stageOf() {
	const did: string[] = []
	const clips = new Map<string, KeyedClip>([
		['Idle', clipOf('Idle')],
		['Attack', clipOf('Attack')]
	])
	const pickers: ((name: string) => void)[] = []
	const stage = {
		setModel: async (model: ModelDef) => {
			did.push(`model ${model.src} ${model.scale}`)
			return { animations: [...clips.keys()], meshes: ['body'] }
		},
		frame: () => did.push('frame'),
		bones: () => [{ name: 'arm', depth: 0 }],
		pickBone: (name?: string) => did.push(`bone ${name}`),
		clipOf: (name: string) => clips.get(name),
		setClip: (clip: KeyedClip) => {
			clips.set(clip.name, clip)
			did.push(`set ${clip.name}`)
		},
		scrub: (name: string, at: number) => did.push(`scrub ${name} ${Math.round(at * 1000) / 1000}`),
		play: (name: string) => did.push(`play ${name}`),
		onFrame: () => () => {},
		timeOf: () => 0.5,
		poseBone: (name: string | undefined) => did.push(`gizmo ${name}`),
		onPosed: () => () => {},
		poseOf: () => ({ arm: { rotation: turn(0.3), translation: [0, 0, 0] } }),
		setShowBones: (shown: boolean, options?: { seeThrough?: boolean }) => did.push(`bones ${shown}${options?.seeThrough === false ? ' opaque' : ''}`),
		setBonePicking: (on: boolean) => did.push(`picking ${on}`),
		onBonePicked: (listener: (name: string) => void) => {
			pickers.push(listener)
			return () => {}
		},
		suspend: (hidden: boolean) => did.push(`suspend ${hidden}`),
		gone: false
	}
	return { stage: stage as unknown as ModelStage, did, clips, pickBone: (name: string) => pickers.forEach((listener) => listener(name)) }
}

/** The panel's kept values, shared between two makings of the panel (floated, docked, opened again) */
type Kept = Map<string, ReturnType<typeof createSignal<unknown>>>

function setup(looks: Record<string, Partial<UnitLook>>, kept: Kept = new Map()) {
	const units = [
		{ id: 'footman', name: 'Footman', kind: 'unit', stats: {} },
		{ id: 'tower', name: 'Tower', kind: 'building', stats: {} },
		{ id: 'ghost', name: 'Ghost', kind: 'unit', stats: {} }
	]
	const written: { type: string; entry: unknown }[] = []
	const saved: { src: string; clip: string; name?: string }[] = []
	const steps: { name: string; do(): void; undo(): void }[] = []
	const editor = {
		registry: {
			units: { all: () => units, has: (id: string) => units.some((unit) => unit.id === id) },
			unit: (id: string) => units.find((unit) => unit.id === id)!
		},
		view: { units: { looks } },
		saveLook: async (type: string, entry: unknown) => void written.push({ type, entry }),
		writeClips: async () => 'models/knight.clips.glb',
		modelBytes: async () => new ArrayBuffer(0),
		saveAnimation: async (src: string, clip: KeyedClip, options: { name?: string }) => {
			saved.push({ src, clip: clip.name, name: options.name })
			return { ok: true, value: { file: `animations/${options.name ?? clip.name}.anim.glb` } }
		},
		history: {
			step: (step: { name: string; do(): void; undo(): void }) => {
				steps.push(step)
				step.do()
			}
		},
		say: () => {}
	} as unknown as AnimationHost
	const [shown, setShown] = createSignal(true)
	let onShown: ((shown: boolean) => void) | undefined
	let api: unknown
	const panel = {
		state<T>(key: string, initial: T): EditorPanelState<T> {
			if (!kept.has(key)) kept.set(key, createSignal<unknown>(initial))
			const [get, set] = kept.get(key)!
			const value = (() => get() as T) as EditorPanelState<T>
			value.get = () => get() as T
			value.set = (next) => void set(next as never)
			return value
		},
		provide: (given: unknown) => (api = given),
		shown,
		onShown: (listener: (shown: boolean) => void) => ((onShown = listener), () => {}),
		closed: false
	} as unknown as EditorPanelProps['panel']
	let dispose!: () => void
	const model = createRoot((off) => ((dispose = off), createAnimationModel(editor, panel)))
	return {
		model,
		written,
		saved,
		steps,
		dispose,
		api: () => api as { open: typeof model.open; run: typeof model.run },
		show: (on: boolean) => {
			setShown(on)
			onShown?.(on)
		}
	}
}

const LOOKS: Record<string, Partial<UnitLook>> = {
	footman: { height: 1.4, model: { src: 'models/knight.glb', scale: 1.2, clips: { Attack: { marks: [{ name: 'hit', at: 0.4 }] } } } },
	tower: { height: 3, model: { src: 'models/tower.glb', scale: 2 } }
}

describe('the Animation panel’s model', () => {
	it('shows a unit type’s look on the stage, as its def says, and picks its first clip', async () => {
		const { model, dispose } = setup(LOOKS)
		const { stage, did } = stageOf()
		await model.attach(stage)
		expect(model.units().map((unit) => unit.id)).toEqual(['footman', 'tower'])
		await model.open({ type: 'footman' })
		expect(model.target()).toEqual({ src: 'models/knight.glb', type: 'footman' })
		expect(model.model()).toMatchObject({ src: 'models/knight.glb', scale: 1.2 })
		expect(did).toContain('model models/knight.glb 1.2')
		expect(model.clips()).toEqual(['Idle', 'Attack'])
		expect(model.keyframes.clip()).toBe('Idle')
		expect(model.keyframes.markers()).toEqual([])
		dispose()
	})

	it('opens at a model file as the type’s whose look it is, at the clip asked for; a file of no type’s alone', async () => {
		const { model, api, dispose } = setup(LOOKS)
		const { stage, did } = stageOf()
		await model.attach(stage)
		// what the panel offers the others, as Set up as a unit's link uses it
		await api().open({ src: 'models/knight.glb', clip: 'Attack' })
		expect(model.target()).toEqual({ src: 'models/knight.glb', type: 'footman' })
		expect(model.keyframes.clip()).toBe('Attack')
		// the look's marks on the ruler, as shares of the clip
		expect(model.keyframes.markers()).toEqual([{ at: 0.4, name: 'hit', color: '#ff6b6b' }])
		expect(did.at(-1)).toBe('scrub Attack 0')

		await model.open({ src: 'models/rock.glb' })
		expect(model.target()).toEqual({ src: 'models/rock.glb' })
		expect(model.model()).toEqual({ src: 'models/rock.glb', scale: 1 })
		expect(model.keyframes.clip()).toBe('Idle')
		// a type with no model: nothing shown, said
		await model.open({ type: 'ghost' })
		expect(model.message()).toBe('Ghost has no model to animate')
		expect(model.target()).toEqual({ src: 'models/rock.glb' })
		dispose()
	})

	it('lets the edits of one model go as another is shown, and keeps them while the same is shown again', async () => {
		const { model, dispose } = setup(LOOKS)
		const { stage } = stageOf()
		await model.attach(stage)
		await model.open({ type: 'footman' })
		model.keyframes.pick('Attack')
		model.keyframes.retime(2)
		expect(Object.keys(model.keyframes.edits())).toEqual(['Attack'])
		// the same model, another clip asked for: the edits stay
		await model.open({ src: 'models/knight.glb', clip: 'Idle' })
		expect(Object.keys(model.keyframes.edits())).toEqual(['Attack'])
		expect(model.keyframes.clip()).toBe('Idle')
		await model.open({ type: 'tower' })
		expect(model.keyframes.edits()).toEqual({})
		expect(model.keyframes.playhead()).toBe(0)
		dispose()
	})

	it('writes what the look says of the clips into looks.json for the type, and refuses it for a file of no type’s', async () => {
		const { model, written, dispose } = setup(LOOKS)
		const { stage } = stageOf()
		await model.attach(stage)
		await model.open({ type: 'footman', clip: 'Attack' })
		model.keyframes.seek(0.5)
		model.keyframes.markHere('foot')
		model.keyframes.setLoop('from')
		model.keyframes.seek(1)
		model.keyframes.setLoop('to')
		await model.writeLook()
		expect(written).toHaveLength(1)
		expect(written[0].type).toBe('footman')
		const def = (written[0].entry as { model: ModelDef }).model
		expect(def.clips?.Attack).toEqual({
			marks: [
				{ name: 'hit', at: 0.4 },
				{ name: 'foot', at: 0.5 }
			],
			loop: { from: 0.5, to: 1 }
		})
		expect(model.message()).toMatch(/Footman’s look names the clips/)

		await model.open({ src: 'models/rock.glb' })
		await model.writeLook()
		expect(written).toHaveLength(1)
		expect(model.message()).toMatch(/pick a unit type/)
		dispose()
	})

	it('shows the same model and clip again as the panel is made anew, with the edits not yet written', async () => {
		const kept: Kept = new Map()
		const first = setup(LOOKS, kept)
		await first.model.attach(stageOf().stage)
		await first.model.open({ type: 'footman' })
		first.model.pickClip('Attack')
		first.model.keyframes.retime(2)
		first.dispose()
		// the panel again (floated, docked, or opened again): what it showed, and the edit, on a stage of its own
		const again = setup(LOOKS, kept)
		const { stage, did } = stageOf()
		await again.model.attach(stage)
		expect(again.model.target()).toEqual({ src: 'models/knight.glb', type: 'footman' })
		expect(again.model.keyframes.clip()).toBe('Attack')
		expect(again.model.keyframes.length()).toBe(2)
		expect(again.model.keyframes.dirty()).toBe(true)
		expect(did).toContain('set Attack')
		// let go of: the clip as this stage's file has it
		again.model.keyframes.revert()
		expect(again.model.keyframes.length()).toBe(1)
		expect(again.model.keyframes.dirty()).toBe(false)
		again.dispose()
	})

	it('does its keys while the keyboard is in the panel, and its gizmo goes as the panel is put away', async () => {
		const { model, api, show, dispose } = setup(LOOKS)
		const { stage, did } = stageOf()
		await model.attach(stage)
		await model.open({ type: 'footman', clip: 'Attack' })
		// the keyboard elsewhere: the keys are the editor's
		expect(api().run('frame-on')).toBe(false)
		model.keys(() => true)
		expect(api().run('frame-on')).toBe(true)
		expect(model.keyframes.playhead()).toBeCloseTo(1 / 60, 3)
		expect(api().run('end')).toBe(true)
		expect(model.keyframes.playhead()).toBe(1)
		// the key is the panel's, and an in point at the very end is refused in words
		expect(api().run('in')).toBe(true)
		expect(model.model()?.clips?.Attack?.loop).toBeUndefined()
		expect(model.message()).toMatch(/in point goes before/)
		expect(api().run('start')).toBe(true)
		expect(api().run('in')).toBe(true)
		expect(model.model()?.clips?.Attack?.loop).toEqual({ from: 0, to: 1 })
		// a mark of the name picked (hit) at the playhead: the one the look had of that name, moved
		expect(api().run('mark')).toBe(true)
		expect(model.model()?.clips?.Attack?.marks).toEqual([{ name: 'hit', at: 0 }])
		expect(api().run('select-all')).toBe(true)
		expect(model.keyframes.selection().items.length).toBeGreaterThan(0)
		expect(api().run('deselect')).toBe(true)
		expect(model.keyframes.selection().items).toEqual([])
		// no bone marked: nothing to pose; a bone marked has the gizmo at once (AN7), and P puts it away and brings it back
		expect(api().run('pose')).toBe(false)
		const gizmo = () => did.filter((each) => each.startsWith('gizmo')).at(-1)
		model.markBone('arm')
		expect(gizmo()).toBe('gizmo arm')
		expect(api().run('pose')).toBe(true)
		expect(model.keyframes.posing()).toBe(false)
		expect(gizmo()).toBe('gizmo undefined')
		expect(api().run('pose')).toBe(true)
		expect(model.keyframes.posing()).toBe(true)
		expect(gizmo()).toBe('gizmo arm')
		show(false)
		expect(did.at(-1)).toBe('suspend true')
		expect(did.filter((each) => each.startsWith('gizmo')).at(-1)).toBe('gizmo undefined')
		expect(api().run('nowhere')).toBe(false)
		dispose()
	})

	it('makes a first animation with no reading (AN7): New named, a bone clicked on the model, posed as a key at the playhead past the end, saved by name once, undone by the history', async () => {
		const { model, api, saved, steps, dispose } = setup(LOOKS)
		const { stage, did, pickBone } = stageOf()
		await model.attach(stage)
		// the stage draws the skeleton over the model as it is, and picks bones by hand
		expect(did).toContain('bones true opaque')
		expect(did).toContain('picking true')
		await model.open({ type: 'footman' })
		model.keys(() => true)
		const k = model.keyframes
		// New asks a name in the row under the bar; given, a clip of one key at 0 of the pose now, picked, eased
		expect(api().run('new')).toBe(true)
		expect(model.asking()).toEqual({ what: 'new', name: '' })
		model.named('Wave')
		expect(model.asking()).toBeUndefined()
		expect(k.clip()).toBe('Wave')
		expect(k.clipNames()).toEqual(['Idle', 'Attack', 'Wave'])
		expect(k.length()).toBe(0)
		expect(k.keyed()!.tracks.map((track) => `${track.bone}.${track.path}:${track.ease}:${track.keys.length}`)).toEqual([
			'arm.rotation:smooth:1',
			'arm.translation:smooth:1'
		])
		// the timeline has room for the next key: at least two seconds, a second past the last key
		expect(k.span()).toBe(2)
		// a bone clicked on the model: picked, with the gizmo on it
		pickBone('arm')
		expect(model.bone()).toBe('arm')
		expect(did.filter((each) => each.startsWith('gizmo')).at(-1)).toBe('gizmo arm')
		// the playhead put past the end, and the gizmo let go of there: a key, and the clip lasts to it
		k.seek(1.5)
		expect(k.playhead()).toBe(1.5)
		k.posed('arm', { rotation: turn(1), translation: [0, 0, 0] })
		expect(k.length()).toBe(1.5)
		expect(k.lanes()[0].items.map((item) => item.at)).toEqual([0, 1.5])
		expect(k.span()).toBe(2.5)
		expect(steps.map((step) => step.name)).toEqual(['New animation Wave', 'Turn arm at 1s 30f of Wave'])
		// Ctrl+Z: the editor's history runs the step back, and forward again
		steps[1].undo()
		expect(k.length()).toBe(0)
		steps[1].do()
		expect(k.length()).toBe(1.5)
		// Save asks the file's name the first time, with the clip's as a start; after, it writes the same file again
		expect(api().run('save')).toBe(true)
		expect(model.asking()).toEqual({ what: 'save', name: 'Wave' })
		model.named('wave')
		await Promise.resolve()
		await Promise.resolve()
		expect(saved).toEqual([{ src: 'models/knight.glb', clip: 'Wave', name: 'wave' }])
		expect(model.message()).toMatch(/Saved as animations\/wave\.anim\.glb/)
		await model.save()
		expect(model.asking()).toBeUndefined()
		expect(saved).toHaveLength(2)
		expect(saved[1].name).toBe('wave')
		// undoing New takes the animation away: the model's first clip is picked in its place
		steps[0].undo()
		expect(k.clipNames()).toEqual(['Idle', 'Attack'])
		expect(k.clip()).toBe('Idle')
		dispose()
	})
})
