import { createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js'
import type { FloatsFile } from '@v12-engine/client'
import { EaseRegistry, FLOATS_FILE, laidFile, plainFloat } from '@v12-engine/client/common'
import type { FloatRule, FloatSet } from '@v12-engine/client'
import { PRESET_FLOATS } from '@v12-engine/client/common'
import type { FloatDef } from '@v12-engine/client'
import type { EditorClient } from '#editor/editor/EditorClient'
import { copyFloat, getAt, setAt } from '#editor/editor/floatDefs'
import type { FloatPreview } from '#editor/editor/floatPreview'
import { FLOAT_SAMPLES } from '#editor/editor/stageValues'
import { HUD_PREVIEW_KNOBS } from '#editor/editor/stageValues'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelApis, EditorPanelProps } from '#editor/editor/panels'

/*
 * The model of the Words panel (design review D18; indicators-plan F5): the game's kinds of floating words (the code's
 * and its floats.json's, one added from the ready-made set or a game event's), where each comes from, the picked one's
 * def as it is drawn, made its own in floats.json and changed there as steps of the history. A unit type's model on a
 * stage handed to it, the words floated over it as the game floats its events. No JSX: the panel (`FloatsPanel`) draws
 * it
 */

/**
 * The ready-made kinds of floating words, in the order the Words panel lists them
 *
 * @internal
 */
export const PRESET_KINDS = Object.keys(PRESET_FLOATS)

/** What a kind is said as in the list: the client's kinds in words, a game's by its id */
const KIND_WORDS: Record<string, string> = {
	damage: 'Damage dealt',
	damageTaken: 'Damage taken',
	crit: 'Critical strike',
	heal: 'Healing',
	miss: 'Miss',
	xp: 'Experience',
	mana: 'Mana',
	bounty: 'Bounty',
	levelUp: 'Level up',
	buff: 'Buff put on',
	deny: 'Deny',
	resource: "A game's pool",
	sleep: 'Snore'
}

/**
 * What a kind of floating words is said as: the client's kinds in words, a game's by its id
 *
 * @internal
 */
export const floatKindName = (kind: string) => KIND_WORDS[kind] ?? kind

/**
 * Where a kind's def comes from
 *
 * @internal
 */
export type FloatOrigin = 'file' | 'tuned' | 'code' | 'off' | 'none'

/**
 * What each origin of a kind is called beside it
 *
 * @internal
 */
export const FLOAT_ORIGIN_WORDS: Record<FloatOrigin, string> = {
	file: 'floats.json',
	tuned: 'floats.json, over the code’s',
	code: "the game's code",
	off: 'floats nothing (floats.json)',
	none: 'floats nothing'
}

/**
 * The game's `floats.json` as the panel reads and writes it: as it is (and as it changes on disk), and written as a step
 * of the history
 *
 * @internal
 */
export interface FloatsPanelFile {
	/** The file as it is now */
	file: () => FloatsFile
	/** The file written as a step of the history called `name`; steps of one `merge` after another are one step */
	write(next: FloatsFile, name: string, merge?: string): void
}

/**
 * What the Words panel's model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type FloatsModelHost = Pick<EditorClient, 'changes' | 'registry' | 'say' | 'view'>

/**
 * The Words panel's model
 *
 * @internal
 */
