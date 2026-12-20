import { createComputed, createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js'
import type { FxView } from '@v12-engine/client/lite-views'
import { fxLength, partStart } from '#editor/editor/sides'
import type { FxFile, FxFileEntry } from '@v12-engine/client'
import { fxCode, FX_FILE, laidFile, plainParts, readFxEntry } from '@v12-engine/client/common'
import { PRESET_FX } from '@v12-engine/client/common'
import type { FxCurve, FxDef, FxHandle, FxPart, FxParams, Gradient } from '@v12-engine/client'
import type { ModelDef } from '@v12-engine/client'
import { mergeParams } from '@v12-engine/client/common'
import { FX_AMOUNTS } from '@v12-engine/client/common'
import type { SearchOption } from '@v12-engine/client/kit'
import type { EditorClient } from './EditorClient'
import { FX_TEMPLATES, varyFx } from './fxTemplates'
import type { OverChannel } from './fxCurves'
import type { ModelStage } from './ModelStage'
import { STAGE_FIGURE } from './stageValues'
import type { EditorPanelApis, EditorPanelProps } from './panels'

/*
 * What the Effects panel shows and does (design review D18), with no page: the effect picked among the game's and the
 * ready-made ones, as it plays (its knobs, what it is played on, carried round, looped), its timeline's clock, what it
 * costs at each quality (measured a few seconds each), and what is written of it into the game's `fx.json`: taken,
 * duplicated, made, renamed, removed, its knobs and its parts tuned. Signals and methods, made in the panel's owner;
 * the stage it plays on is the panel's (a canvas of its own), handed in as it is made (`setStage`)
 */

/**
 * Where an effect is played alone, on nothing; on a model of the scenery (by its file); one of the ready-made ones
 *
 * @internal
 */
export const FX_ALONE = 'alone'
/**
 * What an effect played on a model of the scenery is picked by, before the model's file
 *
 * @internal
 */
export const FX_ON_MODEL = 'model:'
/**
 * What a ready-made effect is picked by, before its name
 *
 * @internal
 */
export const FX_PRESET = 'preset:'

/**
 * The kinds of part an effect is made of, as the panel adds them: what each is called, and a new one of it
 *
 * @internal
 */
export const FX_PART_KINDS: Record<string, { label: string; made: () => FxPart }> = {
	particles: {
		label: 'Particles',
		made: () => ({ particles: { rate: 24, lifetime: [0.6, 1.2], speed: [0.5, 1.5], size: [0.3, 0.8], color: '#ffb060', direction: [0, 1, 0] } })
	},
	light: { label: 'Light', made: () => ({ light: { color: '#ffb060', intensity: 3, range: 6, fade: 0.5 } }) },
	decal: { label: 'Mark', made: () => ({ decal: { texture: 'stain', size: 2, time: 20 } }) },
	sound: { label: 'Sound', made: () => ({ sound: '' }) },
	shake: { label: 'Shake', made: () => ({ shake: { strength: 0.3, time: 0.3 } }) },
	flash: { label: 'Flash', made: () => ({ flash: { color: '#ffffff', time: 0.2 } }) },
	model: { label: 'Model', made: () => ({ model: { src: '', fade: 0.5 } }) },
	trail: { label: 'Trail', made: () => ({ trail: { color: '#ffffff', width: 0.2, time: 0.5 } }) },
	fx: { label: 'Effect', made: () => ({ fx: 'smoke' }) }
}

/**
 * How far out what is carried round (`Move`) goes, in cells
 *
 * @internal
 */
export const FX_ROUND = 1.8

/**
 * How fast the stage may play
 *
 * @internal
 */
export const FX_SPEEDS = ['0.1', '0.25', '0.5', '1', '2'] as const
/**
 * A quality an effect is measured at
 *
 * @beta
 */
export type FxQuality = keyof typeof FX_AMOUNTS
/**
 * The qualities an effect is measured at, from the least
 *
 * @internal
 */
export const FX_QUALITIES: FxQuality[] = ['low', 'medium', 'high']

/**
 * Whether two effects as the panel has them are the same: worked out again (the editor told of a change elsewhere, a
 * panel shown) an effect is a new object, which is not a new effect. Its parts and code by reference, the rest by
 * what it says; its knobs left out where `knobs` is false (what is set on it as it plays, not played again for)
 */
function sameEffect(a: FxDef | undefined, b: FxDef | undefined, knobs = true): boolean {
	if (a === b) return true
	if (!a || !b) return false
	const keys = new Set([...Object.keys(a), ...Object.keys(b)])
	for (const key of keys) {
		if (key === 'params' && !knobs) continue
		const x = (a as Record<string, unknown>)[key]
		const y = (b as Record<string, unknown>)[key]
		if (x === y) continue
		if (typeof x === 'function' || typeof y === 'function' || key === 'parts') return false
		if (JSON.stringify(x) !== JSON.stringify(y)) return false
	}
	return true
}

/**
 * Which kind a part is: the one of its fields that says what it is
 *
 * @internal
 */
export const fxPartKind = (part: FxPart): string => Object.keys(FX_PART_KINDS).find((kind) => kind in part) ?? ('make' in part ? 'make' : 'part')

/**
 * A knob of an effect or of an effect it is made of, set by its path (`['smoke', 'darkness']`)
 *
 * @internal
 */
export function setFxKnob(params: FxParams, path: readonly string[], value: unknown): FxParams {
	const [first, ...rest] = path
	if (!rest.length) return { ...params, [first]: value }
	return { ...params, [first]: setFxKnob((params[first] as FxParams) ?? {}, rest, value) }
}

/**
 * Only the knob at a path, as knobs: what is written to the file for a knob changed
 *
 * @internal
 */
export const fxKnob = (path: readonly string[], value: unknown): FxParams => setFxKnob({}, path, value)

/** A name not yet in the file nor among the effects: `name`, else `name-2`, `name-3`... */
function freeName(name: string, taken: (name: string) => boolean): string {
	if (!taken(name)) return name
	for (let i = 2; ; i++) if (!taken(`${name}-${i}`)) return `${name}-${i}`
}

/**
 * A node of the tree of an effect's parts: its id (the places down to it, `2`, `2.sub.0`), what it is, the part of the
 * effect it is in or is (`index`, the timeline's), and what is under it
 *
 * @internal
 */
export interface FxTreeNode {
	id: string
	label: string
	index: number
	children?: FxTreeNode[]
}

/**
 * The tree of an effect's parts: each part, with under a particle part the emitters started from its particles (`sub`:
 * at their death or birth) and under a part that plays another effect, written in place, that one's parts
 *
 * @internal
 */
export function fxPartTree(parts: readonly FxPart[]): FxTreeNode[] {
	const nodes = (list: readonly FxPart[], above: string, index?: number): FxTreeNode[] =>
		list.map((each, at) => {
			const id = above ? `${above}.${at}` : `${at}`
			const top = index ?? at
			const kind = fxPartKind(each)
			const node: FxTreeNode = { id, label: FX_PART_KINDS[kind]?.label ?? kind, index: top }
			const children: FxTreeNode[] = []
			const body = (each as unknown as Record<string, unknown>)[kind] as { sub?: { on?: string }[] } | undefined
			if (kind === 'particles' && body?.sub?.length) {
				body.sub.forEach((sub, subAt) =>
					children.push({ id: `${id}.sub.${subAt}`, label: `Emitter at a particle's ${sub.on === 'birth' ? 'birth' : 'death'}`, index: top })
				)
			}
			if (kind === 'fx') {
				if (typeof body === 'string') node.label = `Effect ${body}`
				else if (body && typeof body === 'object') {
					children.push(...nodes((body as { parts?: FxPart[] }).parts ?? [], id, top))
				}
			}
			if (children.length) node.children = children
			return node
		})
	return nodes(parts, '')
}

/**
 * Where an effect comes from, for what the panel lets be done with it
 *
 * @beta
 */
export type FxOrigin = 'preset' | 'code' | 'file' | 'tuned'

/**
 * A file of the game's as the Effects panel edits it: the panel's `usePanelFile` of `FX_FILE`
 *
 * @beta
 */
export interface FxPanelFile {
	/** Reads the game's effects file as the panel has it now */
	file: () => FxFile
	/** Writes the effects file under `name` as a step of the history; steps with the same `merge` key are one step */
	write(next: FxFile, name: string, merge?: string): void
}

/**
 * What the Effects panel’s model reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type FxModelHost = Pick<EditorClient, 'changes' | 'say' | 'view'>

/**
 * The Effects panel's model: made in the panel's owner, with the editor, the panel's handle and its `fx.json`
 *
 * @beta
 */
export function createFxModel(editor: FxModelHost, panel: EditorPanelProps['panel'], fxFile: FxPanelFile) {
	const picked = panel.state('picked', '')
	const night = panel.state('night', false)
	const loop = panel.state('loop', true)
	const speed = panel.state<(typeof FX_SPEEDS)[number]>('speed', '1')
	const quality = panel.state<FxQuality>('quality', 'high')
	const onType = panel.state('on', '')
	const point = panel.state('point', '')
	/** The clip of the model it is played on that plays with it: a kind (`attack`, `cast`) or a clip's name; the model's attack where a part waits for a mark and none is picked */
	const clip = panel.state('clip', '')
	/** The seed the next Vary uses: the same seed over the same effect is the same variation. It counts up as it is used */
	const seed = panel.state('seed', 1)
	const tab = panel.state<'knobs' | 'parts' | 'effect'>('tab', 'knobs')
	/** Carried round a circle as it plays, as a unit walking or a shot flying: what it leaves behind shows */
	const moving = panel.state('moving', false)
	/** How far round its circle it is carried, in radians */
	let round = 0
	const { file, write } = fxFile
	const [stage, setStage] = createSignal<ModelStage>()
	/** The knobs it plays with now: its own, with what was tuned here over them */
	const [params, setParams] = createSignal<FxParams>({})
	/** Seconds into it, as the stage plays */
	const [time, setTime] = createSignal(0)
	const [paused, setPaused] = createSignal(false)
	const [stats, setStats] = createSignal({ effects: 0, particles: 0, systems: 0, lights: 0, frame: 0, gpu: undefined as number | undefined })
	const [measured, setMeasured] = createSignal<{ quality: FxQuality; particles: number; systems: number; frame: number; gpu?: number }[]>()
	const [measuring, setMeasuring] = createSignal(false)
	const [part, setPart] = createSignal<number>()
	/** What goes over the part's time that is shown under the timeline, and the key of it picked on the part's bar */
	const [overChannel, setOverChannel] = createSignal<OverChannel>('rate')
	const [overKey, setOverKey] = createSignal<number>()
	/** The clips of the model it is played on, and the seconds from the effect's start to each mark of the one played (`PartTiming.mark`) */
	const [clips, setClips] = createSignal<string[]>([])
	const [marks, setMarks] = createSignal<Readonly<Record<string, number>>>({})
	/** Whether a clip has been played on the model shown: one picked away is then held at rest rather than left running */
	let acted = false
	/** A name asked for, for what is about to be made */
	const [asking, setAsking] = createSignal<{ label: string; name: string; then: (name: string) => void }>()
	let handle: FxHandle | undefined
	/** Seconds into the effect as the stage plays it: what the playhead shows, written a few times a second */
	let clock = 0

	const writeEntry = (name: string, entry: FxFileEntry | undefined, merge?: string) => {
		const next = { ...file() }
		if (entry) next[name] = readFxEntry(entry, name)
		else delete next[name]
		write(next, entry ? `Tune the effect ${name}` : `Remove the effect ${name}`, merge)
	}

	/** Whether the game's view lays its `fx.json` (`layFiles`): what is written here is played in its games then */
	const readsFile = () => {
		editor.changes.of('files')
		return !!laidFile(editor.view, FX_FILE)?.read
	}
	const codeEffects = () => {
		editor.changes.of('files')
		return laidFile(editor.view, FX_FILE)?.code.fx?.defs ?? editor.view.fx?.defs ?? {}
	}
	const gameNames = createMemo(
		() => {
			editor.changes.of('files')
			return Object.keys(editor.view.fx?.defs ?? {}).sort()
		},
		undefined,
		{ equals: (a, b) => a.join() === b.join() }
	)
	const originOf = (key: string): FxOrigin => {
		if (key.startsWith(FX_PRESET)) return 'preset'
		const inCode = key in codeEffects()
		return key in file() ? (inCode ? 'tuned' : 'file') : 'code'
	}
	const nameOf = (key: string) => (key.startsWith(FX_PRESET) ? key.slice(FX_PRESET.length) : key)

	// what the palette asked to see
	// what the panel offers the others (`editor.revealEffect`, the palette): an effect shown by its name
	panel.provide({ reveal: (name) => picked.set(name) } satisfies EditorPanelApis['fx'])

	/** The stage's effects, with the game's */
	const fx = (): FxView | undefined => {
		editor.changes.of('files')
		const system = stage()?.effects()
		if (system) system.defs = editor.view.fx?.defs ?? {}
		return system
	}
	/** The effect picked, as it plays: what it extends worked in */
	const def = createMemo(
		(): FxDef | undefined => {
			const key = picked()
			if (!key) return undefined
			const system = fx()
			if (key.startsWith(FX_PRESET)) {
				const preset = PRESET_FX[nameOf(key) as keyof typeof PRESET_FX] as FxDef | undefined
				return preset && (system?.get(preset) ?? preset)
			}
			return system?.get(key) ?? editor.view.fx?.defs?.[key]
		},
		undefined,
		{ equals: (a, b) => sameEffect(a, b) }
	)
	/** What it is made of, its knobs left out: what it is played again from the start for */
	const made = createMemo(() => def(), undefined, { equals: (a, b) => sameEffect(a, b, false) })
	const resolve = (effect: string | FxDef) => fx()?.get(effect)
	/** Whether it is a projectile (`tags`): played in the air, flown faster round its circle */
	const isProjectile = () => !!def()?.tags?.includes('projectile')
	const length = () => {
		const effect = def()
		return effect ? fxLength(effect, params(), resolve, marks()) : 0
	}
	/** How long the timeline is drawn: the effect's length, or past its last part's start for one that goes on */
	const span = () => {
		const whole = length()
		if (Number.isFinite(whole)) return Math.max(0.5, whole)
		const last = (def()?.parts ?? []).reduce((most, each) => Math.max(most, partStart(each, marks())), 0)
		return Math.min(30, last + 4)
	}

	/** Plays it again from the start, with its knobs as they are */
	/** The clip played with the effect: the one picked, or the model's attack for an effect with a part that waits for a mark */
	const clipPlayed = (): string => {
		if (clip()) return clip()
		const onUnit = !!onType() && onType() !== FX_ALONE && !onType().startsWith(FX_ON_MODEL)
		return onUnit && parts().some((each) => each.mark !== undefined) ? 'attack' : ''
	}
	const restart = () => {
		handle = undefined
		const system = fx()
		// everything of the one before gone, what outlives an effect in a game too (its marks on the ground, its children)
		system?.clear()
		const effect = def()
		clock = 0
		setTime(0)
		if (!system || !effect) return
		// a projectile flies at the height of a unit's chest
		const height = isProjectile() ? 1.2 : 0
		// where it is carried round to now, when it is (a trail drawn from the middle otherwise)
		const x = moving() ? Math.cos(round) * FX_ROUND : 0
		const z = moving() ? Math.sin(round) * FX_ROUND : 0
		const onModel = !!onType() && onType() !== FX_ALONE
		const target = onModel ? { on: STAGE_FIGURE, point: point() || undefined } : { at: { x, y: height, z } }
		// the clip played with it, from its start, whose marks the parts that wait for one start by
		const actor = onModel ? stage()?.actor() : undefined
		const played = clipPlayed()
		if (actor && (played || acted)) {
			acted = true
			actor.keep('idle')
			if (!played || !actor.playClip(played)) actor.playClip('idle', { loop: true })
		}
		setMarks(actor?.pendingMarks() ?? {})
		handle = system.play(effect, { ...target, params: params() })
	}

	// another effect: its knobs, from the start; carried round for one that trails or flies. (Every state of the panel
	// is told of as any of them is set: only another effect picked is heard here, not Move turned off, a tab, Loop)
	const pickedNow = createMemo(() => picked())
	// (its knobs before anything reads them: a part's own knobs are worked out of them, so the length and the timeline of
	// an effect read with the knobs of the one before threw, on `shade(p.color)` of a nested effect)
	createComputed(on(pickedNow, () => setParams(mergeParams(def()?.params, {}))))
	createEffect(
		on([pickedNow, stage], () => {
			moving.set(!!def()?.tags?.some((tag) => tag === 'trail' || tag === 'projectile'))
			setParams(mergeParams(def()?.params, {}))
			setPart(undefined)
			setMeasured(undefined)
			restart()
		})
	)
	// played again as what it is made of changes (its parts, how long, how it loops); a knob changed is set on it as it plays
	createEffect(on(made, () => restart(), { defer: true }))
	createEffect(
		on(
			() => def()?.params,
			(own) => {
				const next = mergeParams(own, {})
				setParams(next)
				handle?.set(next)
			},
			{ defer: true }
		)
	)
	createEffect(on([onType, point, clip], () => restart(), { defer: true }))
	createEffect(() => {
		const shown = stage()
		if (!shown) return
		shown.setNight(night())
	})
	createEffect(() => {
		const shown = stage()
		if (shown) shown.timeScale = paused() ? 0 : Number(speed())
	})
	createEffect(() => {
		const shown = stage()
		if (shown) shown.fxAmount = FX_AMOUNTS[quality()]
	})

	/** The model it is played on: a unit type's, or a file's */
	const modelOn = (): ModelDef | undefined => {
		const on = onType()
		if (!on || on === FX_ALONE) return undefined
		if (on.startsWith(FX_ON_MODEL)) {
			const src = on.slice(FX_ON_MODEL.length)
			return { src, scale: 1 }
		}
		return editor.view.units.looks[on]?.model
	}
	const pointsOf = () => Object.keys(modelOn()?.points ?? {})
	/** Why the model the effect is played on did not load, when it did not */
	const [modelFailed, setModelFailed] = createSignal('')
	createEffect(
		on([onType, stage], async () => {
			const shown = stage()
			const model = modelOn()
			if (!shown) return
			shown.setFloor(onType() !== FX_ALONE)
			setModelFailed('')
			setClips([])
			acted = false
			if (model) {
				// a model that does not load plays the effect on nothing, and says why under the picker
				const loaded = await shown.setModel(model).then(
					() => true,
					(error: unknown) => {
						setModelFailed(error instanceof Error ? error.message : String(error))
						return false
					}
				)
				if (!loaded) shown.clearModel()
				else setClips(shown.shown?.character.animations.map((group) => group.name) ?? [])
			} else shown.clearModel()
			restart()
		})
	)

	// the playhead goes by the stage's own clock (slowed and held with it, still while it is not drawn), a few times a
	// second written where it shows; as an effect that loops here ends, it starts again
	createEffect(() => {
		const shown = stage()
		if (!shown) return
		let since = 0
		const stop = shown.onFrame(
			(dt) => {
				clock += dt
				since += dt
				if (since > 1 / 30) {
					since = 0
					setTime(clock)
				}
				if (loop() && handle && !handle.alive && !paused()) restart()
			},
			{ hold: false }
		)
		onCleanup(stop)
	})
	// while it loops and plays, drawn every frame: what ends is started again, which no frame would see otherwise
	createEffect(() => {
		const shown = stage()
		if (!shown || !loop() || paused() || !picked()) return
		onCleanup(shown.hold())
	})

	// carried round a circle while `moving` is on (the model with it, where it is played on one); back in the middle as it goes off
	createEffect(() => {
		const shown = stage()
		if (!shown) return
		if (!moving()) {
			shown.shown?.node.position.set(0, 0, 0)
			return
		}
		const stop = shown.onFrame((dt) => {
			round += (dt * (isProjectile() ? 7 : 2.4)) / FX_ROUND
			const x = Math.cos(round) * FX_ROUND
			const z = Math.sin(round) * FX_ROUND
			const figure = onType() && onType() !== FX_ALONE ? shown.shown : undefined
			if (figure) {
				figure.node.position.set(x, 0, z)
				figure.node.rotation.y = Math.atan2(-Math.sin(round), Math.cos(round))
			} else handle?.move({ at: { x, y: isProjectile() ? 1.2 : 0, z } })
		})
		onCleanup(() => {
			stop()
			shown.shown?.node.position.set(0, 0, 0)
		})
	})

	/**
	 * Scrubbed to a moment: played again from the start and moved on to it at once. `live`, as the playhead is dragged:
	 * a moment after where it is now is only moved on to, from there (not played again from the start each step)
	 */
	const scrub = (to: number, live = false) => {
		const from = clock
		if (live && handle && to >= from) {
			stage()?.fastForward(to - from)
		} else {
			restart()
			stage()?.fastForward(to)
		}
		clock = to
		setTime(to)
	}

	/** Played at each quality for a few seconds: the most particles, systems, and the frame */
	const measure = async () => {
		const shown = stage()
		if (!shown || measuring()) return
		setMeasuring(true)
		const rows: { quality: FxQuality; particles: number; systems: number; frame: number; gpu?: number }[] = []
		// the stage's own frame's time: no timer of the card's for a side view
		const perf = { enabled: true, sample: () => ({ sceneTime: shown.frameMs, gpuTime: undefined as number | undefined }), dispose() {} }
		perf.enabled = true
		const release = shown.hold()
		for (const each of FX_QUALITIES) {
			shown.fxAmount = FX_AMOUNTS[each]
			restart()
			let particles = 0
			let systems = 0
			let frames = 0
			let frameTotal = 0
			let gpu: number | undefined
			const until = performance.now() + 2500
			while (performance.now() < until) {
				await new Promise((done) => setTimeout(done, 100))
				const now = shown.effects().stats()
				particles = Math.max(particles, now.particles)
				systems = Math.max(systems, now.systems)
				const sample = perf.sample()
				if (sample) {
					frames++
					frameTotal += sample.sceneTime
					gpu = sample.gpuTime ?? gpu
				}
			}
			rows.push({ quality: each, particles, systems, frame: frames ? frameTotal / frames : 0, gpu })
		}
		release()
		perf.dispose()
		shown.fxAmount = FX_AMOUNTS[quality()]
		setMeasured(rows)
		setMeasuring(false)
		restart()
	}

	/** A knob changed: played with at once, and written for an effect of the game */
	const setKnob = (path: readonly string[], value: unknown, commit: boolean) => {
		const next = setFxKnob(params(), path, value)
		setParams(next)
		handle?.set(next)
		const key = picked()
		if (!commit || originOf(key) === 'preset') return
		const own = file()[key] ?? {}
		writeEntry(key, { ...own, params: mergeParams(own.params, fxKnob(path, value)) }, `fx:${key}:${path.join('.')}`)
	}

	const ask = (label: string, name: string, then: (name: string) => void) => setAsking({ label, name, then })
	const taken = (name: string) => name in file() || gameNames().includes(name)

	/** Takes a ready-made effect into the game, under a name of its own, as it is tuned now */
	const take = () => {
		const preset = nameOf(picked())
		ask('Take it as', freeName(preset, taken), (name) => {
			const tuned = Object.keys(params()).length ? { params: params() } : {}
			writeEntry(name, { extends: preset, ...tuned })
			picked.set(name)
		})
	}
	/**
	 * A copy of the effect picked, as it plays now, under another name: its parts and fields its own, with the knobs as
	 * they are tuned. Not a link to it (`extends`), which an edit of the first, or its rename, would change
	 */
	const duplicate = () => {
		const name = nameOf(picked())
		ask('Duplicate as', freeName(`${name}-copy`, taken), (copy) => {
			const now = def()
			const fields = Object.fromEntries(
				Object.entries(now ?? {}).filter(
					([key, value]) => !['extends', 'parts', 'params', 'make'].includes(key) && value !== undefined && typeof value !== 'function'
				)
			)
			writeEntry(copy, { ...fields, params: params(), parts: plainParts(parts(), params()) } as FxFileEntry)
			picked.set(copy)
		})
	}
	/** The effects of the file that name another (extend it, or play it as a part), by name: what a rename takes along */
	const namesOf = (entry: FxFileEntry, name: string): boolean =>
		entry.extends === name || JSON.stringify(entry.parts ?? []).includes(`"fx":${JSON.stringify(name)}`)
	/** An effect of the file with another's name changed where it names it */
	const renamedIn = (entry: FxFileEntry, from: string, to: string): FxFileEntry => {
		const swap = (value: unknown): unknown =>
			Array.isArray(value)
				? value.map(swap)
				: value && typeof value === 'object'
					? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, key === 'fx' && each === from ? to : swap(each)]))
					: value
		return { ...entry, ...(entry.extends === from && { extends: to }), ...(entry.parts && { parts: swap(entry.parts) as FxPart[] }) }
	}
	/** A new effect of the game made from a starting point (`FX_TEMPLATES`), under the name asked */
	const fromTemplate = (id: string) => {
		const template = FX_TEMPLATES[id]
		if (!template) return
		ask(`New ${template.label.toLowerCase()} as`, freeName(id, taken), (name) => {
			writeEntry(name, template.made())
			picked.set(name)
		})
	}
	/**
	 * The effect picked with the numbers of its knobs and parts moved by 15 % by `seed` (the one kept, counting up, when
	 * not given): in place where the effect is the file's, a copy under a name asked where it is the code's or a ready-made
	 * one. The same seed over the same effect is always the same variation
	 */
	const vary = (given?: number) => {
		const key = picked()
		if (!key) return
		const used = given ?? seed()
		if (given === undefined) seed.set(used + 1)
		const origin = originOf(key)
		if (origin === 'file' || origin === 'tuned') {
			const own = file()[key] ?? {}
			const base = { ...own, params: { ...own.params, ...params() }, ...(own.parts ? { parts: own.parts } : {}) } as FxFileEntry
			writeEntry(key, varyFx(base, used))
			editor.say(`Varied with seed ${used}`)
			return
		}
		if (!def()) return
		const name = nameOf(key)
		ask('Vary as', freeName(`${name}-vary`, taken), (copy) => {
			const now = def()
			const fields = Object.fromEntries(
				Object.entries(now ?? {}).filter(
					([field, value]) => !['extends', 'parts', 'params', 'make'].includes(field) && value !== undefined && typeof value !== 'function'
				)
			)
			writeEntry(copy, varyFx({ ...fields, params: params(), parts: plainParts(parts(), params()) } as FxFileEntry, used))
			picked.set(copy)
			editor.say(`Varied with seed ${used}`)
		})
	}
	const makeNew = () =>
		ask('New effect', freeName('effect', taken), (name) => {
			writeEntry(name, { loop: true, parts: [FX_PART_KINDS.particles.made()] })
			picked.set(name)
		})
	const rename = () => {
		const name = picked()
		ask('Rename to', name, (to) => {
			if (to === name) return
			const next = { ...file() }
			next[to] = next[name]
			delete next[name]
			// what names it in the file names it by its new name too: extending it, or playing it as a part
			const naming = Object.keys(next).filter((each) => namesOf(next[each], name))
			for (const each of naming) next[each] = renamedIn(next[each], name, to)
			write(next, `Rename the effect ${name} to ${to}`)
			picked.set(to)
			editor.say(
				`${naming.length ? `${naming.length} of fx.json named it: they do by its new name. ` : ''}What names it in code, the units' looks, maps and cinematics still says ${name}`
			)
		})
	}
	const remove = () => {
		const name = picked()
		// one the code has too is shown as the code has it; one of the file alone is gone (asked before it is written)
		const tuned = originOf(name) === 'tuned'
		const naming = Object.keys(file()).filter((each) => each !== name && namesOf(file()[each], name))
		writeEntry(name, undefined)
		if (naming.length && !tuned) editor.say(`${naming.join(', ')} named it: ${naming.length > 1 ? 'they play' : 'it plays'} nothing of it now`)
		if (!tuned) picked.set('')
	}
	const copyAsCode = () => {
		const key = picked()
		const name = nameOf(key)
		const entry: FxFileEntry = originOf(key) === 'file' ? file()[key] : { extends: name, params: params() }
		void navigator.clipboard?.writeText(fxCode(originOf(key) === 'preset' ? name : key, entry))
		editor.say(`${name}, as code, is on the clipboard: a line of the view's fx`)
	}
	/** Its parts, as they play: its own, or those of what it extends */
	const parts = () => def()?.parts ?? []
	/** Whether its parts are the file's to change: an effect of the file's with parts of its own */
	const ownParts = () => {
		const key = picked()
		return originOf(key) !== 'preset' && originOf(key) !== 'code' && !!file()[key]?.parts
	}
	const makePartsOwn = () => {
		const key = picked()
		const own = file()[key] ?? {}
		writeEntry(key, { ...own, parts: plainParts(parts(), params()) })
	}
	const setParts = (next: FxPart[], merge?: string) => {
		const key = picked()
		writeEntry(key, { ...file()[key], parts: next }, merge && `fx:${key}:parts:${merge}`)
	}
	/** A field of a part set; `merge`: one step of the history with the field's sets just before (a key moved by the arrows) */
	const setPartField = (index: number, path: readonly string[], value: unknown, merge?: boolean) => {
		const next = parts().map((each, i) => (i === index ? (setFxKnob(each as FxParams, path, value) as FxPart) : each))
		setParts(next, merge ? `${index}:${path.join('.')}` : undefined)
	}
	/** A copy of a part, put after it and picked: its fields its own (code of it, a function, the same) */
	const duplicatePart = (index: number) => {
		const all = parts()
		if (!all[index]) return
		const copy = <T>(value: T): T =>
			Array.isArray(value)
				? (value.map(copy) as T)
				: value && typeof value === 'object'
					? (Object.fromEntries(Object.entries(value).map(([key, each]) => [key, copy(each)])) as T)
					: value
		setParts([...all.slice(0, index + 1), copy(all[index]), ...all.slice(index + 1)])
		setPart(index + 1)
	}
	/** A part put at another place among them (the order they are drawn and listed in); the one picked stays picked */
	const movePart = (from: number, to: number) => {
		const all = parts()
		if (from === to || !all[from] || to < 0 || to >= all.length) return
		const next = [...all]
		const [moved] = next.splice(from, 1)
		next.splice(to, 0, moved)
		setParts(next)
		const open = part()
		if (open === from) setPart(to)
		else if (open !== undefined && from < open && to >= open) setPart(open - 1)
		else if (open !== undefined && from > open && to <= open) setPart(open + 1)
	}
	/**
	 * When a part starts and how long it lasts (`at`, `for`), as its bar on the timeline is dragged: from the start (no
	 * `at`) for 0, `for` left as it is where it is not said. `merge`: one step with the last (a bar moved by the arrows)
	 */
	const setPartTiming = (index: number, timing: { at?: number; for?: number }, merge?: boolean) => {
		const next = parts().map((each, i) => {
			if (i !== index) return each
			const copy = { ...each } as FxPart & { at?: number; for?: number }
			if (timing.at !== undefined) {
				if (timing.at > 0) copy.at = Math.round(timing.at * 1000) / 1000
				else delete copy.at
			}
			if (timing.for !== undefined) copy.for = Math.max(0.01, Math.round(timing.for * 1000) / 1000)
			return copy as FxPart
		})
		setParts(next, merge ? `${index}:timing` : undefined)
	}
	/**
	 * What goes over a part's time set, taken away where there is no more of it (no `over` left over). `merge`: one step with
	 * the last (a key moved by the arrows)
	 */
	const setPartOver = (index: number, channel: OverChannel, value: FxCurve | Gradient | undefined, merge?: boolean) => {
		const next = parts().map((each, i) => {
			if (i !== index || !('particles' in each)) return each
			const { over, ...rest } = each.particles
			const now: Record<string, unknown> = { ...over, [channel]: value }
			if (value === undefined) delete now[channel]
			return { ...each, particles: Object.keys(now).length ? { ...rest, over: now } : rest } as FxPart
		})
		setParts(next, merge ? `${index}:over.${channel}` : undefined)
	}
	const unsetPartField = (index: number, path: readonly string[]) => {
		const next = parts().map((each, i) => {
			if (i !== index) return each
			const copy = structuredClone(each as unknown as Record<string, unknown>)
			let at = copy
			for (const step of path.slice(0, -1)) at = at[step] as Record<string, unknown>
			delete at[path[path.length - 1]]
			return copy as unknown as FxPart
		})
		setParts(next)
	}

	// what the search finds: the game's, then the ready-made ones, by name, what it is and its words
	const listed = createMemo((): SearchOption[] => {
		const code = codeEffects()
		const own = gameNames().map((name) => {
			const effect = editor.view.fx?.defs?.[name]
			return {
				value: name,
				label: name,
				detail: name in file() ? (name in code ? 'Tuned' : 'File') : 'Game',
				words: [effect?.about ?? '', ...(effect?.tags ?? [])].join(' ')
			}
		})
		const presets = Object.entries(PRESET_FX).map(([name, effect]) => ({
			value: `${FX_PRESET}${name}`,
			label: name,
			detail: 'Ready-made',
			words: [(effect as FxDef).about ?? '', ...((effect as FxDef).tags ?? [])].join(' ')
		}))
		return [...own, ...presets]
	})

	return {
		picked,
		night,
		loop,
		speed,
		quality,
		onType,
		point,
		clip,
		clipPlayed,
		clips,
		marks,
		markNames: () => [...new Set(['hit', ...Object.keys(marks())])],
		tab,
		moving,
		file,
		stage,
		setStage,
		params,
		time,
		paused,
		setPaused,
		stats,
		setStats,
		measured,
		measuring,
		part,
		setPart,
		asking,
		setAsking,
		readsFile,
		codeEffects,
		gameNames,
		originOf,
		nameOf,
		fx,
		def,
		resolve,
		isProjectile,
		length,
		span,
		restart,
		modelOn,
		pointsOf,
		modelFailed,
		scrub,
		measure,
		setKnob,
		take,
		duplicate,
		fromTemplate,
		vary,
		seed,
		makeNew,
		rename,
		remove,
		copyAsCode,
		parts,
		ownParts,
		makePartsOwn,
		setParts,
		setPartField,
		setPartTiming,
		setPartOver,
		overChannel,
		setOverChannel,
		overKey,
		setOverKey,
		duplicatePart,
		movePart,
		unsetPartField,
		listed,
		writeEntry
	}
}

/**
 * The Effects panel's model (`createFxModel`)
 *
 * @beta
 */
export type FxModel = ReturnType<typeof createFxModel>
