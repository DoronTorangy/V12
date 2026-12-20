import { createMemo, createSignal } from 'solid-js'
import type { PingDef } from '@v12-engine/client'
import { PRESET_PINGS } from '@v12-engine/client/common'
import type { PingWheelLook } from '@v12-engine/client'
import type { PingsFile, PingsFileEntry, PingsFileWheel } from '@v12-engine/client'
import { laidFile, PINGS_FILE, plainPing } from '@v12-engine/client/common'
import { pingKinds } from '@v12-engine/engine'
import type { EditorClient } from '#editor/editor/EditorClient'

/*
 * The model of the Look panel's Pings fold (design review D18; indicators-plan P5): the kinds of ping the game has
 * (`GameView.pings.kinds`), where each comes from, the one shown and its def as the fields change it; kinds added from
 * the ready-made ones or of the game's own, taken away, put back, put in order; the wheel's look; a kind pinged where
 * the camera looks. Written to the game's `pings.json` (`PINGS_FILE`) as steps of the history. No JSX: the fold
 * (`PingsSection`) draws it
 */

/**
 * Where a kind of ping comes from: the code's as it is, the code's changed in the file, the file's own, or the code's
 * taken away
 *
 * @internal
 */
export type PingOrigin = 'code' | 'tuned' | 'file' | 'off'

/**
 * What each origin of a kind is called beside it
 *
 * @internal
 */
export const PING_ORIGIN_WORDS: Record<PingOrigin, string> = { code: 'code', tuned: 'tuned', file: 'pings.json', off: 'taken away' }

/**
 * The game's `pings.json` as the fold reads and writes it: as it is (and as it changes on disk), and written as a step
 * of the history
 *
 * @internal
 */
export interface PingsPanelFile {
	/** The file as it is now */
	file: () => PingsFile
	/** The file written as a step of the history called `name`; steps of one `merge` after another are one step */
	write(next: PingsFile, name: string, merge?: string): void
}

/**
 * What the Pings fold's model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type PingsModelHost = Pick<EditorClient, 'assets' | 'changes' | 'pingHere' | 'playing' | 'registry' | 'say' | 'view'>

/**
 * The Pings fold's model: what it shows of the game's pings and what it writes into `pings.json`
 *
 * @internal
 */