export function createFloatsModel(editor: FloatsModelHost, panel: EditorPanelProps['panel'], floatsFile: FloatsPanelFile) {
	const { file, write } = floatsFile
	/** The editor, read again as the game's files or its data change */
	const client = () => (editor.changes.of('files', 'data'), editor)
	const picked = panel.state('picked', 'damage')
	const onType = panel.state('on', '')
	const distance = panel.state('distance', 9)
	const plateShown = panel.state('plate', true)
	const tab = panel.state<'look' | 'motion' | 'life' | 'merge'>('tab', 'look')
	const [amount, setAmount] = createSignal<number>()
	const [stage, setStage] = createSignal<ModelStage>()
	const [preview, setPreview] = createSignal<FloatPreview>()
	const [stats, setStats] = createSignal({ stage: 0, words: 0, up: 0 })
	const [said, setSaid] = createSignal('')
	const [newKind, setNewKind] = createSignal('')

	/** A kind's entry in the file: a def, null for nothing, undefined to take it out (the code's again) */
	const writeEntry = (kind: string, entry: FloatDef | null | undefined, name: string, merge?: string) => {
		const next: FloatsFile = { ...file() }
		if (entry === undefined) delete next[kind]
		else next[kind] = entry
		write(next, name, merge)
	}

	// what the panel offers the others: a kind shown (`editor.panels.api('floats')`), and the search's entries
	const reveal = (kind: string) => {
		if (!kindsListed().some((each) => each.id === kind) && kind in PRESET_FLOATS)
			writeEntry(kind, plainFloat(PRESET_FLOATS[kind as keyof typeof PRESET_FLOATS]).def, `Float ${floatKindName(kind)}`)
		picked.set(kind)
	}
	panel.provide({ reveal } satisfies EditorPanelApis['floats'])
	panel.onReveal((id) => id.startsWith('floats:') && reveal(id.slice('floats:'.length)))

	const view = () => {
		client()
		return editor.view
	}
	/** Whether the game's view lays its `floats.json` (`layFiles`): what is written here floats in its games then */
	const readsFile = () => !!laidFile(view(), FLOATS_FILE)?.read
	/** What the code says each kind floats */
	const code = (): FloatSet => laidFile(view(), FLOATS_FILE)?.code.hud?.floats ?? view().hud?.floats ?? {}
	const codeOf = (kind: string): FloatRule | null | undefined => code()[kind]
	const inFile = (kind: string) => kind in file()
	const ruleOf = (kind: string): FloatRule | null | undefined => (inFile(kind) ? file()[kind] : codeOf(kind))
	/** Where a kind's def comes from (`FloatOrigin`) */
	const originOf = (kind: string): FloatOrigin =>
		inFile(kind) ? (file()[kind] === null ? 'off' : codeOf(kind) ? 'tuned' : 'file') : codeOf(kind) ? 'code' : 'none'

	/** The kinds the game floats: the code's and the file's, the client's first in their order */
	const kindsListed = createMemo(() => {
		const kinds = new Set([...Object.keys(code()), ...Object.keys(file())])
		const order = (kind: string) => (PRESET_KINDS.includes(kind) ? PRESET_KINDS.indexOf(kind) : PRESET_KINDS.length)
		return [...kinds]
			.sort((a, b) => order(a) - order(b) || a.localeCompare(b))
			.map((kind) => ({ id: kind, name: floatKindName(kind), words: `${kind} ${floatKindName(kind)}` }))
	})
	/** The ready-made kinds the game does not float yet */
	const addable = createMemo(() =>
		PRESET_KINDS.filter((kind) => !kindsListed().some((each) => each.id === kind)).map((kind) => ({
			value: kind,
			label: floatKindName(kind),
			words: kind
		}))
	)

	/** The picked kind's def as it is now: none where it is worked out in code for each float, or floats nothing */
	const shownRule = createMemo(() => ruleOf(picked()))
	const shownDef = createMemo((): FloatDef | undefined => {
		const rule = shownRule()
		return rule && typeof rule !== 'function' ? rule : undefined
	})
	/** Whether the picked kind's def is the file's, to change */
	const editable = () => !!file()[picked()]
	/** What made data loses: what is worked out in code */
	const dropped = createMemo(() => {
		const def = shownDef()
		return def ? plainFloat(def).dropped : []
	})

	/** What a kind made its own starts as: its def as data (a function's, as it gives for a sample), else the ready-made one */
	const ownable = (): FloatDef => {
		const rule = shownRule()
		const kind = picked()
		if (rule && typeof rule === 'function') {
			try {
				const def = rule({ kind, amount: FLOAT_SAMPLES[kind] ?? 10 })
				if (def) return plainFloat(def).def
			} catch {
				// worked out in code from more than a sample tells it: started anew
			}
		}
		if (rule) return plainFloat(rule as FloatDef).def
		return kind in PRESET_FLOATS ? plainFloat(PRESET_FLOATS[kind as keyof typeof PRESET_FLOATS]).def : {}
	}
	/** The picked kind made its own in floats.json, from what it floats now */
	const makeOwn = () => writeEntry(picked(), ownable(), `Make the ${floatKindName(picked())} words their own`)
	/** The picked kind as the code's again: what floats.json says of it taken out */
	const asCode = () => writeEntry(picked(), undefined, `The ${floatKindName(picked())} words as the code's`)
	/** The picked kind floats again, from the ready-made words or its number */
	const floatIt = () => writeEntry(picked(), ownable(), `Float ${floatKindName(picked())}`)
	/** Nothing floats for the picked kind (null in floats.json) */
	const floatNothing = () => writeEntry(picked(), null, `Float nothing for ${floatKindName(picked())}`)
	/** The picked kind's words, as data, on the clipboard */
	const copyAsJson = () => {
		const shown = shownDef()
		void navigator.clipboard?.writeText(JSON.stringify(shown ? plainFloat(shown).def : null, null, '\t'))
		editor.say('The words, as data, are on the clipboard')
	}
	/** A change to the kind's def in the file: made its own first, where nothing it has is lost by that */
	const edit = (change: (def: FloatDef) => void, name: string, merge?: string) => {
		const kind = picked()
		let base = file()[kind] ?? undefined
		if (!base) {
			if (typeof shownRule() === 'function' || dropped().length) {
				editor.say('Part of these words is worked out in code: make them their own in floats.json first (what is code is left out)')
				return
			}
			base = ownable()
		}
		const next = copyFloat(base)
		change(next)
		writeEntry(kind, next, `${name} (${floatKindName(kind)})`, merge && `floats:${kind}:${merge}`)
	}
	/** A field of the def by its path; a number dragged merged into one step */
	const setField = (path: string, value: unknown, merge = true) => edit((def) => setAt(def, path, value), `Set ${path}`, merge ? path : undefined)
	/** A field of the picked kind's def as it is now, by its path */
	const field = (path: string) => getAt(shownDef() ?? {}, path)

	/** A kind added, by its id (a game event's, or `resource.<pool>`): the ready-made one's def, or nothing set; picked */
	const addKind = (kind: string) => {
		const id = kind.trim()
		if (!id) return
		if (!/^[A-Za-z0-9_][\w.:-]*$/.test(id)) {
			editor.say(`"${id}" is not a kind: a game event's id, or resource.<pool>`)
			return
		}
		const def = id in PRESET_FLOATS ? plainFloat(PRESET_FLOATS[id as keyof typeof PRESET_FLOATS]).def : {}
		writeEntry(id, def, `Float ${floatKindName(id)}`)
		picked.set(id)
		setNewKind('')
	}

	// ---- the stage, its model, the words over it

	const unitTypes = createMemo(
		() => {
			client()
			const looks = editor.view.units.looks
			return editor.registry.units.all().filter((unit) => looks[unit.id])
		},
		undefined,
		{ equals: (a, b) => a.length === b.length && a.every((unit, i) => unit === b[i]) }
	)
	/** The type the words float over: the one asked for, or the first with a model */
	const shownType = createMemo(() => {
		const asked = onType()
		if (asked && editor.registry.units.has(asked)) return asked
		return unitTypes().find((unit) => view().units.looks[unit.id]?.model)?.id ?? unitTypes()[0]?.id ?? ''
	})
	/** The eases a motion may name: the client's own and the game's (`GameView.cinematics.eases`) */
	const eases = createMemo(() => {
		const out = new EaseRegistry()
		for (const [name, ease] of Object.entries(view().cinematics?.eases ?? {})) out.add(name, ease)
		return out
	})

	/** Drawn every frame while words are up, and a moment after a change */
	let holding: (() => void) | undefined
	let letGo: ReturnType<typeof setTimeout> | undefined
	const drawAWhile = (ms = 1500) => {
		const shown = stage()
		if (!shown) return
		if (!holding) holding = shown.hold()
		clearTimeout(letGo)
		letGo = setTimeout(function release() {
			// (still words up: held on until they are gone)
			if (preview()?.busy) {
				letGo = setTimeout(release, 250)
				return
			}
			holding?.()
			holding = undefined
		}, ms)
	}
	onCleanup(() => {
		clearTimeout(letGo)
		holding?.()
	})
	/** The stage, and the words' layer over it, once made */
	const attach = (made: ModelStage, shown: FloatPreview) => {
		setStage(made)
		setPreview(shown)
	}
	// the type's model on the stage, the camera at its height
	const [modelFailed, setModelFailed] = createSignal('')
	createEffect(
		on([shownType, stage], async ([type, shown]) => {
			if (!shown) return
			const visual = editor.view.units.looks[type]
			setModelFailed('')
			if (visual?.model) {
				const loaded = await shown.setModel(visual.model).then(
					() => true,
					(error: unknown) => {
						setModelFailed(error instanceof Error ? error.message : String(error))
						return false
					}
				)
				if (!loaded) shown.clearModel()
			} else shown.clearModel()
			shown.camera.target.y = (visual?.height ?? 1.6) * 0.6
			shown.seeFrom(distance())
			drawAWhile()
		})
	)
	createEffect(() => {
		const shown = stage()
		const far = distance()
		if (shown && Math.abs(shown.camera.radius - far) >= 0.5) shown.seeFrom(far)
	})
	// the stand-in, its plate as the game has it (a hero's level, hurt a little)
	createEffect(() => {
		const shown = preview()
		if (!shown) return
		const type = shownType()
		const visual = view().units.looks[type]
		shown.show(type, visual?.unitHud ?? view().units.hud?.def, { ...HUD_PREVIEW_KNOBS, selected: true })
		plateShown()
		drawAWhile()
	})
	// what each kind floats, as it is now (the file laid over the code)
	createEffect(() => {
		client()
		preview()?.take(editor.view.hud?.floats ?? {})
	})

	/** A kind floated over the stand-in, as the game floats its event, with the amount asked or the kind's sample */
	const fire = (kind: string) => {
		const shown = preview()
		if (!shown) return
		setSaid('')
		const words = shown.fire(kind, { amount: amount() })
		if (words === undefined) setSaid(`${floatKindName(kind)}: nothing floats for it`)
		drawAWhile(300)
	}
	/** Ten of a kind a tenth of a second apart: one number counting up where it merges */
	let burst: ReturnType<typeof setInterval> | undefined
	const fireFast = (kind: string, times = 10) => {
		clearInterval(burst)
		let left = times
		fire(kind)
		burst = setInterval(() => {
			if (--left <= 0) return clearInterval(burst)
			fire(kind)
		}, 100)
	}
	onCleanup(() => clearInterval(burst))

	return {
		picked,
		onType,
		distance,
		plateShown,
		tab,
		amount,
		setAmount,
		said,
		setSaid,
		newKind,
		setNewKind,
		readsFile,
		codeOf,
		inFile,
		originOf,
		kindsListed,
		addable,
		shownRule,
		shownDef,
		editable,
		dropped,
		makeOwn,
		asCode,
		floatIt,
		floatNothing,
		copyAsJson,
		edit,
		setField,
		field,
		addKind,
		unitTypes,
		shownType,
		eases,
		stage,
		preview,
		attach,
		stats,
		setStats,
		modelFailed,
		fire,
		fireFast
	}
}

/**
 * The Words panel's model (`createFloatsModel`)
 *
 * @internal
 */
export type FloatsModel = ReturnType<typeof createFloatsModel>
