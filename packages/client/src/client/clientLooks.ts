import type { ModelDef, UnitLook, UnitLooks } from './looks'

/**
 * What the client's looks reach of it: loading models, and drawing a type's entities again
 *
 * @beta
 */
export interface LooksHost {
	/** The models a look is drawn with: its own, its other looks, what it shoots */
	modelsOf(look: UnitLook): ModelDef[]
	/** Settles once these models are loaded, or failed to (and were said) */
	load(models: ModelDef[]): Promise<void>
	/** Draws every entity of a type again, with what its type looks like now */
	redraw(type: string): void
}

/**
 * What unit types look like, while the game runs (`client.looks`, S20): the view's (`GameView.units.looks`) to begin
 * with, a type's changed in code (`set`): a hero in another armour, a building as it is upgraded, a skin picked in
 * the menu. The client's own copy: the view, and other clients of it, are as they were
 *
 * @beta
 */
export class ClientLooks {
	/** The last change asked for each type: a change asked again while the one before loads is the one that is shown */
	private readonly asked = new Map<string, number>()
	private count = 0

	constructor(
		private readonly looks: UnitLooks,
		private readonly host: LooksHost
	) {}

	/** What a type looks like now: nothing for one drawn with the client's own parts */
	get(type: string): UnitLook | undefined {
		return this.looks[type]
	}

	/** The types that have a look */
	types(): string[] {
		return Object.keys(this.looks)
	}

	/**
	 * Changes what a type looks like: its entities are drawn with the new look once its models are loaded (the old one
	 * until then), and what comes later of that type too. `undefined` takes the look away: the client's own parts.
	 * Settles once it is drawn, or once another change of that type asked after it took its place
	 */
	async set(type: string, look: UnitLook | undefined): Promise<void> {
		const asked = ++this.count
		this.asked.set(type, asked)
		if (look) await this.host.load(this.host.modelsOf(look))
		if (this.asked.get(type) !== asked) return
		if (look) this.looks[type] = look
		else delete this.looks[type]
		this.host.redraw(type)
	}
}
