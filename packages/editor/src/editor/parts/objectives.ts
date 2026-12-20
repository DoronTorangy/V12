import { hasPack, MAP_OBJECTIVES, MAP_OBJECTIVES_KEY, type MapObjective, type MessageRef, toMessage } from '@v12-engine/engine'
import type { ObjectiveInfo } from '@v12-engine/client'
import { wordsFor } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'

/**
 * What the objectives part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type ObjectivesHost = Pick<EditorClient, 'edit' | 'map' | 'registry' | 'view'>

/**
 * An objective as the map keeps it, from whatever the list holds: what it lacks empty (no id, no words), for the
 * Objectives panel to show and the map's checks to say (`checkMapObjectives`)
 */
function asKept(each: unknown): MapObjective {
	const kept = (typeof each === 'object' && each !== null ? each : {}) as Partial<MapObjective>
	return {
		id: typeof kept.id === 'string' ? kept.id : '',
		text: kept.text ?? '',
		...(kept.detail !== undefined && { detail: kept.detail }),
		...(kept.required === false && { required: false }),
		at: kept.at === 'rule' ? 'rule' : 'start'
	}
}

/** An objective as it is written: without what is at its default (required, no more about it) */
function written(objective: MapObjective): MapObjective {
	const detail = objective.detail === undefined || toMessage(objective.detail).key === '' ? undefined : objective.detail
	return {
		id: objective.id,
		text: objective.text,
		...(detail !== undefined && { detail }),
		...(objective.required === false && { required: false }),
		at: objective.at
	}
}

/**
 * The map's objectives (campaign plan EQ3): a list kept in its data (`GameMap.data.objectives`, `MapObjective`) that
 * the map objectives pack gives (`mapObjectives`): at the start to every player a person plays, or by a rule by id.
 * Each change one step of the history. What the Objectives panel does, in code; `questLog` is what its preview shows
 *
 * A part of the editor, as it gives it (`editor.objectives`)
 *
 * @beta
 */
export class EditorObjectives {
	/** @internal */
	constructor(private readonly host: ObjectivesHost) {}

	/** The map's objectives, in the order it gives them, as it keeps them: one with no id or no words too */
	list(): MapObjective[] {
		const kept = this.host.map.data[MAP_OBJECTIVES_KEY]
		return Array.isArray(kept) ? kept.map(asKept) : []
	}

	/** Whether the game gives the map's objectives: it has the map objectives pack (`mapObjectives`) */
	given(): boolean {
		return hasPack(this.host.registry.module, MAP_OBJECTIVES)
	}

	/** The place of an objective in the list, by its place or by its id (the first with it): -1 for none */
	indexOf(which: number | string): number {
		const list = this.list()
		if (typeof which === 'number') return which >= 0 && which < list.length ? which : -1
		return list.findIndex((objective) => objective.id === which)
	}

	/**
	 * Adds an objective at the end: given at the start, with an id of its own (`objective.<n>`) and words to change, or
	 * what `objective` says of it. Gives back its place
	 */
	add(objective: Partial<MapObjective> = {}): number {
		const list = this.list()
		const ids = new Set(list.map((each) => each.id))
		let n = list.length + 1
		while (ids.has(`objective.${n}`)) n++
		const added = asKept({ id: `objective.${n}`, text: 'New objective', at: 'start', ...objective })
		this.write([...list, added], 'Add an objective')
		return list.length
	}

	/** Changes an objective, by its place or its id: `detail: undefined` takes away what more it says */
	set(which: number | string, change: Partial<MapObjective>): void {
		const index = this.indexOf(which)
		if (index < 0) return
		const list = this.list()
		list[index] = asKept({ ...list[index], ...change })
		this.write(list, `Change the objective ${list[index].id || index + 1}`)
	}

	/** Takes an objective away, by its place or its id */
	remove(which: number | string): void {
		const index = this.indexOf(which)
		if (index < 0) return
		const list = this.list()
		const [gone] = list.splice(index, 1)
		this.write(list, `Remove the objective ${gone.id || index + 1}`)
	}

	/** Moves an objective to another place in the list: the order they are given and shown in */
	move(from: number, to: number): void {
		const list = this.list()
		if (!list[from] || to < 0 || to >= list.length || to === from) return
		const [moved] = list.splice(from, 1)
		list.splice(to, 0, moved)
		this.write(list, 'Reorder the objectives')
	}

	/** What words say, in the view's: a message key the game has words for (`GameView.hud.messages`), else as it is */
	words(text: MessageRef | undefined): string {
		if (text === undefined || toMessage(text).key === '') return ''
		return wordsFor(toMessage(text), this.host.registry, this.host.view.hud?.messages)
	}

	/** The map's objectives as the quest log shows them once given (`QuestLog`): open, in the view's words */
	questLog(): ObjectiveInfo[] {
		return this.list().map((objective) => ({
			id: objective.id,
			text: this.words(objective.text) || '(no words)',
			required: objective.required !== false,
			status: 'open' as const,
			...(objective.detail !== undefined && this.words(objective.detail) && { detail: this.words(objective.detail) })
		}))
	}

	private write(list: MapObjective[], name: string): void {
		this.host.edit((map) => map.info.setData(MAP_OBJECTIVES_KEY, list.length ? list.map(written) : undefined), name)
	}
}
