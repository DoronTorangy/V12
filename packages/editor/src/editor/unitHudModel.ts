import { createEffect, createMemo, createSignal, on, onCleanup, untrack } from 'solid-js'
import type { UnitHudPlate, UnitHudDef, UnitHudSource } from '@v12-engine/client'
import type { HudFile, HudFileEntry } from '@v12-engine/client'
import { HUD_FILE, laidFile, plainHud } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { HudPreview } from '#editor/editor/hudPreview'
import { HUD_PREVIEW_KNOBS, type HudPreviewKnobs } from '#editor/editor/stageValues'
import type { ModelStage } from '#editor/editor/ModelStage'
import type { EditorPanelApis, EditorPanelProps } from '#editor/editor/panels'
import {
	addPlate,
	addWidget,
	branchIds,
	copyDef,
	moveWidget,
	NEW_WIDGETS,
	type PlateKey,
	plateLabel,
	plateOf,
	platesOf,
	removePlate,
	removeWidget,
	setIn,
	setPlateField,
	setWidgetField,
	widgetAt,
	widgetTree
} from '#editor/editor/unitHudPlates'

/*
 * The model of the Unit HUD panel (design review D18; indicators-plan U5): a unit type picked (or the default of every
 * unit), where its HUD comes from (hud.json, the game's code, the default's, the client's own plate) and the HUD as it
 * is drawn; made the type's own in hud.json, changed there as steps of the history; its plates and the widgets of the
 * one picked, as a tree, added, taken away, moved and set; the def's rules. Its model on a stage handed to it, the HUD
 * drawn over it for a stand-in whose state is knobs. No JSX: the panel (`UnitHudPanel`) draws it
 */

/**
 * What the default of every unit is picked as in the Unit HUD panel, beside the unit types
 *
 * @internal
 */
export const HUD_DEFAULT = '*'

/**
 * Where a unit's HUD comes from, for what the panel lets be done with it
 *
 * @internal
 */
export type HudOrigin = 'file' | 'tuned' | 'code' | 'game' | 'client'

/**
 * What each origin of a HUD is called beside it
 *
 * @internal
 */
export const HUD_ORIGIN_WORDS: Record<HudOrigin, string> = {
	file: 'hud.json',
	tuned: 'code, over it in hud.json',
	code: "the game's code",
	game: 'the default of every unit',
	client: "the client's own plate"
}

/** A def of a unit's HUD: a plain plate as a def of one plate */
const asDef = (hud: UnitHudDef | UnitHudPlate): UnitHudDef => ('items' in hud ? { plates: hud } : hud)

/**
 * The game's `hud.json` as the panel reads and writes it: as it is (and as it changes on disk), and written as a step
 * of the history
 *
 * @internal
 */
export interface HudPanelFile {
	/** The file as it is now */
	file: () => HudFile
	/** The file written as a step of the history called `name`; steps of one `merge` after another are one step */
	write(next: HudFile, name: string, merge?: string): void
}

/**
 * What the Unit HUD panel's model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type UnitHudModelHost = Pick<EditorClient, 'changes' | 'registry' | 'say' | 'view'>

/**
 * The Unit HUD panel's model
 *
 * @internal
 */
