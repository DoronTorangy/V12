import type { EntityView } from '#client/client/GameState'
import type { Hands } from './hands'
import { groundAttack } from '@v12-engine/engine'

/** Whether the screen still knows every one of these. A plain loop: it runs every frame */
export function allKnown(state: { get(id: number): unknown }, ids: readonly number[]): boolean {
	for (const id of ids) if (!state.get(id)) return false
	return true
}

/** Pressing a hero's portrait key twice this fast looks at it */
export const DOUBLE_TAP_TIME = 350

/**
 * What the player has selected, and which of it the command card is about: the first of its types, or the one
 * picked with Tab. Also picking idle workers and heroes, which selects them
 */
export class Selection {
	/** Ids of what is selected, units first, grouped by type */
	ids: number[] = []
	/** The same, as a set: asked every frame whether something is selected */
	readonly idSet = new Set<number>()
	/** Type of the units in the selection that the card is about. The first one in it when not set */
	private activeType?: string

	/** The type of the selected the card is about, when the player picked one (Tab) */
	get active(): string | undefined {
		return this.activeType
	}
	private lastIdle = -1
	private lastHero = { id: -1, time: 0 }
	private isLocked = false

	constructor(private readonly hands: Hands) {}

	/**
	 * Whether the selection is locked: a click or a box on the map leaves it as it is, so a stray click does not lose the
	 * hero the player is controlling. Keys that pick something (a hero's, a group's) still do. It lets go once nothing is
	 * left selected
	 */
	get locked(): boolean {
		return this.isLocked
	}

	set locked(on: boolean) {
		this.isLocked = on && this.ids.length > 0
		this.hands.ui.setSelectionLocked(this.isLocked)
	}

	private setIds(ids: number[]): void {
		this.ids = ids
		this.idSet.clear()
		for (const id of ids) this.idSet.add(id)
	}

	/** What is selected, as far as the screen still knows it */
	entities(): EntityView[] {
		const result: EntityView[] = []
		for (const id of this.ids) {
			const entity = this.hands.state.get(id)
			if (entity) result.push(entity)
		}
		return result
	}

	/** Selected entities the player can give commands to */
	commandable(): EntityView[] {
		return this.entities().filter((entity) => this.hands.state.mayCommand(entity))
	}

	/** Selected entities that can move */
	mobile(): EntityView[] {
		return this.commandable().filter((entity) => entity.def.stats.moveSpeed)
	}

	/** Selected units that attack a spot on the ground rather than fight their way to it */
	artillery(): EntityView[] {
		return this.commandable().filter((entity) => groundAttack(entity.def) >= 0)
	}

	/** Selected units that have the ability */
	casters(ability: string): EntityView[] {
		return this.commandable().filter((entity) => entity.own?.abilities?.some((a) => a.id === ability && a.level > 0))
	}

	/** The selected unit that carries the item */
	carrierOf(item: number): EntityView | undefined {
		return this.commandable().find((entity) => entity.inventory?.some((slot) => slot?.id === item))
	}

	/** Entity that decides which commands are on the card: of the type picked with Tab, else the game's pick, else the first */
	primary(): EntityView | undefined {
		const { state } = this.hands
		if (this.activeType) {
			for (const id of this.ids) {
				const entity = state.get(id)
				if (entity?.def.id === this.activeType) return entity
			}
		}
		const pick = this.hands.view.input?.selection?.primary
		if (pick && this.ids.length > 1) {
			const chosen = pick(this.entities())
			if (chosen) return chosen
		}
		return state.get(this.ids[0])
	}

	/** The hero of the player that the keys are for: the one the card is about, when that is one */
	hero(): EntityView | undefined {
		const primary = this.primary()
		return primary?.def.hero && this.hands.state.mayCommand(primary) ? primary : undefined
	}

	/** The types of what is selected, in the order they are in */
	private subgroups(): string[] {
		return [...new Set(this.commandable().map((entity) => entity.def.id))]
	}

	/** Makes the next type in the selection the one the card is about. Returns false when there is only one */
	cycleSubgroup(backwards = false): boolean {
		const types = this.subgroups()
		if (types.length < 2) return false
		const current = Math.max(types.indexOf(this.primary()?.def.id ?? ''), 0)
		this.activeType = types[(current + (backwards ? types.length - 1 : 1)) % types.length]
		this.hands.modes.reset()
		return true
	}

	/** Makes the type of a selected entity the one the card is about */
	activateSubgroup(id: number): void {
		const entity = this.hands.state.get(id)
		if (!entity || !this.ids.includes(id)) return
		this.activeType = entity.def.id
		this.hands.modes.reset()
	}

