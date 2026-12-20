import type { Cost, ResourceId } from '#engine/defs'
import type { Registry } from '#engine/registry'
import type { AiView } from '#engine/ai/view'

/*
 * The purse (AI plan, B3): the one ledger a computer player spends through. Commands land next tick, so a think that
 * sent a worker to build a barracks still sees the gold in its next picture; and a building is paid for as its builder
 * arrives, not as it is sent. Without a ledger the same gold is spent twice. The purse is rebuilt from the picture at
 * the start of every think (`begin`): the player's resources, less what builders on their way will pay (`promised`),
 * less what is held (`reserve`: a goal's money claim, a want of the build plan saving up for a hall). What is left is
 * `free`, and everything that spends (`spend`) takes it off `free` for the rest of the think. Nothing is carried from
 * one think to the next: a hold belongs to whoever made it and is made again each think while they still want it, so
 * nothing can be promised twice or held for ever.
 *
 * A hold has a priority, as a want does: saving up for a hero does not stop the hall going up, and does stop the
 * footmen. Whoever asks the purse says how important they are (`affords(cost, spare, priority)`), and may spend what
 * is held by anyone less important; a hold spent into is less by that much for the rest of the think.
 */

/**
 * What a computer player has to spend this think (`ai.purse`): its resources less what is promised and held, spent
 * through `spend`. Rebuilt from the picture each think
 *
 * @beta
 */
export class Purse {
	/** What is free to spend now, by resource: less with every `spend` and `reserve` of the think. `view.me.purse` is this */
	free: Cost = {}
	/** What builders on their way to a site will pay as they get there, by resource */
	promised: Cost = {}
	/** What was paid this think (`spend`), by resource: with `promised`, never more than the picture's resources (`ai/checks.ts`) */
	spent: Cost = {}
	/** The resource most things cost (`Registry.currency`): what `affords` keeps `spare` of */
	readonly money: ResourceId
	private holds: Record<string, { cost: Cost; priority: number }> = {}

	constructor(registry: Registry) {
		this.money = registry.currency ?? registry.resources[0]?.id ?? ''
	}

	/**
	 * Starts the think's ledger from the picture: the player's resources, less what its builders on their way will pay
	 * (`promised`). Every hold of the think before is dropped: whoever still wants one makes it again
	 */
	begin(view: AiView): void {
		this.free = { ...view.me.resources }
		this.promised = {}
		this.spent = {}
		this.holds = {}
		const { registry } = view
		for (const entity of view.mine) {
			const own = entity.own
			if (own?.order !== 'build' || !own.build || !registry.units.has(own.build)) continue
			const cost = registry.unit(own.build).cost
			for (const kind in cost) {
				this.promised[kind] = (this.promised[kind] ?? 0) + cost[kind]
				this.free[kind] = (this.free[kind] ?? 0) - cost[kind]
			}
		}
	}

	/** What someone this important may spend: what is free, and what is held by anyone less important */
	available(priority = 0): Cost {
		const sum: Cost = { ...this.free }
		for (const id in this.holds) {
			const hold = this.holds[id]
			if (hold.priority >= priority) continue
			for (const kind in hold.cost) sum[kind] = (sum[kind] ?? 0) + hold.cost[kind]
		}
		return sum
	}

	/** The resource a cost is short of, out of what someone this important may spend: none when it can be paid */
	shortOf(cost: Cost | undefined, priority = 0): ResourceId | undefined {
		const available = this.available(priority)
		for (const kind in cost) if ((available[kind] ?? 0) < cost[kind]) return kind
		return undefined
	}

	/**
	 * Whether a cost can be paid by someone this important, with `spare` of the money left over after it (a luxury
	 * waits for gold to spare): out of what is free, and what is held by anyone less important
	 */
	affords(cost: Cost | undefined, spare = 0, priority = 0): boolean {
		return this.shortOf(cost, priority) === undefined && (this.available(priority)[this.money] ?? 0) >= (cost?.[this.money] ?? 0) + spare
	}

	/**
	 * Pays a cost, for a command sent this think: out of what is free first, then out of what is held by anyone less
	 * important (the least important first), whose holds are less by that much. False, and nothing paid, when it cannot be
	 */
	spend(cost: Cost | undefined, priority = 0): boolean {
		if (this.shortOf(cost, priority) !== undefined) return false
		const lesser = Object.keys(this.holds)
			.filter((id) => this.holds[id].priority < priority)
			.sort((a, b) => this.holds[a].priority - this.holds[b].priority)
		for (const kind in cost) {
			let owed = cost[kind]
			this.spent[kind] = (this.spent[kind] ?? 0) + owed
			const free = this.free[kind] ?? 0
			const fromFree = Math.min(owed, Math.max(0, free))
			this.free[kind] = free - fromFree
			owed -= fromFree
			for (const id of lesser) {
				if (owed <= 0) break
				const held = this.holds[id].cost[kind] ?? 0
				const taken = Math.min(owed, held)
				this.holds[id].cost[kind] = held - taken
				owed -= taken
			}
			// what the lesser holds did not cover goes on the free side, under nothing: `shortOf` said it is there
			if (owed > 0) this.free[kind] = (this.free[kind] ?? 0) - owed
		}
		return true
	}

	/**
	 * Holds a cost aside under a name (a goal's id, a want's) for the rest of the think, with how important the holder
	 * is (0 when left out): what is free is less by it, so that nothing less important spends what is saved up. Made
	 * again each think by whoever still saves; a second hold under the same name replaces the first
	 */
	reserve(id: string, cost: Cost, priority = 0): void {
		this.release(id)
		this.holds[id] = { cost: { ...cost }, priority }
		for (const kind in cost) this.free[kind] = (this.free[kind] ?? 0) - cost[kind]
	}

	/** Lets a hold go: what it held is free again this think */
	release(id: string): void {
		const held = this.holds[id]
		if (!held) return
		delete this.holds[id]
		for (const kind in held.cost) this.free[kind] = (this.free[kind] ?? 0) + held.cost[kind]
	}

	/** What is held under a name */
	reservation(id: string): Readonly<Cost> | undefined {
		return this.holds[id]?.cost
	}

	/** What is held altogether, by resource */
	reserved(): Cost {
		const sum: Cost = {}
		for (const id in this.holds) for (const kind in this.holds[id].cost) sum[kind] = (sum[kind] ?? 0) + this.holds[id].cost[kind]
		return sum
	}

	/** Every hold, by name: what and how important */
	holdings(): Readonly<Record<string, { cost: Readonly<Cost>; priority: number }>> {
		return this.holds
	}

	/** The ledger for the report: what is free, what is promised, what is held and by whom */
	inspect(): PurseReport {
		const held: PurseReport['held'] = {}
		for (const id in this.holds) held[id] = { cost: { ...this.holds[id].cost }, priority: this.holds[id].priority }
		return { free: { ...this.free }, promised: { ...this.promised }, held }
	}
}

/**
 * The purse as the report shows it: what is free, what builders on their way will pay, what is held and by whom, with
 * how important each holder is
 *
 * @beta
 */
export interface PurseReport {
	/** What the player has that nothing holds or has promised */
	free: Cost
	/** What builders on their way will pay */
	promised: Cost
	/** What is held, by the id of the holder, with its cost and how important the holder is */
	held: Record<string, { cost: Cost; priority: number }>
}
