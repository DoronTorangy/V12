import { batch, createEffect, createMemo, createRoot, createSignal, on, onCleanup, untrack } from 'solid-js'
import { cameraPoseAt, clientLog } from '@v12-engine/client/common'
import { errorFields, type Vec2 } from '@v12-engine/engine'
import type { CinematicDef, CinematicPlayer, LaneData, LaneDef, LaneItem, LaneRegistry } from '@v12-engine/client'
import { cinematicLength, EaseRegistry, isKey, trackToCinematic, writeCinematic } from '@v12-engine/client/common'
import {
	addItem,
	addLane,
	addMarker,
	CINEMATIC_FPS,
	type CinematicClipboard,
	type CinematicEdit,
	CinematicFiles,
	type CinematicSelection,
	copySelection,
	defaultItem,
	deleteSelection,
	setItem,
	duplicateSelection,
	type EditOptions,
	type ItemRef,
	insertTime,
	itemEnd,
	keyTimes,
	removeTime,
	moveSelection,
	newCinematic,
	NO_SELECTION,
	paste,
	sectionAt,
	selectAll,
	selectionSize,
	setDefLoop,
	setMarker,
	SHORTEST,
	shownLength,
	splitAt,
	toggleSections
} from './cinematic'
import { readCinematicEntry } from './cinematicCatalog'
import type { CameraPathLook } from './cinematicPathMeshes'
import { cameraPaths, grabAt, moveHandle, moveKey } from './cinematicPaths'
import { CinematicPreview } from './cinematicPreview'
import type { EditorClient, Inspected } from './EditorClient'
import { itemFxLength } from './cinematicFx'
import { followPins } from './cinematicPins'
import { videoFile } from './videoFile'
import { createCameraThumbs } from './cinematicThumbs'
import { cinematicItemProblems, itemKey, namesOf } from './cinematicCatalog'
import { type TimelineEdit, timelineActionEdit } from '@v12-engine/client/kit'
import type { EditorPanelProps } from './panels'

/*
 * What the Cinematic panel edits, plays and shows, without what draws it (design review D18): the cinematic open and
 * its file, what is selected and the playhead, each edit a step of the editor's history, the lanes' flags, the
 * transport and the preview in the editor's view, what the keys do, the Inspector's part and the camera's paths in the
 * scene. Signals and methods, no JSX: the panel's components draw it and hand it the pointer, and a test drives it
 * as they do. It is made inside the panel's owner (its effects go with the panel).
 */

/**
 * How high a lane's row is, in pixels
 *
 * @beta
 */
export const ROW = 30
/**
 * How high a folded lane's row is, in pixels
 *
 * @beta
 */
export const FOLDED = 14
/**
 * How high the ruler over the rows is, in pixels
 *
 * @beta
 */
export const RULER = 28
/**
 * How far each side of the view items are drawn, in pixels: what scrolls in is there already
 *
 * @beta
 */
export const MARGIN = 200
/**
 * How close the zoom comes and how far it goes, in pixels a second
 *
 * @beta
 */
export const ZOOM = { least: 4, most: 2400 }
/**
 * Room before the start of time, in pixels, so a key at 0 is drawn whole
 *
 * @beta
 */
export const GUTTER = 10
/**
 * How fast the transport can play
 *
 * @beta
 */
export const SPEEDS = [0.25, 0.5, 1, 2, 4]

/** Frames after a game started for Play in game ticks before the cinematic is queued: after what the rules cue as it starts */
const START_FRAMES = 3

/** What was copied, for any cinematic of this page: a paste in another puts it there */
let clipboard: CinematicClipboard | undefined

/**
 * A lane as the panel lays it out: its data, its def (how it is drawn), where its row is and how high
 *
 * @internal
 */
export interface LaneRow {
	/** The lane's data in the cinematic */
	lane: LaneData
	/** The lane's def, how it is drawn; `undefined` for a lane the client has no def for */
	def: LaneDef | undefined
	/** The row's distance from the top of the lanes, in pixels */
	top: number
	/** The row's height, in pixels */
	height: number
	/**
	 * The group the lane is drawn in (`LaneData.group`): its name, its lanes, whether it is folded away (then this row
	 * stands for every lane of it, their items on it), and whether the lane is its first or its last
	 */
	group?: { name: string; lanes: LaneData[]; collapsed: boolean; first: boolean; last: boolean }
}

/** The lanes' state of the panel's own, by cinematic: which are solo, locked, folded (not in the file) */
type LaneFlags = Record<string, { solo?: string[]; locked?: string[]; folded?: string[]; collapsed?: string[] }>
/**
 * A flag of a lane, the panel's
 *
 * @internal
 */
export type LaneFlag = 'solo' | 'locked' | 'folded' | 'collapsed'

/**
 * What the Inspector shows of the panel's selection is given: the cinematic, what is selected, how an edit is made
 *
 * @internal
 */
export interface CinematicInspection {
	/** The editor the cinematic is edited in */
	editor: CinematicModelHost
	/** The cinematic open in the panel, or `undefined` when none is */
	def: () => CinematicDef | undefined
	/** What is selected in it */
	selection: () => CinematicSelection
	/** The registry of the lanes' defs the cinematic can use */
	lanes: () => LaneRegistry
	/** The registry of eases an item can use */
	eases: () => EaseRegistry
	/** The ids of the lanes locked against edits */
	locked: () => ReadonlySet<string>
	/** An edit made a step of the history; one of a `merge` after another of it is the same step (a number dragged) */
	edit: (name: string, change: (def: CinematicDef, selection: CinematicSelection) => CinematicEdit, merge?: string) => void
	/** The editor's view as a shot of the camera lane */
	viewShot: () => Record<string, unknown>
	/** Asks for a click on the map, for a point */
	pickPoint: (done: (point: Vec2) => void) => void
}

/**
 * What of the preview the model plays: the runtime's director and cut on a stage of the editor (`CinematicPreview`)
 *
 * @beta
 */
export type CinematicPreviewPlayer = Pick<
	CinematicPreview,
	| 'running'
	| 'time'
	| 'show'
	| 'seek'
	| 'play'
	| 'pause'
	| 'stop'
	| 'setRate'
	| 'setLoop'
	| 'ui'
	| 'next'
	| 'held'
	| 'input'
	| 'frame'
	| 'release'
	| 'dispose'
	| 'mount'
>

/**
 * The timeline's scrolling box, as the model moves it (the zoom about a time, the playhead kept in view)
 *
 * @internal
 */
export interface TimelineBox {
	/** The box's horizontal scroll, in pixels */
	scrollLeft: number
	/** The box's vertical scroll, in pixels */
	scrollTop: number
	/** The box's visible width, in pixels */
	readonly clientWidth: number
}

/**
 * What a menu of the panel lists: a label, what it says, what it does
 *
 * @internal
 */
export interface CinematicMenuItem {
	/** The text of the entry */
	label: string
	/** A short text beside the entry, such as its key */
	hint?: string
	/** Whether a separator line is drawn above the entry */
	separator?: boolean
	/** What is done when the entry is picked */
	run: () => void
}

/**
 * What the model is made with, apart from the editor and the panel
 *
 * @internal
 */
export interface CinematicModelOptions {
	/** The preview it plays: the editor's (`CinematicPreview`) when left out */
	player?: (lanes: () => LaneRegistry, eases: () => EaseRegistry) => CinematicPreviewPlayer
	/** The Inspector's part for the selection, drawn by the panel */
	inspector?: (inspection: CinematicInspection) => Inspected
}

