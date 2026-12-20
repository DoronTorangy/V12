/**
 * The Effects panel's model (design review D18), with no page and a stage of the test's own: a ready-made effect
 * picked and played; taken into the game's fx.json under a name of its own; a knob turned written as one step for as
 * long as it is turned; renamed and removed; what the search lists, the game's first
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import type { FxDef, FxFile, ParticleDef } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import { createFxModel, FX_PRESET, type FxModelHost } from '#editor/editor/fxModel'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelProps, EditorPanelState } from '#editor/editor/panels'

/** The game's own effect, in its view's code */
const smoke: FxDef = { loop: true, parts: [{ particles: { rate: 10 } }], params: { darkness: 0.5 } }

/** A stage that plays effects as the model asks, saying what it was asked */
function stageOf() {
	const played: { effect: FxDef; options: Record<string, unknown> }[] = []
	/** The seconds the stage was moved on by, each time */
	const forwarded: number[] = []
	const effects = {
		defs: {} as Record<string, FxDef>,
		get: (effect: string | FxDef) => (typeof effect === 'string' ? effects.defs[effect] : effect),
		play: (effect: FxDef, options: Record<string, unknown>) => {
			played.push({ effect, options })
			return { alive: true, set: () => {}, move: () => {} }
		},
		clear: () => {},
		stats: () => ({ effects: 0, particles: 0, systems: 0, lights: 0 })
	}
	const stage = {
		effects: () => effects,
		setNight: () => {},
		setFloor: () => {},
		clearModel: () => {},
		onFrame: () => () => {},
		hold: () => () => {},
		fastForward: (seconds: number) => void forwarded.push(seconds)
	}
	return { stage: stage as unknown as ModelStage, played, forwarded }
}

function modelOf(defs: Record<string, FxDef> = {}) {
	const said: string[] = []
	const [file, setFile] = createSignal<FxFile>({})
	const steps: { name: string; merge?: string }[] = []
	const fxFile = {
		file,
		write: (next: FxFile, name: string, merge?: string) => {
			setFile(next)
			steps.push({ name, merge })
		}
	}
	const editor = {
		view: {
			fx: { defs: { smoke, ...defs } },
			units: { looks: {} }
		},
		changes: new EditorChanges(),
		say: (words: string) => said.push(words)
	} as FxModelHost
	const panel = {
		state<T>(_key: string, initial: T): EditorPanelState<T> {
			const [get, set] = createSignal(initial)
			const value = (() => get()) as EditorPanelState<T>
			value.get = get
			value.set = (next) => void set(next as never)
			return value
		},
		provide: () => {}
	} as unknown as EditorPanelProps['panel']
	const { model, dispose } = createRoot((dispose) => ({ model: createFxModel(editor, panel, fxFile), dispose }))
	const { stage, played, forwarded } = stageOf()
	model.setStage(stage)
	return { model, file, setFile, steps, played, forwarded, dispose, said }
}