	/** Workers of the player with nothing to do, oldest first */
	/** How many workers of the player's stand idle: what the HUD shows, without a list of them */
	idleWorkerCount(): number {
		const { state } = this.hands
		let count = 0
		for (const entity of state.entities.values()) {
			if (state.isMine(entity) && entity.def.harvester && !entity.hidden && entity.own?.orders === 0) count++
		}
		return count
	}

	idleWorkers(): EntityView[] {
		const { state } = this.hands
		const idle: EntityView[] = []
		for (const entity of state.entities.values()) {
			if (!state.isMine(entity) || !entity.def.harvester || entity.hidden) continue
			if (entity.own && entity.own.orders === 0) idle.push(entity)
		}
		return idle.sort((a, b) => a.id - b.id)
	}

	/** Selects the next worker that has nothing to do, and looks at it. With `all` every one of them, without looking */
	selectIdleWorker(all = false): boolean {
		const idle = this.idleWorkers()
		if (idle.length === 0) return false
		if (all) {
			this.select(idle.map((entity) => entity.id))
			return true
		}
		const next = idle.find((entity) => entity.id > this.lastIdle) ?? idle[0]
		this.lastIdle = next.id
		this.select([next.id])
		this.hands.onFocus?.(next.pos)
		return true
	}

	/**
	 * Selects the player's army (`SelectionRules.army`): every unit of theirs that fights, not the workers, nor what is
	 * inside something. Whether there was any
	 */
	selectArmy(): boolean {
		const { state } = this.hands
		const army = this.hands.view.input?.selection?.army ?? isArmy
		const ids: number[] = []
		for (const entity of state.entities.values()) if (state.isMine(entity) && entity.isUnit && !entity.hidden && army(entity)) ids.push(entity.id)
		if (!ids.length) return false
		this.select(ids.sort((a, b) => a - b))
		return true
	}

	/** Selects the hero with that place in the row of portraits. Doing it twice in a row looks at it as well */
	selectHero(index: number): boolean {
		const { state } = this.hands
		const hero = state.me.heroes[index]
		const entity = hero?.alive ? state.get(hero.id) : undefined
		if (!entity) return false
		this.select([entity.id])
		const now = performance.now()
		if (this.lastHero.id === entity.id && now - this.lastHero.time < DOUBLE_TAP_TIME && !entity.hidden) this.hands.onFocus?.(entity.pos)
		this.lastHero = { id: entity.id, time: now }
		return true
	}

	/** Selects these, or with `add` adds them to what is selected (or takes one out that is in it already) */
	select(ids: number[], options: { add?: boolean } = {}): void {
		const { state } = this.hands
		let next = ids
		if (options.add) {
			const current = this.commandable().map((entity) => entity.id)
			const adding = ids.filter((id) => {
				const entity = state.get(id)
				return !!entity && state.mayCommand(entity)
			})
			if (adding.length === 1 && current.includes(adding[0])) next = current.filter((id) => id !== adding[0])
			else next = [...new Set([...current, ...adding])]
		}
		// heroes first, units before buildings, grouped by type, so the card follows the most useful selection. Or as the game orders it
		const rules = this.hands.view.input?.selection
		const order = (id: number) => {
			const entity = state.get(id)!
			return (entity.def.hero ? -1000 : 0) + (entity.isUnit ? 0 : 1000) + (entity.def.attacks?.length && entity.isUnit ? 0 : 100)
		}
		next = next.filter((id) => state.get(id))
		if (rules?.order) next.sort((a, b) => rules.order!(state.get(a)!, state.get(b)!) || a - b)
		else next.sort((a, b) => order(a) - order(b) || state.get(a)!.def.id.localeCompare(state.get(b)!.def.id) || a - b)
		if (rules?.max !== undefined) next = next.slice(0, rules.max)
		this.setIds(next)
		// as the game's rule has it for what is selected now (a hero alone, say), else as it was while something is
		this.locked = rules?.locked ? rules.locked(this.entities()) : this.isLocked
		this.activeType = undefined
		this.hands.shop.close()
		this.hands.modes.reset()
		this.hands.onSelectionChanged?.(next)
	}

	/** Drops what the player no longer knows about from the selection: dead, or out of sight */
	prune(): void {
		const { state } = this.hands
		// most frames nothing is gone: nothing new is made then
		if (allKnown(state, this.ids)) return
		const known = this.ids.filter((id) => state.get(id))
		this.setIds(known)
		if (known.length === 0) {
			this.hands.modes.reset()
			this.locked = false
		}
		if (this.activeType && !known.some((id) => state.get(id)!.def.id === this.activeType)) this.activeType = undefined
		this.hands.onSelectionChanged?.(known)
	}
}

/** What a player's army is, where the game says nothing (`SelectionRules.army`): its units that do not gather */
const isArmy = (entity: EntityView) => !entity.def.harvester