/**
 * What the Cinematic panel’s model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type CinematicModelHost = Pick<
	EditorClient,
	| 'stage'
	| 'screen'
	| 'assetIndex'
	| 'assets'
	| 'bus'
	| 'camera'
	| 'canPlay'
	| 'canvas'
	| 'changes'
	| 'data'
	| 'drawing'
	| 'doc'
	| 'engine'
	| 'files'
	| 'history'
	| 'importMedia'
	| 'inspect'
	| 'inspected'
	| 'keys'
	| 'lanes'
	| 'map'
	| 'options'
	| 'pack'
	| 'panelScene'
	| 'pickRequests'
	| 'picking'
	| 'playAs'
	| 'played'
	| 'playing'
	| 'plays'
	| 'prefs'
	| 'redraw'
	| 'registry'
	| 'revealEffect'
	| 'say'
	| 'scene'
	| 'takeFile'
	| 'view'
>

/**
 * The Cinematic panel's model: made in the panel's owner, with the editor and the panel's handle
 *
 * @internal
 */
export function createCinematicModel(editor: CinematicModelHost, panel: EditorPanelProps['panel'], options: CinematicModelOptions = {}) {
	/** The lanes known: the client's own and the game's (`GameView.cinematics.lanes`), a game's in a built-in's place */
	const registry = createMemo(() => {
		editor.changes.of('registries', 'files')
		return editor.lanes.registry()
	})
	const files = new CinematicFiles(editor.files, () => registry().list())
	const laneDefs = () => registry().list()
	/** The eases a key may name: the client's own and the game's (`GameView.cinematics.eases`) */
	const eases = createMemo(() => {
		editor.changes.of('files')
		const out = new EaseRegistry()
		for (const [name, ease] of Object.entries(editor.view.cinematics?.eases ?? {})) out.add(name, ease)
		return out
	})
	const [ids, setIds] = createSignal<string[]>([])
	const open = panel.state('open', '')
	const [def, setDef] = createSignal<CinematicDef>()
	const [problem, setProblem] = createSignal<string>()
	const [selection, setSelection] = createSignal<CinematicSelection>(NO_SELECTION)
	/** What is selected, as a set to look in: each item asks, every time the selection changes (thousands after Ctrl+A) */
	const pickedSet = createMemo(() => new Set(selection().items.map((ref) => `${ref.lane}:${ref.index}`)))
	/** Whether an item is selected */
	const isPicked = (ref: ItemRef) => pickedSet().has(`${ref.lane}:${ref.index}`)
	const [playhead, setPlayhead] = createSignal(0)
	const zoom = panel.state('zoom', 60)
	const flags = panel.state<LaneFlags>('lanes', {})
	const [view, setView] = createSignal({ left: 0, top: 0, width: 800, height: 200 })
	const [asking, setAsking] = createSignal<{ label: string; name: string; done: (name: string) => void }>()
	/** The timeline's scrolling box, once it is drawn */
	let box: TimelineBox | undefined
	/** Whether the keyboard is in the panel: its keys count then */
	let keyboard = () => false

	const pps = () => zoom()
	const fps = CINEMATIC_FPS
	const length = () => {
		const now = def()
		return now ? cinematicLength(now, laneDefs()) : 0
	}
	const span = () => {
		const now = def()
		return now ? shownLength(now, laneDefs()) + 4 : 10
	}
	const flagsOf = () => flags()[open()] ?? {}
	const has = (which: LaneFlag, lane: string) => !!flagsOf()[which]?.includes(lane)
	const setFlag = (which: LaneFlag, lane: string, on: boolean) => {
		const now = flagsOf()
		const list = (now[which] ?? []).filter((each) => each !== lane)
		if (on) list.push(lane)
		flags.set({ ...flags(), [open()]: { ...now, [which]: list } })
	}
	const locked = () => new Set(flagsOf().locked ?? [])
	const editOptions = (): EditOptions => ({ locked: locked(), lanes: laneDefs() })

	/** The lanes as the panel lays them out: their rows' tops and heights */
	// a lane's row as it was where nothing of it changed: what draws the rows keeps what it drew of the rest
	let rowsMade = new Map<string, LaneRow>()
	const rows = createMemo((): LaneRow[] => {
		let top = 0
		const made = new Map<string, LaneRow>()
		const all = def()?.lanes ?? []
		const groups = new Map<string, LaneData[]>()
		for (const lane of all) if (lane.group) groups.set(lane.group, [...(groups.get(lane.group) ?? []), lane])
		const laid = all.flatMap((lane, i) => {
			const lanes = lane.group ? groups.get(lane.group)! : undefined
			const collapsed = !!lane.group && has('collapsed', lane.group)
			// a group folded away: a row for all of it, where its first lane is
			if (collapsed && lanes![0] !== lane) return []
			const group = lane.group
				? { name: lane.group, lanes: lanes!, collapsed, first: all[i - 1]?.group !== lane.group, last: collapsed || all[i + 1]?.group !== lane.group }
				: undefined
			const height = collapsed ? ROW : has('folded', lane.id) ? FOLDED : ROW * (registry().get(lane.kind)?.editor?.height ?? 1)
			const laneDef = registry().get(lane.kind)
			const was = rowsMade.get(lane.id)
			const same =
				was &&
				was.lane === lane &&
				was.def === laneDef &&
				was.top === top &&
				was.height === height &&
				was.group?.collapsed === group?.collapsed &&
				(was.group?.lanes ?? []).length === (group?.lanes ?? []).length &&
				(was.group?.lanes ?? []).every((each, j) => each === group!.lanes[j]) &&
				was.group?.first === group?.first &&
				was.group?.last === group?.last
			const row: LaneRow = same ? was : { lane, def: laneDef, top, height, ...(group && { group }) }
			made.set(lane.id, row)
			top += height
			return [row]
		})
		rowsMade = made
		return laid
	})
	const total = () => rows().reduce((sum, row) => sum + row.height, 0)
	/** The rows the panel shows now, by its scroll */
	const shownRows = createMemo(() => rows().filter((row) => row.top + row.height >= view().top - ROW && row.top <= view().top + view().height + ROW))
	/** The times at the edges of the view, and a margin */
	const shownFrom = () => Math.max(0, (view().left - MARGIN) / pps())
	const shownTo = () => (view().left + view().width + MARGIN) / pps()

	// ---- the files

	const say = (error: unknown) => editor.say(error instanceof Error ? error.message : String(error))
	const refresh = async () => setIds(await files.list().catch(() => []))
	/** Reads a cinematic's file and shows it: what is wrong with it said, and the panel empty */
	let loads = 0
	const load = async (id: string) => {
		const mine = ++loads
		if (!id) return void setDef(undefined)
		try {
			const read = await files.read(id)
			// another read since, or an edit shown: this one is old
			if (open() !== id || mine !== loads) return
			batch(() => {
				setDef(read)
				setProblem(read ? undefined : `There is no ${id}`)
				// what a reveal (a problem, the search) asked to be selected, once it is read
				const wanted = revealing
				revealing = undefined
				if (read && wanted?.id === id) {
					setSelection(wanted.selection)
					if (wanted.at !== undefined) setPlayhead(wanted.at)
				}
			})
			if (read && revealed === id) {
				revealed = undefined
				inspect(true)
			}
		} catch (error) {
			if (mine !== loads) return
			batch(() => {
				setDef(undefined)
				setProblem(`cinematics/${id}.json: ${error instanceof Error ? error.message : String(error)}`)
			})
		}
	}
	/** What a reveal asked to be selected in a cinematic not read yet, and that the Inspector shows it */
	let revealing: { id: string; selection: CinematicSelection; at?: number } | undefined
	let revealed: string | undefined
	/**
	 * Opens the panel's entry asked for by a problem or the search (`cinematicEntry`): a cinematic, at a marker or with
	 * an item selected, shown in the Inspector, the playhead there
	 */
	const reveal = (entry: string) => {
		const asked = readCinematicEntry(entry)
		if (!asked) return
		const now = def()
		const read = now?.id === asked.id ? now : undefined
		const picked: CinematicSelection = asked.item
			? { items: [asked.item], markers: [] }
			: asked.marker !== undefined
				? { items: [], markers: [asked.marker] }
				: NO_SELECTION
		const at = (() => {
			if (!read) return undefined
			if (asked.item) return read.lanes.find((lane) => lane.id === asked.item!.lane)?.items[asked.item.index]?.at
			if (asked.marker !== undefined) return read.markers[asked.marker]?.at
			return undefined
		})()
		if (read) {
			batch(() => {
				setSelection(picked)
				if (at !== undefined) seek(at)
			})
			inspect(true)
			return
		}
		revealing = { id: asked.id, selection: picked }
		revealed = asked.id
		show(asked.id)
		// the playhead at what is selected, once the file is read: one waits at a time (one that never loads is let go of
		// by the next, or as the panel goes)
		revealWaiting?.()
		revealWaiting = createRoot((dispose) => {
			createEffect(
				on(def, (shown) => {
					if (shown?.id !== asked.id) return
					const t = asked.item
						? shown.lanes.find((lane) => lane.id === asked.item!.lane)?.items[asked.item.index]?.at
						: asked.marker !== undefined
							? shown.markers[asked.marker]?.at
							: undefined
					if (t !== undefined) seek(t)
					dispose()
					revealWaiting = undefined
				})
			)
			return () => {
				dispose()
				revealWaiting = undefined
			}
		})
	}
	/** What waits for a cinematic being revealed to load (`reveal`) */
	let revealWaiting: (() => void) | undefined
	onCleanup(() => revealWaiting?.())
	panel.onReveal((entry) => void refresh().then(() => reveal(entry)))
	const show = (id: string, at = 0) => {
		batch(() => {
			pause()
			open.set(id)
			setSelection(NO_SELECTION)
			setPlayhead(at)
		})
	}
	createEffect(
		on(open, (id) => {
			void load(id)
			if (!id) return
			// changed elsewhere (on disk, in another tab, undone): read again, unless it is what is shown
			const stopWatching = files.watch(id, (text) => {
				const now = def()
				if (text !== undefined && now && now.id === id && text === writeCinematic(now)) return
				void load(id)
				void refresh()
			})
			onCleanup(stopWatching)
		})
	)

	/** Shows a cinematic as it is after an edit, and writes its file (a change until the map is saved) */
	/** The cinematic as it was before the edits being shown (a drag), until one is made a step or put */
	let dragFrom: CinematicDef | undefined
	const put = (edit: CinematicEdit) => {
		dragFrom = undefined
		// written first: the file is read as the cinematic shown changes, and must be there then
		files.write(edit.def).catch(say)
		loads++
		batch(() => {
			if (edit.def.id !== open()) open.set(edit.def.id)
			setDef(edit.def)
			setSelection(edit.selection)
			setProblem(undefined)
		})
		if (!ids().includes(edit.def.id)) void refresh()
	}
	/** An edit made a step of the history: Ctrl+Z puts the cinematic and what was selected back as they were */
	const commit = (name: string, before: CinematicEdit, after: CinematicEdit, merge?: string) => {
		dragFrom = undefined
		if (before.def === after.def) return void setSelection(after.selection)
		editor.history.step({ name, do: () => put(after), undo: () => put(before), merge })
	}
	/** An edit of the cinematic shown, from it and what is selected */
	const edit = (name: string, change: (now: CinematicDef, picked: CinematicSelection) => CinematicEdit, merge?: string) => {
		const now = def()
		if (!now) return
		const picked = selection()
		const before = { def: now, selection: picked }
		// the same field of the same things of the same cinematic is one step as it is typed or dragged; of others, another
		const of = `${now.id}|${picked.items.map((ref) => `${ref.lane}:${ref.index}`).join(',')}|${picked.markers.join(',')}`
		// what is pinned to what it moved, moved along
		commit(name, before, followPins(now, change(now, picked)), merge && `${of}|${merge}`)
	}
	const editDef = (name: string, change: (now: CinematicDef) => CinematicDef, merge?: string) =>
		edit(name, (now, picked) => ({ def: change(now), selection: picked }), merge)
	/** Shows what an edit in the middle of a drag makes, not yet a step of the history (`commit` makes it one as it ends) */
	const showEdit = (shown: CinematicEdit) => {
		// a drag shows edits of the cinematic as it was as it began: what is pinned follows from there
		dragFrom ??= def()
		const pinned = dragFrom ? followPins(dragFrom, shown) : shown
		batch(() => {
			setDef(pinned.def)
			setSelection(pinned.selection)
		})
	}

	const ask = (label: string, name: string, done: (name: string) => void): void => void setAsking({ label, name, done })
	const create = (made: CinematicDef) => {
		// (a new file has nothing before it to undo to: its step takes it away again)
		editor.history.step({
			name: `New cinematic ${made.id}`,
			do: () => {
				put({ def: made, selection: NO_SELECTION })
				show(made.id)
			},
			undo: () => remove(made.id)
		})
	}
	const remove = (id: string) => {
		files.remove(id).then(refresh).catch(say)
		if (open() === id) show('')
	}
	const newOne = () =>
		void files.freeId('cinematic').then((free) =>
			ask('Called', free, (id) => {
				if (ids().includes(id)) return editor.say(`There is a cinematic "${id}" already`)
				create(newCinematic(id))
			})
		)
	/** Every track of tracks.json as a cinematic of its own (once), one step of the history: undone, the files made go */
	const importAll = () =>
		void files.importTracks(editor.view.tracks ?? {}).then(async (made) => {
			await refresh()
			if (!made.length) return editor.say('Every track of tracks.json is a cinematic already')
			const defs = (await Promise.all(made.map((id) => files.read(id)))).filter((each): each is CinematicDef => !!each)
			editor.say(`${made.length} cinematics from tracks.json: ${made.join(', ')}`)
			editor.history.step({
				name: 'Import tracks.json',
				do: () => {
					for (const each of defs) files.write(each).catch(say)
					void refresh()
				},
				// (made already: doing it writes what is there again)
				undo: () => {
					for (const id of made) remove(id)
				}
			})
			show(made[0])
		})
	const duplicate = () => {
		const now = def()
		if (now) void files.freeId(now.id).then((id) => create({ ...structuredClone(now), id }))
	}
	/** What the panel keeps of a cinematic by its id (its lanes' solo, locks and folds, its loop, its params), to another */
	const carry = (from: string, to: string) => {
		const move = <T>(state: { (): Record<string, T>; set(value: Record<string, T>): void }) => {
			const { [from]: kept, ...rest } = state()
			if (kept !== undefined) state.set({ ...rest, [to]: kept })
		}
		move(flags)
		move(loops)
		move(params)
	}
	const rename = () => {
		const now = def()
		if (!now) return
		ask('Rename to', now.id, (id) => {
			if (id === now.id) return
			if (ids().includes(id)) return editor.say(`There is a cinematic "${id}" already`)
			const renamed = { ...now, id }
			editor.history.step({
				name: `Rename the cinematic ${now.id} to ${id}`,
				do: () => {
					put({ def: renamed, selection: NO_SELECTION })
					remove(now.id)
					carry(now.id, id)
					show(id, playhead())
				},
				undo: () => {
					put({ def: now, selection: NO_SELECTION })
					remove(id)
					carry(id, now.id)
					show(now.id, playhead())
				}
			})
		})
	}
	const deleteIt = () => {
		const now = def()
		if (!now) return
		editor.history.step({
			name: `Delete the cinematic ${now.id}`,
			do: () => remove(now.id),
			undo: () => {
				put({ def: now, selection: NO_SELECTION })
				show(now.id)
			}
		})
	}

	// ---- the preview: the cinematic played in the editor's view as it plays in the game (E2)

	/**
	 * The preview: the runtime's own director and cut on a stage of the editor (`CinematicPreview`). It stands paused at
	 * the playhead while nothing plays, so a scrub is a seek of its clock; every edit plays it anew from the playhead
	 */
	/** Whether the game's code of the cinematic's entry runs in the preview (its hooks): the panel's, not the file's */
	const runHooks = panel.state('hooks', false)
	const preview: CinematicPreviewPlayer =
		options.player?.(registry, eases) ?? new CinematicPreview(editor, { lanes: registry, eases, hooks: runHooks })
	/** Whether the preview was let go of to play on alone (the panel closed or hidden while it played) */
	let released = false
	const release = (keep: boolean) => {
		if (released || !preview.running()) return false
		released = true
		preview.release(editor.canvas.parentElement, { keep })
		return true
	}
	// closed while it plays: it plays on to its end, as a cinematic in the game does, and is gone after
	onCleanup(() => {
		if (released) preview.release(editor.canvas.parentElement)
		else if (!release(false)) preview.dispose()
	})
	/** Whether the view shows the preview: the panel's, not the file's */
	const previewOn = panel.state('preview', true)
	const previewing = () => previewOn() && panel.shown() && !!def() && !editor.playing()
	const playing = () => preview.running()
	/** How fast the transport plays */
	const rate = panel.state('rate', 1)
	/** The params the panel hands the cinematic, by cinematic: what the game would (`client.play(id, { params })`) */
	const params = panel.state<Record<string, Record<string, unknown>>>('params', {})
	const paramsOf = (): Record<string, unknown> => {
		const given = params()[open()] ?? {}
		const out: Record<string, unknown> = {}
		for (const [name, param] of Object.entries(def()?.params ?? {})) {
			const value = given[name] ?? param.default
			if (value !== undefined) out[name] = value
		}
		return out
	}
	const setParam = (name: string, value: unknown) => params.set({ ...params(), [open()]: { ...params()[open()], [name]: value } })
	/** The loop of each cinematic, the panel's: its in and out points and whether it plays over and over */
	const loops = panel.state<Record<string, { on?: boolean; from?: number; to?: number }>>('loops', {})
	const loopOf = () => loops()[open()] ?? {}
	const setLoopOf = (change: { on?: boolean; from?: number; to?: number }, clear = false) =>
		loops.set({ ...loops(), [open()]: clear ? {} : { ...loopOf(), ...change } })
	const loopFrom = () => loopOf().from ?? 0
	const loopTo = () => loopOf().to ?? length()
	/** Lanes the preview plays muted while what is beside the model asks (the camera's, while a move of it is recorded) */
	const [mutedHere, setMutedHere] = createSignal<ReadonlySet<string>>(new Set())
	/** The cinematic as the preview plays it: the lanes not soloed are muted while any is, and those muted here */
	const played = createMemo(() => {
		const now = def()
		const solo = flagsOf().solo ?? []
		const off = mutedHere()
		if (!now || (!solo.length && !off.size)) return now
		const plays = (lane: LaneData) => !lane.muted && !off.has(lane.id) && (!solo.length || solo.includes(lane.id))
		return { ...now, lanes: now.lanes.map((lane) => (plays(lane) || lane.muted ? lane : { ...lane, muted: true })) }
	})
	createEffect(() => {
		const now = played()
		const given = paramsOf()
		// the game's hooks on or off: played anew, heard (or not) from the playhead
		runHooks()
		// hidden behind another tab while it plays: it plays on alone, as when the panel closes
		if (now && previewOn() && !panel.shown() && untrack(() => released || release(true))) return
		if (!now || !previewing()) return untrack(() => preview.stop())
		// what the preview reads as it plays anew is its own: only the cinematic, whether it shows and its params count;
		// one let go of while hidden is taken back (`show`)
		const from = released && preview.running() ? preview.time : undefined
		released = false
		untrack(() => {
			if (from !== undefined) setPlayhead(from)
			preview.show(now, from ?? playhead(), given)
		})
	})
	createEffect(() => {
		const speed = rate()
		untrack(() => preview.setRate(speed))
	})
	createEffect(() => {
		const loop = loopOf().on ? { from: loopFrom(), to: loopTo() } : null
		untrack(() => preview.setLoop(loop))
	})

	/** The editor's view as a shot of the camera lane: with the lens, the roll and the height where a shot set them */
	const viewShot = () => {
		const pose = editor.camera.pose()
		const shot: Record<string, unknown> = { x: pose.x, z: pose.z, distance: pose.distance, yaw: pose.yaw, pitch: pose.pitch }
		if (pose.fov !== undefined && Math.abs(pose.fov - 34) > 0.01) shot.fov = Math.round(pose.fov * 10) / 10
		if (pose.roll) shot.roll = pose.roll
		if (pose.height) shot.height = pose.height
		if (pose.lookAt) shot.lookAt = pose.lookAt
		return shot
	}
	/** The playhead kept in view */
	const keepInView = (t: number) => {
		const x = GUTTER + t * pps()
		if (box && (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth - 20)) box.scrollLeft = Math.max(0, x - box.clientWidth / 3)
	}
	/** Moves the playhead, and the preview with it: the camera, the screen, the line and the units as they are then */
	const seek = (at: number) => {
		const t = Math.max(0, at)
		setPlayhead(t)
		if (previewing()) preview.seek(t)
		keepInView(t)
	}
	const pause = () => preview.pause()
	const play = () => {
		if (playing()) return pause()
		if (!previewOn()) previewOn.set(true)
		if (!previewing()) return
		preview.play()
		setPlayhead(preview.time)
	}
	/** Stops: paused, at the in point (the start without one) */
	const stopToIn = () => {
		pause()
		seek(loopOf().from ?? 0)
	}
	const speedBy = (step: number) => {
		const at = SPEEDS.findIndex((speed) => speed >= rate() - 1e-6)
		rate.set(SPEEDS[Math.min(Math.max((at < 0 ? 2 : at) + step, 0), SPEEDS.length - 1)])
	}
	/** Plays the cinematic as it is now in the game played here: queued behind the game's own intro where it was started for it */
	const playInGame = () =>
		inGame((cinematics, now, options, started) => {
			if (started) cinematics.queue(now, { ...options, interrupt: 'queue' })
			else cinematics.play(now, options)
		})
	/** Whether a video of the cinematic is being made (`exportVideo`) */
	const [exporting, setExporting] = createSignal(false)
	/**
	 * Makes a video of the cinematic as `playInGame` plays it (`CinematicPlayer.recordTo`): 1920 by 1080, 60 pictures a second.
	 * Where it goes is asked first
	 */
	const exportVideo = async () => {
		const now = played()
		if (!now || exporting()) return
		const name = `${now.id || 'cinematic'}.mp4`
		// (put away with no file chosen: nothing is made)
		const file = await videoFile(name).catch(() => undefined)
		if (!file) return
		inGame((cinematics, cinematic, play) => {
			setExporting(true)
			let told = 0
			cinematics
				.recordTo(cinematic, file, {
					play,
					onProgress({ seconds, of }) {
						if (Math.floor(seconds) === told) return
						told = Math.floor(seconds)
						editor.say(`Making ${name}: ${told}${of ? ` of ${Math.ceil(of)}` : ''} s`)
					}
				})
				.then(async ({ seconds, bytes }) => {
					await file.close()
					editor.say(`${name} is made: ${seconds.toFixed(1)} s, ${(bytes / 1e6).toFixed(0)} MB`)
				})
				.catch((error: unknown) => {
					clientLog.error('editor', 'no video was made of the cinematic', { error: errorFields(error) })
					editor.say(`No video was made: ${error instanceof Error ? error.message : String(error)}`)
				})
				.finally(() => setExporting(false))
		})
	}
	/**
	 * Does something with the cinematic as it is now in the game played here (Play here), with the panel's params; Play here is
	 * started for it when the map is not played yet, and it is done once the game has ticked (`started`). The editor's preview waits
	 */
	const inGame = (run: (cinematics: CinematicPlayer, now: CinematicDef, options: { params?: Record<string, unknown> }, started: boolean) => void) => {
		const now = played()
		if (!now) return
		const given = paramsOf()
		const playOptions = Object.keys(given).length ? { params: given } : {}
		if (editor.played) return run(editor.played.cinematics, now, playOptions, false)
		if (!editor.canPlay) return editor.say('This editor was given no way to play its maps here (playHere)')
		pause()
		// a moment in, after what the game cues as it starts (its own intro), and queued behind it: played at the first
		// tick, the rules' opening cinematic would come a moment later and take its place
		// (the editor's bus, not the panel's: the panel may close as Play here starts; frames, not ticks: the game's intro
		// holds the game, and no tick comes while it plays)
		// a game already on its way: this is played as it ticks, in the place of what was asked before (not stopped)
		waiting?.()
		const off = editor.bus.on('play.tick', (tick) => {
			waiting?.()
			const frames = (left: number) => (left ? requestAnimationFrame(() => frames(left - 1)) : run(tick.game.cinematics, now, playOptions, true))
			frames(START_FRAMES)
		})
		const stopped = editor.bus.on('play.stopped', () => waiting?.())
		waiting = () => {
			off()
			stopped()
			waiting = undefined
		}
		if (editor.plays.playState === 'stopped') editor.plays.playOrStop()
		// the game was not started (the map has a problem that keeps it from playing): nothing waits for it
		if (editor.plays.playState === 'stopped') waiting?.()
	}
	/** What waits for the game being started to tick, to play the cinematic asked for in it (`inGame`) */
	let waiting: (() => void) | undefined
	const stopFrame = panel.frame((dt) => {
		const ended = preview.frame(dt)
		// playing, it is not left alone: frames go on, whatever the editor does when idle
		if (playing()) editor.redraw()
		if (!playing() && !ended) return
		// the playhead goes with the preview's clock: held on a line that waits, back at the in point of a loop
		const t = ended ? length() : preview.time
		setPlayhead(t)
		keepInView(t)
	})
	onCleanup(stopFrame)
	const markerTimes = () => (def()?.markers ?? []).map((marker) => marker.at)
	// the listing of the files, for what of them an item names (a video): read once if it was not, followed as it changes
	const [listed, setListed] = createSignal(0)
	const index = editor.assetIndex as CinematicModelHost['assetIndex'] | undefined
	if (index) {
		onCleanup(index.watch(() => setListed((n) => n + 1)))
		if (!index.all.length) void index.refresh().catch(() => undefined)
	}
	/** What is wrong with each item of the cinematic open, by `lane:index`: marked on its clip, gone to by F8 */
	const problems = createMemo(() => {
		const now = def()
		if (!now) return new Map<string, string[]>()
		editor.changes.of('map', 'files', 'registries', 'assets')
		listed()
		return cinematicItemProblems(now, namesOf(editor, ids()), registry())
	})
	const problemsOf = (lane: string, index: number) => problems().get(itemKey(lane, index))
	/** The next item with something wrong after the playhead (`back`: before it), round to the first: selected, the playhead on it */
	const toProblem = (back: boolean) => {
		const now = def()
		if (!now) return false
		const found = now.lanes
			.flatMap((lane) => lane.items.map((item, index) => ({ lane: lane.id, index, at: item.at })))
			.filter((each) => problems().has(itemKey(each.lane, each.index)))
			.sort((a, b) => a.at - b.at)
		if (!found.length) return (editor.say('Nothing is wrong in the cinematic'), true)
		const after = back ? [...found].reverse().find((each) => each.at < playhead() - 1e-6) : found.find((each) => each.at > playhead() + 1e-6)
		const to = after ?? (back ? found[found.length - 1] : found[0])
		setSelection({ items: [{ lane: to.lane, index: to.index }], markers: [] })
		seek(to.at)
		editor.say(problems().get(itemKey(to.lane, to.index))!.join('; '))
		return true
	}

	// ---- what the keys do

	const zoomTo = (next: number, around = playhead()) => {
		const was = pps()
		const value = Math.min(ZOOM.most, Math.max(ZOOM.least, next))
		const screenX = GUTTER + around * was - (box?.scrollLeft ?? 0)
		zoom.set(value)
		// what was under the pointer (or the playhead) stays there
		queueMicrotask(() => box && (box.scrollLeft = Math.max(0, GUTTER + around * value - screenX)))
	}
	const fit = () => {
		const width = box?.clientWidth ?? 800
		zoom.set(Math.min(ZOOM.most, Math.max(ZOOM.least, (width - 40 - GUTTER) / Math.max(1, shownLength(def() ?? newCinematic('x'), laneDefs())))))
		queueMicrotask(() => box && (box.scrollLeft = 0))
	}
	/** The lane things are put on and pasted into: the first lane of what is selected, else the first lane */
	const targetLane = () => selection().items[0]?.lane
	const keyCamera = () => {
		const now = def()
		if (!now) return
		const value = viewShot()
		let lane = def()?.lanes.find((each) => each.kind === 'camera' && !has('locked', each.id))
		edit('Key the camera', (current) => {
			let base = current
			if (!lane) {
				const added = addLane(current, 'camera', { index: 0 })
				base = added.def
				lane = base.lanes.find((each) => each.id === added.lane)
			}
			const at = playhead()
			// a key on this frame takes the view (two keys are not on one): its ease, its path and its handles kept
			const there = lane!.items.findIndex((item) => isKey(item) && Math.abs(item.at - at) < SHORTEST - 1e-6)
			if (there >= 0) return setItem(base, { lane: lane!.id, index: there }, { value })
			return addItem(base, lane!.id, { at, value }, editOptions())
		})
	}
	/** An item put on a lane at a time: what the lane makes by default, the camera's where the view looks */
	const addOn = (row: { lane: LaneData; def: LaneDef | undefined }, at: number) => {
		const speaker = Object.keys(editor.view.cinematics?.speakers ?? {})[0]
		const item = defaultItem(row.def, at, { pose: viewShot(), speaker })
		edit(`Add to ${row.lane.name ?? row.def?.name ?? row.lane.kind}`, (current) => addItem(current, row.lane.id, item, editOptions()))
	}
	const renameMarker = (index: number) => {
		const marker = def()?.markers[index]
		if (marker) ask('Marker', marker.name, (name) => edit('Rename a marker', (current) => setMarker(current, index, { name })))
	}
	/**
	 * Does what the kit's timeline asks, but for a drag's moves and trims (`cinematicItems`' to show and keep as they go):
	 * false for what it cannot do now
	 */
	const timelineEdit = (asked: TimelineEdit): boolean => {
		switch (asked.kind) {
			case 'select':
				// (nothing is always the one nothing: selecting it where nothing is selected changes nothing)
				if (asked.selection !== 'all') return (setSelection(selectionSize(asked.selection) ? asked.selection : NO_SELECTION), true)
				return def() ? (setSelection(selectAll(def()!)), true) : false
			case 'seek':
				return (seek(asked.at), true)
			case 'add': {
				const row = rows().find((each) => each.lane.id === asked.lane)
				return row ? (addOn(row, asked.at), true) : false
			}
			case 'split':
				edit('Cut the clips in two', (current, picked) => splitAt(current, picked, asked.at, editOptions()))
				return true
			case 'remove':
				if (!selectionSize(asked.selection)) return false
				edit('Delete from the cinematic', (current) => deleteSelection(current, asked.selection, editOptions()))
				return true
			case 'zoom':
				return (zoomTo(pps() * asked.by), true)
			case 'fit':
				return (fit(), true)
			default:
				return false
		}
	}
	/** The actions of what is made beside the model (the snippets, the script, the recorder), by their id */
	const actions = new Map<string, (action: string) => boolean>()
	/**
	 * Does what a key of the panel's does, by the action's id: while the keyboard is in the panel, or a button of the
	 * panel's was `clicked`. False for what it does not do now (the editor's key does then)
	 */
	const run = (action: string, clicked = false): boolean => {
		if ((!clicked && !keyboard()) || panel.closed) return false
		// an action of what is made beside the model (`addAction`): `insert:intro` is `insert`'s, given the whole
		const own = actions.get(action.split(':')[0])
		if (own?.(action)) return true
		const now = def()
		const frame = 1 / fps
		switch (action) {
			case 'play':
				return now ? (play(), true) : false
			case 'stop':
				return now ? (stopToIn(), true) : false
			case 'second-back':
				return (seek(Math.round((playhead() - 1) * fps) / fps), true)
			case 'second-on':
				return (seek(Math.round((playhead() + 1) * fps) / fps), true)
			case 'slower':
				return (speedBy(-1), true)
			case 'faster':
				return (speedBy(1), true)
			case 'in':
				return now
					? (setLoopOf({ from: playhead(), ...(loopOf().to !== undefined && loopOf().to! <= playhead() && { to: undefined }) }), true)
					: false
			case 'out':
				return now
					? (setLoopOf({ to: playhead(), ...(loopOf().from !== undefined && loopOf().from! >= playhead() && { from: undefined }) }), true)
					: false
			case 'loop':
				return now ? (setLoopOf({ on: !loopOf().on }), true) : false
			case 'clear-loop':
				return now ? (setLoopOf({}, true), true) : false
			case 'next-line':
				if (!previewing()) return false
				if (preview.ui.line()) return preview.next()
				// no line: a wait of the control lane hears it, as the player's Enter in the game
				if (!preview.held) return false
				preview.input({ kind: 'key', code: 'Enter', key: 'Enter' })
				return true
			case 'play-in-game':
				return now ? (playInGame(), true) : false
			case 'frame-back':
				return (seek(Math.round((playhead() - frame) * fps) / fps), true)
			case 'frame-on':
				return (seek(Math.round((playhead() + frame) * fps) / fps), true)
			case 'marker-back': {
				const before = [...markerTimes()].reverse().find((at) => at < playhead() - 1e-6)
				return (seek(before ?? 0), true)
			}
			case 'marker-on': {
				const next = markerTimes().find((at) => at > playhead() + 1e-6)
				return (seek(next ?? length()), true)
			}
			case 'insert-time':
				// a second at the playhead, or as long as the in and out points are, at the in point
				editDef('Put time in the cinematic', (current) => {
					const { from, to } = loopOf()
					const span = from !== undefined && to !== undefined && to > from ? { from, to } : undefined
					return insertTime(current, span?.from ?? playhead(), span ? span.to - span.from : 1, editOptions()).def
				})
				return true
			case 'remove-time': {
				// the stretch between the in and out points taken out, what is after it closing up
				const loop = loopOf()
				if (loop.from === undefined || loop.to === undefined || loop.to <= loop.from)
					return (editor.say('Set the in and out points (I and O) round the time to take out'), true)
				editDef('Take time out of the cinematic', (current) => removeTime(current, loop.from!, loop.to!, editOptions()).def)
				return true
			}
			case 'problem-on':
				return toProblem(false)
			case 'problem-back':
				return toProblem(true)
			case 'key-back':
			case 'key-on': {
				// the starts and ends of what is on the lanes of what is selected, else of every lane
				const lanes = [...new Set(selection().items.map((ref) => ref.lane))]
				const times = keyTimes(def()!, lanes, editOptions())
				const to = action === 'key-back' ? [...times].reverse().find((at) => at < playhead() - 1e-6) : times.find((at) => at > playhead() + 1e-6)
				return (seek(to ?? (action === 'key-back' ? 0 : length())), true)
			}
			case 'nudge-back':
			case 'nudge-on':
			case 'nudge-second-back':
			case 'nudge-second-on': {
				// what is selected a frame or a second earlier or later: held down, one step of the history
				if (!selectionSize(selection())) return false
				const by = (action.includes('second') ? 1 : frame) * (action.endsWith('back') ? -1 : 1)
				edit('Nudge in the cinematic', (current, picked) => moveSelection(current, picked, by, 0, editOptions()), 'nudge')
				return true
			}
			case 'start':
				return (seek(0), true)
			case 'end':
				return (seek(length()), true)
			case 'zoom-in':
			case 'zoom-out':
			case 'fit':
				return timelineEdit(timelineActionEdit(action, { playhead: playhead(), selection: selection() }))
			case 'fit-section': {
				const section = now && sectionAt(now, playhead(), length())
				if (!section) return false
				const width = box?.clientWidth ?? 800
				const value = Math.min(ZOOM.most, Math.max(ZOOM.least, (width - 40 - GUTTER) / Math.max(0.5, section.to - section.from)))
				zoom.set(value)
				queueMicrotask(() => box && (box.scrollLeft = Math.max(0, section.from * value)))
				return true
			}
			case 'fit-selection': {
				// zoomed to what is selected, from its first start to its last end
				const picked = selection().items.map((ref) => ({ ref, item: now?.lanes.find((lane) => lane.id === ref.lane)?.items[ref.index] }))
				const spans = picked.flatMap(({ ref, item }) => {
					if (!item) return []
					const lane = now!.lanes.find((each) => each.id === ref.lane)!
					return [{ from: item.at, to: itemEnd(item, registry().get(lane.kind)) }]
				})
				if (!spans.length) return false
				const from = Math.min(...spans.map((span) => span.from))
				const to = Math.max(...spans.map((span) => span.to))
				const width = box?.clientWidth ?? 800
				const value = Math.min(ZOOM.most, Math.max(ZOOM.least, (width - 40 - GUTTER) / Math.max(0.5, (to - from) * 1.2)))
				zoom.set(value)
				queueMicrotask(() => box && (box.scrollLeft = Math.max(0, (from - (to - from) * 0.1) * value)))
				return true
			}
			case 'deselect':
				return timelineEdit(timelineActionEdit(action, { playhead: playhead(), selection: selection() }))
		}
		if (!now) return false
		switch (action) {
			case 'key':
				keyCamera()
				return true
			case 'marker':
				edit('Add a marker', (current) => addMarker(current, playhead()))
				return true
			case 'section':
				edit('Sections', (current, picked) => toggleSections(current, picked.markers, playhead()))
				return true
			case 'loop-def':
				edit('The cinematic’s loop', (current, picked) => ({
					def: setDefLoop(current, current.loop ? null : { from: loopOf().from ?? 0, to: loopOf().to }),
					selection: picked
				}))
				return true
			case 'split':
			case 'delete':
			case 'select-all':
				return timelineEdit(timelineActionEdit(action, { playhead: playhead(), selection: selection() }))
			case 'copy':
			case 'cut':
				if (!selectionSize(selection())) return false
				clipboard = copySelection(now, selection())
				if (action === 'cut') edit('Cut from the cinematic', (current, picked) => deleteSelection(current, picked, editOptions()))
				return true
			case 'paste': {
				const copied = clipboard
				if (!copied) return false
				edit('Paste into the cinematic', (current) => paste(current, copied, playhead(), targetLane(), editOptions()))
				return true
			}
			case 'duplicate':
				if (!selectionSize(selection())) return false
				edit('Duplicate in the cinematic', (current, picked) => duplicateSelection(current, picked, undefined, editOptions()))
				return true
		}
		return false
	}
	panel.provide({
		open: async (id: string, at = 0) => {
			await refresh()
			show(id, at)
		},
		run,
		preview,
		playInGame
	})

	// ---- the Inspector of what is selected, and the camera's paths in the scene (E3)

	const inspection: CinematicInspection = {
		editor,
		def,
		selection,
		lanes: registry,
		eases,
		locked,
		edit,
		viewShot,
		pickPoint: (done) => void panel.pick({ pick: (at) => at.ground && done(at.ground), hint: 'Click the map for the point; Esc to stop' })
	}
	/** What is selected here, in the Inspector in the place of the map's selection */
	const inspected = options.inspector?.(inspection)
	const inspect = (opened = false) => {
		if (inspected && def() && !panel.closed) editor.inspect(inspected, { open: opened })
	}
	// as what is selected here changes, and as the panel is used: the Inspector shows it (opened for items selected)
	createEffect(
		on(
			selection,
			(picked) => {
				// opened for it as for the map's selection, where the editor's settings say so
				if (panel.shown()) untrack(() => inspect(picked.items.length > 0 && editor.prefs.inspectorOnSelect))
			},
			{ defer: true }
		)
	)
	createEffect(() => {
		if (!def()) untrack(() => editor.inspect(undefined, { id: 'cinematic' }))
	})
	onCleanup(() => editor.inspect(undefined, { id: 'cinematic' }))

	/** The views and paths of the map by name, as the preview finds them */
	const mapView = (name: string) => {
		const camera = editor.map.cameras.find((each) => each.name === name)
		return camera && { x: camera.x, z: camera.z, distance: camera.distance, yaw: camera.yaw, pitch: camera.pitch }
	}
	const mapPath = (name: string) => editor.map.paths.find((each) => each.name === name)?.points
	/** Pictures of what the camera sees, for the timeline: made off the screen, as they are asked for */
	const thumbs = createCameraThumbs(editor)
	onCleanup(() => thumbs.dispose())
	// the map changed under them: made again as they are asked for
	createEffect(
		on(
			() => editor.changes.of('map'),
			() => thumbs.forget(),
			{ defer: true }
		)
	)
	/** What the camera sees at an item of a camera lane (a key, a clip's start), once the picture is made */
	const cameraThumb = (ref: ItemRef): string | undefined => {
		const lane = def()?.lanes.find((each) => each.id === ref.lane)
		const item = lane?.items[ref.index]
		if (!lane || !item || lane.kind !== 'camera') return undefined
		const pose = cameraPoseAt(lane.items, item.at, mapView, { eases: eases(), path: mapPath })
		return pose && thumbs.of(pose)
	}
	/** The camera lanes' paths on the ground, as they play */
	// (only the cinematic counts: the eases and the lanes are made again as the editor changes, which asking for the
	// scene's clicks does)
	const paths = createMemo(() => {
		const now = def()
		return now ? cameraPaths(now, { view: mapView, path: mapPath, eases: untrack(eases) }) : []
	})
	const hasPaths = createMemo(() => paths().length > 0)
	/**
	 * Whether the Inspector shows this panel's selection: the paths are drawn and dragged in the scene meanwhile, the
	 * drawer slid away too (it floats over the scene, and goes as the scene is pressed)
	 */
	const inspecting = createMemo(() => {
		editor.changes.of('inspected')
		return !!inspected && editor.inspected === inspected && !panel.closed
	})
	/** A point of the map by its name, for a lane's drawing: a point, a region's middle, a unit placed and named */
	const pointNamed = (name: string) => {
		const { map } = editor
		const point = map.points.find((each) => each.name === name)
		if (point) return { x: point.x, z: point.z }
		const object = map.objects.find((each) => each.name === name)
		if (object) return { x: object.x, z: object.z }
		const region = map.regions.find((each) => each.name === name)
		if (!region) return undefined
		// every shape is by its middle (a rectangle's was taken for its corner: half its size off)
		return { x: region.shape.x, z: region.shape.z }
	}
	/** Which of the lanes' items are selected now */
	const selectedNow = () => {
		const pickedNow = new Set(selection().items.map((ref) => `${ref.lane}:${ref.index}`))
		return (ref: ItemRef) => pickedNow.has(`${ref.lane}:${ref.index}`)
	}
	const heightAt = (x: number, z: number) => editor.doc.terrain.heightAt(x, z)
	// the camera's paths: drawn once while the panel's selection is inspected, and drawn again in place as they change (a
	// key dragged: every move of the pointer), not made again with their paints (AU2)
	createEffect(() => {
		if (!hasPaths() || !inspecting()) return
		const color = untrack(registry).get('camera')?.editor?.color ?? '#4f8fd6'
		const look = (): CameraPathLook => ({ heightAt, color, selected: selectedNow() })
		// the stage's lines, said again each frame
		const lines = editor.stage.cameraPaths((run) => editor.screen.onFrame(run))
		createEffect(() => lines.update(paths(), look()))
		onCleanup(() => lines.dispose())
	})
	// what the game's lanes draw of their items in the view (`LaneEditor.draw`): made again as the cinematic changes
	createEffect(() => {
		const now = def()
		const lanes = untrack(registry)
		const drawn = (now?.lanes ?? []).filter((lane) => lanes.get(lane.kind)?.editor?.draw)
		if (!drawn.length || !inspecting()) return
		const selected = selectedNow()
		const stop = panel.draw(
			(lines) => {
				for (const lane of drawn) {
					const laneDef = lanes.get(lane.kind)!
					lane.items.forEach((item, index) => {
						try {
							laneDef.editor!.draw!(item as never, {
								lines,
								selected: selected({ lane: lane.id, index }),
								heightAt,
								point: pointNamed,
								color: laneDef.editor!.color
							})
						} catch (error) {
							panel.failed(error, `the ${laneDef.name} lane's draw`)
						}
					})
				}
			},
			{ onTop: true, hidden: true }
		)
		onCleanup(stop)
	})
	/** A key or a handle of a path dragged on the ground: the def changes as it goes, one step of the history as it is let go of */
	const project = (point: { x: number; z: number }) => {
		const { terrain } = editor.doc
		return editor.picking.project(point.x, terrain.heightAt(point.x, point.z) + 0.35, point.z)
	}
	createEffect(() => {
		if (!hasPaths() || !inspecting()) return
		// asked of the editor, not through the panel: a panel's asking stops as it slides away
		const stop = editor.pickRequests.ask({
			many: true,
			pick: () => {},
			grabs: (at) => {
				const grab = grabAt(paths(), project, at.x, at.y)
				return !!grab && !has('locked', grab.ref.lane)
			},
			grab: (at) => {
				const now = def()
				if (!now) return false
				const grab = grabAt(paths(), project, at.x, at.y)
				if (!grab || has('locked', grab.ref.lane)) return false
				const before = { def: now, selection: selection() }
				const key = paths()
					.flatMap((path) => path.keys)
					.find((each) => each.ref.lane === grab.ref.lane && each.ref.index === grab.ref.index)!
				const from = { ...key.point }
				const moveTo = (ground: { x: number; z: number } | null) => {
					if (!ground) return
					showEdit(grab.part === 'key' ? moveKey(before.def, grab.ref, ground) : moveHandle(before.def, grab.ref, grab.part, ground, from))
				}
				untrack(() => setSelection({ items: [grab.ref], markers: [] }))
				let moved = false
				return {
					move: (to) => {
						moved = true
						moveTo(to.ground)
					},
					drop: (to) => {
						if (!moved) return
						moveTo(to.ground)
						commit(grab.part === 'key' ? 'Move a camera key on the map' : 'Pull a camera key’s handle', before, {
							def: def()!,
							selection: selection()
						})
					},
					cancel: () => put(before)
				}
			}
		})
		onCleanup(stop)
	})

	// ---- what the panel's menus and rows say

	/** What a lane is called: its name, its def's, its kind */
	const laneName = (row: { lane: LaneData; def: LaneDef | undefined }) => row.lane.name ?? row.def?.name ?? row.lane.kind
	const colourOf = (row: LaneRow) => row.def?.editor?.color ?? 'var(--color-muted-foreground)'
	const labelOf = (row: LaneRow, item: LaneItem) => {
		try {
			return row.def?.editor?.label?.(item as never) || row.def?.name || row.lane.kind
		} catch (error) {
			clientLog.debug('editor', `the lane ${row.lane.kind} could not label an item: called by its kind`, { error: errorFields(error) })
			return row.lane.kind
		}
	}
	/** How long an item of an effects lane plays by itself (`itemFxLength`): drawn on its clip */
	const fxLengthOf = (row: LaneRow, item: LaneItem) => itemFxLength(editor, row.def, item)
	/** The key an action of the panel is on now (put elsewhere in the list of every key, it says so), for a tooltip */
	const keyTip = (action: string) => (editor.changes.of('registries'), editor.keys.key(`cinematic.${action}`) || undefined)
	/** What a lane does, as its editor says it, and whether this version plays it yet */
	const laneHint = (lane: LaneDef | undefined, kind: string) => {
		if (!lane)
			return `No lane of the kind "${kind}" is registered: a game's own not handed in (GameView.cinematics.lanes), or a typo. Kept in the file as it is`
		const what = lane.editor?.hint ?? `A lane of the game's own (${kind})`
		return lane.run || lane.sample ? what : `${what}. Kept in the file and drawn here; it plays from a later version`
	}
	/** The lanes that can be added: every kind there is */
	const addLaneItems = (): CinematicMenuItem[] =>
		laneDefs().map((lane) => ({
			label: lane.name,
			hint: laneHint(lane, lane.kind),
			run: () => editDef(`Add a ${lane.name} lane`, (current) => addLane(current, lane.kind).def)
		}))
	/** The ways to make a cinematic: from nothing, from a track of tracks.json, every track at once */
	const newItems = (): CinematicMenuItem[] => [
		{
			label: 'A cinematic with nothing on it…',
			hint: 'Asks for its id (its file is cinematics/<id>.json); add its lanes with Lane, or key the camera with K',
			run: newOne
		},
		...Object.entries(editor.view.tracks ?? {}).map(([name, track], i) => ({
			label: `From ${name} of tracks.json`,
			hint: 'The old track’s camera keys, lines and clips as a camera, a dialog and a units lane. tracks.json stays as it is',
			separator: i === 0,
			run: () => void files.freeId(name.replace(/[^a-z0-9_.-]/gi, '-')).then((id) => create(trackToCinematic(id, track)))
		})),
		...(Object.keys(editor.view.tracks ?? {}).length > 1
			? [
					{
						label: 'Import all of tracks.json',
						hint: 'Every track as a cinematic of its name, once: those made already are left, and tracks.json stays as it is',
						run: importAll
					}
				]
			: [])
	]

	void refresh()

	return {
		editor,
		panel,
		// what is known and open
		registry,
		laneDefs,
		eases,
		ids,
		open,
		def,
		problem,
		selection,
		isPicked,
		setSelection,
		playhead,
		zoom,
		pps,
		fps,
		length,
		span,
		asking,
		setAsking,
		// the lanes, as laid out
		has,
		setFlag,
		locked,
		editOptions,
		rows,
		total,
		shownRows,
		shownFrom,
		shownTo,
		view,
		setView,
		// the files and the history
		refresh,
		reveal,
		show,
		put,
		commit,
		edit,
		editDef,
		showEdit,
		ask,
		create,
		newOne,
		importAll,
		duplicate,
		rename,
		deleteIt,
		// the transport
		player: preview,
		previewOn,
		runHooks,
		previewing,
		playing,
		rate,
		paramsOf,
		params,
		setParam,
		loopOf,
		loopFrom,
		loopTo,
		played,
		viewShot,
		seek,
		pause,
		play,
		stopToIn,
		speedBy,
		playInGame,
		exportVideo,
		exporting,
		markerTimes,
		// the view of the timeline, and the keys
		zoomTo,
		fit,
		keyCamera,
		addOn,
		timelineEdit,
		renameMarker,
		run,
		inspect,
		inspection,
		// what the rows and menus say
		laneName,
		colourOf,
		labelOf,
		fxLengthOf,
		problemsOf,
		cameraThumb,
		keyTip,
		laneHint,
		addLaneItems,
		newItems,
		/** The timeline's scrolling box: what the zoom keeps the time under the pointer in, and the playhead in view */
		attach(scroller: TimelineBox | undefined) {
			box = scroller
		},
		/** The rows scrolled by so many pixels: the list of lanes scrolls them as the timeline does */
		scrollRows(by: number) {
			if (box) box.scrollTop += by
		},
		/**
		 * An action of the panel's done by what is made beside the model, by its id (`run('insert:intro')` is `insert`'s):
		 * false for what it does not do now, which goes on to the model's own. Gives back what takes it away
		 */
		addAction(id: string, does: (action: string) => boolean) {
			actions.set(id, does)
			return () => void (actions.get(id) === does && actions.delete(id))
		},
		/** Mutes lanes in the preview (not the file), or none again: what plays while the camera is recorded */
		mutePreview(lanes: ReadonlySet<string>) {
			setMutedHere(lanes)
		},
		/** Says whether the keyboard is in the panel: its keys count then */
		keys(inPanel: () => boolean) {
			keyboard = inPanel
		}
	}
}

/**
 * The Cinematic panel's model (`createCinematicModel`)
 *
 * @internal
 */
export type CinematicModel = ReturnType<typeof createCinematicModel>