describe('the Effects panel’s model', () => {
	it('plays the effect picked on its stage, alone in the middle', () => {
		const { model, played, dispose } = modelOf()
		model.picked.set('smoke')
		expect(model.def()?.parts).toEqual(smoke.parts)
		expect(played.at(-1)).toMatchObject({ effect: { loop: true }, options: { at: { x: 0, y: 0, z: 0 }, params: { darkness: 0.5 } } })
		dispose()
	})

	it('takes a ready-made effect into fx.json under a name of its own, its knobs as tuned', () => {
		const { model, file, dispose } = modelOf()
		model.picked.set(`${FX_PRESET}torch`)
		expect(model.originOf(model.picked())).toBe('preset')
		model.take()
		expect(model.asking()).toMatchObject({ label: 'Take it as', name: 'torch' })
		model.asking()!.then('my-torch')
		expect(file()['my-torch']).toMatchObject({ extends: 'torch' })
		expect(model.picked()).toBe('my-torch')
		dispose()
	})

	it('writes a knob turned again and again as one step, the knob alone', () => {
		const { model, file, steps, dispose } = modelOf()
		model.picked.set('smoke')
		model.setKnob(['darkness'], 0.6, true)
		model.setKnob(['darkness'], 0.7, true)
		expect(file().smoke).toMatchObject({ params: { darkness: 0.7 } })
		expect(new Set(steps.map((step) => step.merge))).toEqual(new Set(['fx:smoke:darkness']))
		expect(model.originOf('smoke')).toBe('tuned')
		dispose()
	})

	it('renames and removes an effect of the file, and lists the game’s before the ready-made', () => {
		const { model, file, dispose } = modelOf()
		model.makeNew()
		model.asking()!.then('spark')
		expect(model.picked()).toBe('spark')
		model.rename()
		model.asking()!.then('flare')
		expect(Object.keys(file())).toEqual(['flare'])
		model.remove()
		expect(file()).toEqual({})
		expect(model.picked()).toBe('')
		const listed = model.listed()
		expect(listed[0]).toMatchObject({ value: 'smoke', detail: 'Game' })
		expect(listed.some((option) => option.value === `${FX_PRESET}torch` && option.detail === 'Ready-made')).toBe(true)
		dispose()
	})

	it('duplicates an effect as a copy of its own, not a link to it', () => {
		const { model, file, dispose } = modelOf()
		model.picked.set(`${FX_PRESET}torch`)
		model.duplicate()
		model.asking()!.then('my-torch')
		const copy = file()['my-torch']
		expect(copy.extends).toBeUndefined()
		expect(copy.parts?.length).toBeGreaterThan(0)
		expect(JSON.parse(JSON.stringify(copy))).toEqual(copy)
		dispose()
	})

	it('renames an effect where the file names it, and says what names it as it is removed', () => {
		const { model, file, setFile, said, dispose } = modelOf()
		setFile({
			spark: { loop: true, parts: [] },
			bigger: { extends: 'spark', params: { size: 2 } },
			burst: { parts: [{ fx: 'spark', params: { size: 1 } }, { sound: 'boom' }] }
		})
		model.picked.set('spark')
		model.rename()
		model.asking()!.then('flare')
		expect(file().bigger.extends).toBe('flare')
		expect(file().burst.parts).toEqual([{ fx: 'flare', params: { size: 1 } }, { sound: 'boom' }])
		expect(said.at(-1)).toMatch(/^2 of fx.json named it/)
		model.remove()
		expect(said.at(-1)).toBe('bigger, burst named it: they play nothing of it now')
		dispose()
	})

	it('scrubs live from where it is to a later moment, and from the start to an earlier one', () => {
		const { model, played, forwarded, dispose } = modelOf()
		model.picked.set('smoke')
		const plays = played.length
		model.scrub(0.5, true)
		model.scrub(0.8, true)
		// moved on by what is left from where it was, not played again
		expect(forwarded).toEqual([0.5, expect.closeTo(0.3)])
		expect(played.length).toBe(plays)
		model.scrub(0.2, true)
		expect(forwarded.at(-1)).toBe(0.2)
		expect(played.length).toBe(plays + 1)
		expect(model.time()).toBe(0.2)
		// let go: from the start, exactly there
		model.scrub(0.6)
		expect(forwarded.at(-1)).toBe(0.6)
		expect(played.length).toBe(plays + 2)
		dispose()
	})

	it('moves a part and lengthens it as its bar is dragged, from the start for 0, the arrows one step', () => {
		// (the parts are the view's, laid from the file in a game: here the view's own, written to the file)
		const { model, file, steps, dispose } = modelOf()
		model.picked.set('smoke')
		model.setPartTiming(0, { at: 0.4 })
		expect(file().smoke.parts).toEqual([{ at: 0.4, particles: { rate: 10 } }])
		model.setPartTiming(0, { for: 0.25 })
		expect(file().smoke.parts).toEqual([{ for: 0.25, particles: { rate: 10 } }])
		model.setPartTiming(0, { at: 0 })
		expect(file().smoke.parts).toEqual([{ particles: { rate: 10 } }])
		model.setPartTiming(0, { at: 0.05 }, true)
		model.setPartTiming(0, { at: 0.1 }, true)
		expect(steps.map((step) => step.merge)).toEqual([undefined, undefined, undefined, 'fx:smoke:parts:0:timing', 'fx:smoke:parts:0:timing'])
		dispose()
	})

	it('duplicates a part after it and moves parts, the one open following, each a step', () => {
		const { model, file, steps, dispose } = modelOf()
		model.picked.set('smoke')
		model.duplicatePart(0)
		expect(file().smoke.parts).toEqual([{ particles: { rate: 10 } }, { particles: { rate: 10 } }])
		// a copy, not the same object
		const [first, copy] = file().smoke.parts as { particles: object }[]
		expect(copy).not.toBe(first)
		expect(copy.particles).not.toBe((smoke.parts![0] as { particles: object }).particles)
		expect(model.part()).toBe(1)
		expect(steps.length).toBe(1)
		dispose()
	})

	it('moves a part to another place among them, the one open staying open', () => {
		const parts = [{ sound: 'a' }, { sound: 'b' }, { sound: 'c' }]
		const { model, file, steps, dispose } = modelOf({ burst: { parts } })
		model.picked.set('burst')
		model.setPart(0)
		model.movePart(0, 2)
		expect(file().burst.parts).toEqual([{ sound: 'b' }, { sound: 'c' }, { sound: 'a' }])
		expect(model.part()).toBe(2)
		model.setPart(1)
		model.movePart(2, 0)
		expect(file().burst.parts).toEqual([{ sound: 'c' }, { sound: 'a' }, { sound: 'b' }])
		expect(model.part()).toBe(2)
		// nowhere to go: nothing written
		model.movePart(0, 3)
		model.movePart(1, 1)
		expect(steps.length).toBe(2)
		dispose()
	})

	it('keys what goes over a part’s time into fx.json, one step for as long as the arrows do, and leaves no `over` empty', () => {
		// (the parts are the view's, laid from the file in a game: here the view's own, written to the file)
		const { model, file, steps, dispose } = modelOf({ keyed: { parts: [{ for: 1, particles: { rate: 5, over: { rate: [1, 0] } } }] } })
		model.picked.set('keyed')
		const first = () => (file().keyed.parts![0] as { particles: ParticleDef }).particles
		model.setPartOver(0, 'size', [1, 2])
		expect(first().over).toEqual({ rate: [1, 0], size: [1, 2] })
		const before = steps.length
		model.setPartOver(0, 'size', [1, 3], true)
		model.setPartOver(0, 'size', [1, 4], true)
		expect(steps.slice(before).map((step) => step.merge)).toEqual(['fx:keyed:parts:0:over.size', 'fx:keyed:parts:0:over.size'])
		expect(first().over).toEqual({ rate: [1, 0], size: [1, 4] })
		model.setPartOver(0, 'rate', undefined)
		expect('over' in first()).toBe(false)
		expect(first().rate).toBe(5)
		dispose()
	})
})

