import { type Accessor, createSignal } from 'solid-js'
import type { PlayerId, PlayerState, Registry, ScoreLineState, ScoreState, ScoreStatDef } from '@v12-engine/engine'
import { formatNumber } from './formatNumber'

/**
 * How the game shows its score (`GameView.hud.score`, `client.score.look`). What is counted, and who is told it, is the
 * rules' (`RuleSettings.score`); this is how the screen puts it. The client's score screen is the HUD's part `score`
 * (hide it, or put a game's own in its place): opened from the end of the game, the pause menu, or in code
 *
 * @beta
 */
export interface ScoreLook {
	/**
	 * What the screen at the end of a game does with the score: a `button` to open it (when left out), `open` it at
	 * once, or `none`
	 */
	atEnd?: 'button' | 'open' | 'none'
	/** Whether the pause menu has a line that shows the score (Score): yes when left out */
	menu?: boolean
	/** Words in the place of a stat's label, by its id */
	labels?: Record<string, string>
	/** How a number reads, in the place of the stat's `format`: `undefined` leaves it to the client */
	format?: (stat: ScoreStatDef, value: number) => string | undefined
	/** The stats the graph offers, in order: those on the timeline when left out */
	graph?: string[]
	/** The tabs left out, by category id (`combat`), or `graph` */
	hide?: string[]
}

/**
 * A tab of the score screen: a category of stats, or the graph
 *
 * @beta
 */
export interface ScoreTab {
	/** A stat category's id, or `graph` */
	id: string
	/** What the tab says */
	label: string
}

/**
 * The score as this screen is told it (`client.score`): the numbers (`state`, a signal), the timeline (`line`), what
 * each stat is (`stats`, from the game's rules), read by player, by team, by type, and written as the game wants
 * (`format`); heard of as it changes (`on`); and the score screen opened and closed (`show`, `hide`, `shown`)
 *
 * @beta
 */
export class ClientScore {
	private readonly told = createSignal<ScoreState | undefined>(undefined)
	private readonly toldLine = createSignal<ScoreLineState | undefined>(undefined)
	private readonly open = createSignal<string | false>(false)
	private readonly listeners = new Set<(state: ScoreState | undefined) => void>()
	/** How the game shows it (`GameView.hud.score`), changed while it runs */
	look: ScoreLook

	constructor(
		private readonly registry: Registry,
		private readonly known: () => ReadonlyMap<PlayerId, PlayerState>,
		look: ScoreLook = {}
	) {
		this.look = look
	}

	/** The numbers this screen was last told: of the players it may see, as the rules say. A signal */
	get state(): Accessor<ScoreState | undefined> {
		return this.told[0]
	}

	/** The timeline this screen was last told. A signal */
	get line(): Accessor<ScoreLineState | undefined> {
		return this.toldLine[0]
	}

	/** Whether the game counts a score at all (`RuleSettings.score`) */
	get counted(): boolean {
		return this.registry.score !== null
	}

	/** Takes what the last snapshot said: the client's frame does, with the very objects the session keeps while nothing changed */
	take(state: ScoreState | undefined, line: ScoreLineState | undefined): void {
		if (line !== this.toldLine[0]()) this.toldLine[1](() => line)
		if (state === this.told[0]()) return
		this.told[1](() => state)
		for (const listener of this.listeners) listener(state)
	}

