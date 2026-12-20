import { hasPack, MAP_RULES_KEY, type MissionActionData, type MissionRule, MISSION_RULES } from '@v12-engine/engine'
import type { AiConditionData } from '@v12-engine/engine/ai'
import type { EditorClient } from '#editor/editor/EditorClient'

/**
 * What the rules part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type RulesHost = Pick<EditorClient, 'edit' | 'map' | 'registry' | 'view' | 'objectives' | 'checks'>

/** The kinds of action a rule may do, as the panel lists them */
export const RULE_ACTIONS = ['objective', 'say', 'cinematic', 'spawn', 'tell', 'relation', 'timer', 'win', 'lose'] as const

/** The kind of an action, by its one key: none for data that is no action */
export const actionKindOf = (action: unknown): (typeof RULE_ACTIONS)[number] | undefined => {
	if (typeof action !== 'object' || action === null) return undefined
	const keys = Object.keys(action)
	return keys.length === 1 && (RULE_ACTIONS as readonly string[]).includes(keys[0]) ? (keys[0] as (typeof RULE_ACTIONS)[number]) : undefined
}

/**
 * A rule as the map keeps it, from whatever the list holds: what it lacks empty (no id, no condition), for the Rules
 * panel to show and the map's checks to say (`checkMissionRules`)
 */
function asKept(each: unknown): MissionRule {
	const kept = (typeof each === 'object' && each !== null ? each : {}) as Partial<MissionRule>
	return {
		id: typeof kept.id === 'string' ? kept.id : '',
		when: (typeof kept.when === 'object' && kept.when !== null ? kept.when : {}) as AiConditionData,
		do: Array.isArray(kept.do) ? [...kept.do] : [],
		...(kept.once !== undefined && { once: kept.once === true }),
		...(typeof kept.every === 'number' && { every: kept.every }),
		...(typeof kept.as === 'number' && { as: kept.as })
	}
}

/** A rule as it is written: without what is at its default (not once, no every, asked as the first person) */
function written(rule: MissionRule): MissionRule {
	return {
		id: rule.id,
		when: rule.when,
		do: rule.do,
		...(rule.once && { once: true }),
		...(rule.every !== undefined && rule.every > 0 && { every: rule.every }),
		...(rule.as !== undefined && { as: rule.as })
	}
}

/**
 * The map's rules (campaign plan MS1): a list kept in its data (`GameMap.data.rules`, `MissionRule`) that the mission
 * rules pack runs (`missionRules`): each `when` a condition of the computer players' language holds, `do` its actions.
 * Each change one step of the history. What the Rules panel does, in code; the names it offers (the map's regions and
 * objectives, the game's prefabs and cinematics, the view's speakers) are here too
 *
 * A part of the editor, as it gives it (`editor.rules`)
 *
 * @beta
 */
export class EditorRules {
	/** @internal */
	constructor(private readonly host: RulesHost) {}

	/** The map's rules, in their order, as it keeps them: one with no id or no condition too */
	list(): MissionRule[] {
		const kept = this.host.map.data[MAP_RULES_KEY]
		return Array.isArray(kept) ? kept.map(asKept) : []
	}

	/** Whether the game runs the map's rules: it has the mission rules pack (`missionRules`) */
	run(): boolean {
		return hasPack(this.host.registry.module, MISSION_RULES)
	}

	/** The place of a rule in the list, by its place or by its id (the first with it): -1 for none */
	indexOf(which: number | string): number {
		const list = this.list()
		if (typeof which === 'number') return which >= 0 && which < list.length ? which : -1
		return list.findIndex((rule) => rule.id === which)
	}

	/**
	 * Adds a rule at the end: fired once, when a region of the map has a unit in it (the first region, else after a
	 * second), doing nothing yet, with an id of its own (`rule.<n>`); or what `rule` says of it. Gives back its place
	 */
	add(rule: Partial<MissionRule> = {}): number {
		const list = this.list()
		const ids = new Set(list.map((each) => each.id))
		let n = list.length + 1
		while (ids.has(`rule.${n}`)) n++
		const region = this.host.map.regions[0]?.name
		const when: AiConditionData = region ? { region: { name: region } } : { time: { after: 1 } }
		const added = asKept({ id: `rule.${n}`, when, do: [], once: true, ...rule })
		this.write([...list, added], 'Add a rule')
		return list.length
	}

	/** Changes a rule, by its place or its id: `every: undefined` takes away its repeating, `as: undefined` asks it as the first person again */
	set(which: number | string, change: Partial<MissionRule>): void {
		const index = this.indexOf(which)
		if (index < 0) return
		const list = this.list()
		list[index] = asKept({ ...list[index], ...change })
		this.write(list, `Change the rule ${list[index].id || index + 1}`)
	}