describe('the Effects panel’s templates and Vary', () => {
	it('makes a new effect from a template under the name asked, picked', () => {
		const { model, file, dispose } = modelOf()
		model.fromTemplate('explosion')
		expect(model.asking()).toMatchObject({ name: 'explosion' })
		model.asking()!.then('boom')
		expect(file().boom.parts?.length).toBeGreaterThan(3)
		expect(model.picked()).toBe('boom')
		model.fromTemplate('explosion')
		expect(model.asking()!.name).toBe('explosion')
		dispose()
	})

	it('varies an effect of the file in place by the seed: the same seed over the same effect writes the same file', () => {
		const written = (seed: number) => {
			const { model, file, dispose } = modelOf()
			model.fromTemplate('hit-spark')
			model.asking()!.then('spark')
			model.vary(seed)
			const after = JSON.stringify(file().spark)
			dispose()
			return after
		}
		expect(written(4)).toBe(written(4))
		expect(written(4)).not.toBe(written(5))
		const { model, dispose } = modelOf()
		expect(model.seed()).toBe(1)
		model.fromTemplate('trail')
		model.asking()!.then('ribbon')
		model.vary()
		expect(model.seed()).toBe(2)
		dispose()
	})

	it('varies a ready-made effect into a copy of its own under a name asked, the original untouched', () => {
		const { model, file, dispose } = modelOf()
		model.picked.set(`${FX_PRESET}torch`)
		model.vary(9)
		expect(model.asking()).toMatchObject({ label: 'Vary as', name: 'torch-vary' })
		model.asking()!.then('torch-vary')
		const copy = file()['torch-vary']
		expect(copy.extends).toBeUndefined()
		expect(JSON.parse(JSON.stringify(copy))).toEqual(copy)
		expect(model.picked()).toBe('torch-vary')
		dispose()
	})
})