	/** Hears each new telling of the numbers. Returns what stops it */
	on(listener: (state: ScoreState | undefined) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** The stats of the game, in order: those it hides (`hidden`) too when asked */
	stats(options: { hidden?: boolean } = {}): readonly ScoreStatDef[] {
		const stats = this.registry.score?.stats ?? []
		return options.hidden ? stats : stats.filter((stat) => !stat.hidden)
	}

	/** A stat by id */
	stat(id: string): ScoreStatDef | undefined {
		return this.registry.score?.byId.get(id)
	}

	/** The tabs of the score screen: the categories in the rules' order, then the graph where there is a timeline; less what the look hides */
	tabs(): ScoreTab[] {
		const hide = new Set(this.look.hide ?? [])
		const tabs = (this.registry.score?.categories ?? []).filter((category) => !hide.has(category.id)).map(({ id, label }) => ({ id, label }))
		if (!hide.has('graph') && this.graphStats().length) tabs.push({ id: 'graph', label: 'Graph' })
		return tabs
	}

	/** The stats the graph offers: as the look says, or those on the timeline */
	graphStats(): ScoreStatDef[] {
		const ids =
			this.look.graph ??
			this.stats()
				.filter((stat) => stat.timeline)
				.map((stat) => stat.id)
		return ids.flatMap((id) => {
			const stat = this.stat(id)
			return stat ? [stat] : []
		})
	}

	/** The players told of, by team then id, with their names and colours as this screen has them */
	players(): PlayerState[] {
		const state = this.state()
		const known = this.known()
		return (state?.players ?? [])
			.flatMap((id) => {
				const player = known.get(id)
				return player ? [player] : []
			})
			.sort((a, b) => a.team - b.team || a.id - b.id)
	}

	/** A player's number of a stat, as last told: 0 for one not counted, undefined for a player not told of */
	get(player: PlayerId, id: string): number | undefined {
		const state = this.state()
		if (!state?.players.includes(player)) return undefined
		return state.values[id]?.[player] ?? 0
	}

	/** A player's numbers of a stat kept by type, by type */
	byType(player: PlayerId, id: string): Readonly<Record<string, number>> {
		return this.state()?.types?.[id]?.[player] ?? {}
	}

	/** A team's number of a stat, of its players told of: added up, or the most or the least of them for `max` and `min` */
	team(team: number, id: string): number {
		const kind = this.stat(id)?.kind
		let total: number | undefined
		for (const player of this.players()) {
			if (player.team !== team) continue
			const value = this.get(player.id, id) ?? 0
			total = total === undefined ? value : kind === 'max' ? Math.max(total, value) : kind === 'min' ? Math.min(total, value) : total + value
		}
		return total ?? 0
	}

	/** A player's timeline of a stat: its points' times in seconds, and the number at each */
	timeline(player: PlayerId, id: string, tickRate = 30): { seconds: number[]; values: number[] } {
		const line = this.line()
		return { seconds: (line?.ticks ?? []).map((tick) => tick / tickRate), values: line?.values[id]?.[player] ?? [] }
	}

	/** What a stat is called: the look's words, its label, or its id */
	label(stat: ScoreStatDef | string): string {
		const def = typeof stat === 'string' ? this.stat(stat) : stat
		const id = typeof stat === 'string' ? stat : stat.id
		return this.look.labels?.[id] ?? def?.label ?? id
	}

	/** A number of a stat as it reads: as the look says, else by the stat's `format` */
	format(stat: ScoreStatDef | string, value: number): string {
		const def = typeof stat === 'string' ? this.stat(stat) : stat
		const own = def && this.look.format?.(def, value)
		if (own !== undefined) return own
		return formatScore(def?.format, value)
	}

	/** The tab the score screen shows, or false while it is closed. A signal */
	get shown(): Accessor<string | false> {
		return this.open[0]
	}

	/** Opens the score screen, at a tab (its first when left out). Nothing in a game that counts no score */
	show(tab?: string): void {
		if (!this.counted) return
		this.open[1](tab ?? this.tabs()[0]?.id ?? 'other')
	}

	/** Closes the score screen */
	hide(): void {
		this.open[1](false)
	}

	/** Opens the score screen where it is closed, closes it where it is open */
	toggle(): void {
		if (this.open[0]()) this.hide()
		else this.show()
	}
}

/**
 * A number as a stat's format writes it: whole (with thousands marked), with one decimal, a percent, or minutes and seconds
 *
 * @beta
 */
export function formatScore(format: ScoreStatDef['format'], value: number): string {
	switch (format) {
		case 'decimal':
			return formatNumber(value, 1)
		case 'percent':
			return `${Math.round(value * 100)}%`
		case 'time': {
			const seconds = Math.max(Math.round(value), 0)
			return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
		}
		default:
			return formatNumber(value)
	}
}