	/** Changes one action of a rule, by their places: what kind it is, or its fields */
	setAction(which: number | string, at: number, action: MissionActionData): void {
		const index = this.indexOf(which)
		if (index < 0) return
		const list = this.list()
		if (at < 0 || at >= list[index].do.length) return
		list[index] = { ...list[index], do: list[index].do.map((each, i) => (i === at ? action : each)) }
		this.write(list, `Change an action of the rule ${list[index].id || index + 1}`)
	}

	/** Adds an action to a rule, at the end: the one given, else an objective of the map's given (the first by a rule, else the first) */
	addAction(which: number | string, action?: MissionActionData): void {
		const index = this.indexOf(which)
		if (index < 0) return
		const list = this.list()
		list[index] = { ...list[index], do: [...list[index].do, action ?? this.firstAction()] }
		this.write(list, `Add an action to the rule ${list[index].id || index + 1}`)
	}

	/** Takes an action away from a rule, by its place */
	removeAction(which: number | string, at: number): void {
		const index = this.indexOf(which)
		if (index < 0) return
		const list = this.list()
		if (at < 0 || at >= list[index].do.length) return
		list[index] = { ...list[index], do: list[index].do.filter((_each, i) => i !== at) }
		this.write(list, `Remove an action of the rule ${list[index].id || index + 1}`)
	}

	/** Takes a rule away, by its place or its id */
	remove(which: number | string): void {
		const index = this.indexOf(which)
		if (index < 0) return
		const list = this.list()
		const [gone] = list.splice(index, 1)
		this.write(list, `Remove the rule ${gone.id || index + 1}`)
	}

	/** Moves a rule to another place in the list: the order they are checked in */
	move(from: number, to: number): void {
		const list = this.list()
		if (!list[from] || to < 0 || to >= list.length || to === from) return
		const [moved] = list.splice(from, 1)
		list.splice(to, 0, moved)
		this.write(list, 'Reorder the rules')
	}

	/** An action of each kind as it starts out, with the map's and the game's first names in it */
	blank(kind: (typeof RULE_ACTIONS)[number]): MissionActionData {
		const objective = this.host.objectives.list().find((each) => each.at === 'rule')?.id ?? this.host.objectives.list()[0]?.id ?? ''
		const players = this.host.map.players
		const computer = players.find((player) => player.controller === 'computer')?.id ?? players[1]?.id ?? players[0]?.id ?? 1
		switch (kind) {
			case 'objective':
				return { objective: { id: objective } }
			case 'say':
				return { say: { speaker: this.speakers()[0] ?? '', text: '' } }
			case 'cinematic':
				return { cinematic: { id: this.cinematics()[0] ?? '' } }
			case 'spawn':
				return { spawn: { prefab: this.prefabs()[0]?.id ?? '', at: this.places()[0] ?? { x: 0, z: 0 }, owner: computer } }
			case 'tell':
				return { tell: { computer, word: 'attack' } }
			case 'relation':
				return { relation: { a: players[0]?.id ?? 1, b: computer, how: 'enemy' } }
			case 'timer':
				return { timer: { id: 'timer', seconds: 60 } }
			case 'win':
				return { win: true }
			case 'lose':
				return { lose: true }
		}
	}

	private firstAction(): MissionActionData {
		return this.blank('objective')
	}

	/** The places of the map a rule may name: its points and regions, and what is placed and named, in that order */
	places(): string[] {
		const { map } = this.host
		return [
			...map.points.map((point) => point.name),
			...map.regions.map((region) => region.name),
			...map.objects.flatMap((object) => (object.name ? [object.name] : []))
		]
	}

	/** The game's prefabs a rule may spawn, by id and name */
	prefabs(): { id: string; name: string }[] {
		return this.host.registry.prefabs.all().map((prefab) => ({ id: prefab.id, name: prefab.name ?? prefab.id }))
	}

	/** The cinematics a rule may play: the view's, and those there are files of */
	cinematics(): string[] {
		return [...new Set([...Object.keys(this.host.view.cinematics?.defs ?? {}), ...this.host.checks.cinematics.ids()])].sort()
	}

	/** The speakers of the view's (`GameView.cinematics.speakers`) a line may be said by */
	speakers(): string[] {
		return Object.keys(this.host.view.cinematics?.speakers ?? {})
	}

	private write(list: MissionRule[], name: string): void {
		this.host.edit((map) => map.info.setData(MAP_RULES_KEY, list.length ? list.map(written) : undefined), name)
	}
}