export function createUnitHudModel(editor: UnitHudModelHost, panel: EditorPanelProps['panel'], hudFile: HudPanelFile) {
	const { file, write } = hudFile
	/** The editor, read again as the game's files or its data change */
	const client = () => (editor.changes.of('files', 'data'), editor)
	const picked = panel.state('picked', HUD_DEFAULT)
	/** The type the default is looked at on: any unit type with a model */
	const onType = panel.state('on', '')
	const knobs = panel.state<HudPreviewKnobs>('knobs', HUD_PREVIEW_KNOBS)
	const distance = panel.state('distance', 14)
	const tab = panel.state<'widgets' | 'rules'>('tab', 'widgets')
	const [plateKey, setPlateKey] = createSignal<PlateKey>(0)
	const [path, setPath] = createSignal('')
	const [stage, setStage] = createSignal<ModelStage>()
	const [preview, setPreview] = createSignal<HudPreview>()
	const [stats, setStats] = createSignal({ stage: 0, plate: 0, ops: 0 })

	/** A target's entry in the file: the default's, or a type's; none to take it away */
	const writeEntry = (target: string, entry: HudFileEntry | undefined, name: string, merge?: string) => {
		const next: HudFile = { ...file(), types: { ...file().types } }
		if (target === HUD_DEFAULT) {
			if (entry) next.default = entry
			else delete next.default
		} else if (entry) next.types![target] = entry
		else delete next.types![target]
		if (!Object.keys(next.types!).length) delete next.types
		write(next, name, merge)
	}

	// what the panel offers the others: a unit type's HUD shown (`editor.panels.api('unitHud')`), and the search's entries
	const reveal = (type: string) => {
		picked.set(type === HUD_DEFAULT || editor.registry.units.has(type) ? type : HUD_DEFAULT)
		setPlateKey(0)
		setPath('')
	}
	panel.provide({ reveal } satisfies EditorPanelApis['unitHud'])
	panel.onReveal((id) => id.startsWith('unitHud:') && reveal(id.slice('unitHud:'.length)))

	const view = () => {
		client()
		return editor.view
	}
	/** Whether the game's view lays its `hud.json` (`layFiles`): what is written here is drawn in its games then */
	const readsFile = () => !!laidFile(view(), HUD_FILE)?.read
	/** What the code says: the game's HUD, a type's (or its plain plate) */
	const codeOf = (target: string): UnitHudSource | undefined => {
		const laid = laidFile(view(), HUD_FILE)
		if (target === HUD_DEFAULT) return laid ? laid.code.units?.hud?.def : view().units.hud?.def
		const visual = view().units.looks[target]
		return laid ? laid.code.units?.looks?.[target]?.unitHud : visual?.unitHud
	}
	/** What the file says of a target */
	const fileOf = (target: string): HudFileEntry | undefined => (target === HUD_DEFAULT ? file().default : file().types?.[target])
	const effectiveOf = (target: string): UnitHudSource | undefined =>
		fileOf(target) ?? codeOf(target) ?? (target === HUD_DEFAULT ? undefined : effectiveOf(HUD_DEFAULT))
	/** Where a target's HUD comes from (`HudOrigin`) */
	const originOf = (target: string): HudOrigin =>
		fileOf(target)
			? codeOf(target)
				? 'tuned'
				: 'file'
			: codeOf(target)
				? 'code'
				: target !== HUD_DEFAULT && effectiveOf(HUD_DEFAULT)
					? 'game'
					: 'client'

	/** The unit types with a look, for the list */
	const types = createMemo(
		() => {
			client()
			const looks = editor.view.units.looks
			return editor.registry.units.all().filter((unit) => looks[unit.id])
		},
		undefined,
		{ equals: (a, b) => a.length === b.length && a.every((unit, i) => unit === b[i]) }
	)
	/** The list's lines: the default, then each type with a look */
	const listed = createMemo(() => [
		{ id: HUD_DEFAULT, name: 'Every unit (the default)', words: 'default game all' },
		...types().map((unit) => ({ id: unit.id, name: unit.name, words: `${unit.id} ${unit.kind ?? ''} ${unit.hero ? 'hero' : ''}` }))
	])
	/** The type the HUD is looked at on: the one picked, or for the default the one asked for (the first with a model) */
	const shownType = createMemo(() => {
		if (picked() !== HUD_DEFAULT) return picked()
		const asked = onType()
		if (asked && editor.registry.units.has(asked)) return asked
		return types().find((unit) => view().units.looks[unit.id]?.model)?.id ?? types()[0]?.id ?? ''
	})

	/** The HUD as it is drawn: the file's, the code's, the default's, or none (the client's own plate) */
	const shownHud = createMemo(() => effectiveOf(picked()))
	/** It as a def the panel shows the plates of: none where it is the client's own or worked out in code */
	const shownDef = createMemo((): UnitHudDef | undefined => {
		const hud = shownHud()
		return hud && typeof hud !== 'function' ? asDef(hud) : undefined
	})
	/** Whether the target's HUD is the file's, to change */
	const editable = () => !!fileOf(picked())
	/** What made data loses: what is worked out in code */
	const dropped = createMemo(() => {
		const def = shownDef()
		return def ? plainHud(def).dropped : []
	})
	const nameOf = (target: string) =>
		target === HUD_DEFAULT ? 'every unit' : editor.registry.units.has(target) ? editor.registry.unit(target).name : target

	/** What a HUD made the target's own starts as: what it draws now, as data */
	const ownable = (): UnitHudDef | undefined => {
		const hud = shownHud()
		if (hud === undefined) {
			const unit = editor.registry.units.has(shownType()) ? editor.registry.unit(shownType()) : undefined
			const hero = !!unit?.hero
			return {
				plates: {
					show: hero ? 'always' : 'hurt',
					items: [...(hero ? [{ text: unit!.name, size: 12, color: 'owner' as const }] : []), { bar: 'health' }]
				}
			}
		}
		if (typeof hud === 'function') {
			const resolved = preview()?.resolved()
			return resolved ? plainHud(resolved).def : undefined
		}
		return plainHud(asDef(hud)).def
	}
	/** Made the target's own in hud.json, from what it draws now (what is code left out) */
	const makeOwn = () => {
		const def = ownable()
		if (def) writeEntry(picked(), def, `Make the HUD of ${nameOf(picked())} its own`)
	}
	/** The target's HUD as the code's (or the default's, or the client's own) again: what hud.json says of it taken away */
	const asCode = () => writeEntry(picked(), undefined, `The HUD of ${nameOf(picked())} as the code's`)
	/** A change to the target's HUD in the file: made its own first, where nothing it has is lost by that */
	const edit = (change: (def: UnitHudDef) => void, name: string, merge?: string) => {
		const target = picked()
		let base = fileOf(target)
		if (!base) {
			if (typeof shownHud() === 'function' || dropped().length) {
				editor.say('Part of this HUD is worked out in code: make it its own in hud.json first (what is code is left out)')
				return
			}
			base = ownable()
			if (!base) return
		}
		const next = copyDef(base)
		change(next)
		writeEntry(target, next, `${name} (${nameOf(target)})`, merge && `hud:${target}:${merge}`)
	}
	/** The HUD shown, as data, on the clipboard */
	const copyAsJson = () => {
		const def = shownDef()
		void navigator.clipboard?.writeText(JSON.stringify(def ? plainHud(def).def : null, null, '\t'))
		editor.say('The HUD, as data, is on the clipboard')
	}

	// another unit: its first plate, nothing picked in it
	// (a panel's state is read again as any of it changes: another unit only where it is another)
	let pickedBefore = picked()
	createEffect(() => {
		const now = picked()
		if (now === pickedBefore) return
		pickedBefore = now
		setPlateKey(0)
		setPath('')
	})
	// a plate that is no more (taken away, undone): the first
	createEffect(() => {
		const def = shownDef()
		const key = untrack(plateKey)
		if (!def || !plateOf(def, key)) setPlateKey(0)
	})
	/** The plate picked of the HUD shown */
	const plate = () => {
		const def = shownDef()
		return def ? plateOf(def, plateKey()) : undefined
	}
	/** Another plate picked, nothing picked in it */
	const pickPlate = (key: PlateKey) => {
		setPlateKey(key)
		setPath('')
	}
	/** The plate's widgets as a tree */
	const tree = createMemo(() => widgetTree(plate()?.items ?? []))
	// every branch open, a frame after the tree is there (one open as it is made is drawn shut, in a panel just opened)
	const [expanded, setExpanded] = createSignal<string[]>([])
	createEffect(on(tree, (nodes) => void requestAnimationFrame(() => setExpanded(branchIds(nodes)))))
	/** The widget picked in the plate */
	const widget = () => {
		const items = plate()?.items
		return items && path() ? widgetAt(items, path()) : undefined
	}
	/** The plates to pick from: each, and the far one */
	const plateOptions = createMemo(() => {
		const def = shownDef()
		if (!def) return []
		const keys: PlateKey[] = [...platesOf(def).map((_, i) => i), ...(def.far ? (['far'] as const) : [])]
		return keys.map((key) => ({ value: String(key), label: plateLabel(def, key) }))
	})

	// ---- the stage, its model, and the plate drawn over it

	/** Drawn every frame a moment after a change: what fades, drains or follows its value moves on */
	let holding: (() => void) | undefined
	let letGo: ReturnType<typeof setTimeout> | undefined
	const drawAWhile = () => {
		const shown = stage()
		if (!shown) return
		if (!holding) holding = shown.hold()
		clearTimeout(letGo)
		letGo = setTimeout(() => {
			holding?.()
			holding = undefined
		}, 1500)
	}
	onCleanup(() => {
		clearTimeout(letGo)
		holding?.()
	})
	/** The stage, and the HUD's layer over it, once made */
	const attach = (made: ModelStage, shown: HudPreview) => {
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
	// the stand-in as the knobs say, with the HUD as it is now
	createEffect(() => {
		const shown = preview()
		if (!shown) return
		shown.show(shownType(), shownHud(), knobs())
		drawAWhile()
		stage()?.invalidate()
	})
	const setKnob = <K extends keyof HudPreviewKnobs>(key: K, value: HudPreviewKnobs[K]) => knobs.set({ ...knobs(), [key]: value })
	/** The game's buffs, for the stand-in to have */
	const buffs = createMemo(() => {
		client()
		return editor.registry.buffs.all().map((buff) => ({ value: buff.id, label: buff.name ?? buff.id, words: buff.id }))
	})

	// ---- changes to the plates and widgets

	/** A widget of a kind added: into the one picked where it holds others, else after it; at the end with none */
	const addKind = (kind: string) =>
		edit((def) => {
			const at = addWidget(def, plateKey(), NEW_WIDGETS[kind].made(), path() || undefined)
			if (at) queueMicrotask(() => setPath(at))
		}, `Add a ${NEW_WIDGETS[kind].label.toLowerCase()}`)
	const removePicked = () => {
		const at = path()
		if (!at) return
		edit((def) => removeWidget(def, plateKey(), at), 'Take a widget away')
		setPath('')
	}
	const move = (by: -1 | 1) => {
		const at = path()
		if (!at) return
		let to = at
		edit((def) => (to = moveWidget(def, plateKey(), at, by)), 'Move a widget')
		setPath(to)
	}
	/** A field of the widget picked; one dragged (not committed) merged into one step */
	const setField = (key: string, value: unknown, commit = true) =>
		edit((def) => setWidgetField(def, plateKey(), path(), key, value), `Set ${key}`, commit ? undefined : `${plateKey()}:${path()}:${key}`)
	const setPlate = (key: string, value: unknown) => edit((def) => setPlateField(def, plateKey(), key, value), `Set the plate's ${key}`)
	const setRule = (key: keyof UnitHudDef, value: unknown) =>
		edit((def) => setIn(def as unknown as Record<string, unknown>, key, value), `Set ${key}`, `rule:${key}`)
	/** Another plate, first, picked */
	const newPlate = () => edit((def) => setPlateKey(addPlate(def, plateKey())), 'Add a plate')
	/** A plate past within cells (a thin bar), picked */
	const newFarPlate = () =>
		edit((def) => {
			def.far = { items: [{ bar: 'health', width: 24, height: 3 }] }
			def.within ??= 30
			queueMicrotask(() => setPlateKey('far'))
		}, 'Add a far plate')
	/** The plate picked taken away, the first picked */
	const removePlatePicked = () => {
		const key = plateKey()
		edit((def) => removePlate(def, key), 'Take a plate away')
		setPlateKey(0)
	}

	return {
		picked,
		onType,
		knobs,
		setKnob,
		distance,
		tab,
		readsFile,
		codeOf,
		fileOf,
		originOf,
		types,
		listed,
		shownType,
		shownHud,
		shownDef,
		editable,
		dropped,
		nameOf,
		makeOwn,
		asCode,
		edit,
		copyAsJson,
		plateKey,
		pickPlate,
		plate,
		plateOptions,
		path,
		setPath,
		tree,
		expanded,
		setExpanded,
		widget,
		stage,
		attach,
		stats,
		setStats,
		modelFailed,
		buffs,
		addKind,
		removePicked,
		move,
		setField,
		setPlate,
		setRule,
		newPlate,
		newFarPlate,
		removePlatePicked
	}
}

/**
 * The Unit HUD panel's model (`createUnitHudModel`)
 *
 * @internal
 */
export type UnitHudModel = ReturnType<typeof createUnitHudModel>