export function createPingsModel(editor: PingsModelHost, pingsFile: PingsPanelFile) {
	const { file, write } = pingsFile
	const [picked, setPicked] = createSignal<string>()
	const [newKind, setNewKind] = createSignal('')
	/** A kind's entry in the file: a def, null to take the code's away, undefined for the code's again */
	const writeEntry = (kind: string, entry: PingsFileEntry | null | undefined, name: string, merge?: string, order = file().order) => {
		const kinds = { ...file().kinds }
		if (entry === undefined) delete kinds[kind]
		else kinds[kind] = entry
		const next: PingsFile = { ...file(), kinds }
		if (!Object.keys(kinds).length) delete next.kinds
		if (order?.length) next.order = order
		else delete next.order
		write(next, name, merge)
	}

	/** The game's view, read again as a game is played here or the map changes */
	const view = () => {
		editor.changes.of('play', 'map')
		return editor.view
	}
	/** Whether a game is played here: a ping is sent then, looked at on the scene otherwise */
	const playing = () => {
		editor.changes.of('play', 'map')
		return editor.playing()
	}
	/** Whether the game's view lays its `pings.json` (`layFiles`): what is written here is in its games then */
	const readsFile = () => !!laidFile(view(), PINGS_FILE)?.read
	/** What the code says */
	const code = (): readonly PingDef[] => laidFile(view(), PINGS_FILE)?.code.pings?.kinds ?? view().pings?.kinds ?? []
	const codeOf = (kind: string) => code().find((def) => def.id === kind)
	const inFile = (kind: string) => !!file().kinds && kind in file().kinds!
	/** Where a kind comes from (`PingOrigin`) */
	const originOf = (kind: string): PingOrigin => (inFile(kind) ? (file().kinds![kind] === null ? 'off' : codeOf(kind) ? 'tuned' : 'file') : 'code')
	/** The kinds as the game has them now, in order; then the code's taken away */
	const listed = createMemo(() => view().pings?.kinds ?? [])
	const listedIds = createMemo(() => listed().map((def) => def.id), undefined, {
		equals: (a, b) => a.length === b.length && a.every((id, i) => id === b[i])
	})
	const takenAway = createMemo(() => code().filter((def) => file().kinds?.[def.id] === null))
	/** The kind shown: the one picked, or the first */
	const shown = createMemo((): PingDef | undefined => {
		const id = picked() ?? listed()[0]?.id
		return listed().find((def) => def.id === id)
	})
	/** The kinds the engine's rules let go: a kind they do not name is refused as it is sent */
	const allowed = (kind: string) => {
		editor.changes.of('play', 'map')
		return pingKinds(editor.registry).includes(kind)
	}
	/** What of the shown kind's def is code, left out when it is made the file's own */
	const dropped = createMemo(() => {
		const def = shown()
		return def && !inFile(def.id) ? plainPing(def).dropped : []
	})

	/** A change to the shown kind's def: made the file's first (the code's as data), fields left undefined taken out */
	const edit = (change: Partial<PingsFileEntry>, name: string, field?: string) => {
		const def = shown()
		if (!def) return
		const base = file().kinds?.[def.id] ?? plainPing(def).entry
		const entry: Record<string, unknown> = { ...base, ...change }
		for (const key of Object.keys(entry)) if (entry[key] === undefined) delete entry[key]
		writeEntry(def.id, entry as PingsFileEntry, name, field && `pings.${def.id}.${field}`)
	}
	/** The shown kind made the file's own, as the code has it */
	const makeOwn = () => {
		const def = shown()
		if (def) writeEntry(def.id, plainPing(def).entry, `Make the ${def.label} ping its own`)
	}
	/** The kinds' ids in their order now, a kind moved by one */
	const move = (kind: string, by: 1 | -1) => {
		const ids = listed().map((def) => def.id)
		const at = ids.indexOf(kind)
		const to = at + by
		if (at < 0 || to < 0 || to >= ids.length) return
		;[ids[at], ids[to]] = [ids[to], ids[at]]
		write({ ...file(), order: ids }, `Move the ${kind} ping ${by < 0 ? 'up' : 'down'}`)
	}
	/** A kind taken away: the code's said to be gone, the file's own forgotten */
	const remove = (kind: string) => {
		const order = file().order?.filter((each) => each !== kind)
		writeEntry(kind, codeOf(kind) ? null : undefined, `Take the ${kind} ping away`, undefined, order)
		if (picked() === kind) setPicked(undefined)
	}
	/** A kind of the code's as the code has it again */
	const putBack = (kind: string) => writeEntry(kind, undefined, `Put the ${kind} ping back as the code has it`)
	/** A kind added: the code's put back, a ready-made one, or one of the game's own; then shown */
	const add = (kind: string) => {
		if (!kind || listed().some((def) => def.id === kind)) return
		if (codeOf(kind)) putBack(kind)
		else {
			const preset = PRESET_PINGS[kind as keyof typeof PRESET_PINGS] as PingDef | undefined
			writeEntry(kind, preset ? plainPing(preset).entry : { label: kind, glyph: '•' }, `Add the ${kind} ping`)
		}
		setPicked(kind)
	}
	/** A kind of the game's own added, by the id typed (`newKind`) */
	const addOwn = () => {
		const kind = newKind().trim()
		if (!/^[A-Za-z0-9_][\w.:-]*$/.test(kind)) {
			editor.say('A kind of ping is named by letters, digits, _ . : and - (as the rules name it)')
			return
		}
		add(kind)
		setNewKind('')
	}
	/** The ready-made kinds the game has not got */
	const presetsLeft = createMemo(() =>
		Object.values(PRESET_PINGS)
			.filter((def) => !listed().some((each) => each.id === def.id))
			.map((def) => ({ value: def.id, label: `${def.glyph} ${def.label}` }))
	)

	// what there is to pick of the game's
	const sounds = () => Object.keys(editor.assets.manifest.sounds ?? {}).map((name) => ({ value: name, label: name }))
	const effects = () => Object.keys(view().fx?.defs ?? {}).map((name) => ({ value: name, label: name }))

	/** Pings the kind where the camera looks: sent in the game played here, looked at on the scene otherwise */
	const pingHere = () => {
		const def = shown()
		if (!def) return
		if (!editor.pingHere(def))
			editor.say(
				allowed(def.id)
					? `The ${def.label} ping was not sent: its cooldown, or the rules' limit on pings`
					: `The rules do not let the ${def.label} ping go: its id is not one of the game's pingKinds`
			)
	}

	// the wheel
	const wheelCode = (): PingWheelLook => laidFile(view(), PINGS_FILE)?.code.pings?.wheel ?? view().pings?.wheel ?? {}
	/** A setting of the wheel: the file's, or the code's */
	const wheelOf = <K extends keyof PingsFileWheel>(key: K) => file().wheel?.[key] ?? (wheelCode()[key] as PingsFileWheel[K] | undefined)
	/** Settings of the wheel written, those left undefined taken out */
	const setWheel = (change: Partial<PingsFileWheel>, name: string) => {
		const wheel: Record<string, unknown> = { ...file().wheel, ...change }
		for (const key of Object.keys(wheel)) if (wheel[key] === undefined) delete wheel[key]
		const next: PingsFile = { ...file(), wheel: wheel as PingsFileWheel }
		if (!Object.keys(wheel).length) delete next.wheel
		write(next, name, `pings.wheel.${Object.keys(change)[0]}`)
	}
	/** Whether the game's own code draws the wheel */
	const ownWheel = () => typeof wheelCode().render === 'function' && file().wheel?.render === undefined

	return {
		file,
		picked,
		setPicked,
		newKind,
		setNewKind,
		playing,
		readsFile,
		originOf,
		listed,
		listedIds,
		takenAway,
		shown,
		allowed,
		dropped,
		edit,
		makeOwn,
		move,
		remove,
		putBack,
		add,
		addOwn,
		presetsLeft,
		sounds,
		effects,
		pingHere,
		wheelOf,
		setWheel,
		ownWheel
	}
}

/**
 * The Pings fold's model (`createPingsModel`)
 *
 * @internal
 */
export type PingsModel = ReturnType<typeof createPingsModel>
