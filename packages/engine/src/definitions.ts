/**
 * One kind of definition of a game's, by key (`Definitions`): its unit types, its abilities, its buffs... What every
 * kind of a registry is, so that each is defined, found, listed and replaced the one way, and a tool that walks every
 * kind (the Data panel, mods, saves) walks one list (`Registry.kinds`)
 */

/** The last `Definitions.version` handed out: one count for every registry, so that two never share a version */
let versions = 0

/**
 * The definitions of one kind, by key: in the order they were defined, one of a key defined again in the place of the
 * one before it
 *
 * @beta
 */
export class Definitions<T> {
	private readonly byKey = new Map<string, T>()
	/**
	 * A number that changes whenever a definition is defined, defined again or taken out: what keeps something worked
	 * out of them (the flags of an entity's buffs) can tell it is out of date
	 */
	readonly version: number = ++versions

	constructor(
		/** What one is called, for what is said of one there is not: `unit type`, `ability` */
		readonly kind: string,
		/** Its key: the id, or an order's or a command's type */
		private readonly keyOf: (def: T) => string = (def) => (def as { id: string }).id,
		/** What a definition must be to be taken: throws for one that is not */
		private readonly check?: (def: T) => void
	) {}

	/** Takes a definition, in the place of the one of its key where there is one */
	define(def: T): this {
		this.check?.(def)
		this.byKey.set(this.keyOf(def), def)
		this.changed()
		return this
	}

	/** Takes the definition of a key out: false for one there is not */
	remove(key: string): boolean {
		this.changed()
		return this.byKey.delete(key)
	}

	/** The definition of a key: throws for one there is not */
	get(key: string): T {
		const def = this.byKey.get(key)
		if (def === undefined) throw new Error(`Unknown ${this.kind} "${key}"`)
		return def
	}

	/** The definition of a key, or nothing for one there is not */
	find(key: string): T | undefined {
		return this.byKey.get(key)
	}

	has(key: string): boolean {
		return this.byKey.has(key)
	}

	/** Every definition, in the order they were defined */
	all(): T[] {
		return [...this.byKey.values()]
	}

	/** Every key, in the order they were defined */
	keys(): string[] {
		return [...this.byKey.keys()]
	}

	get size(): number {
		return this.byKey.size
	}

	private changed(): void {
		;(this as { version: number }).version = ++versions
	}

	/** Takes another's definitions over its own: those it has that the other has not are kept */
	takeFrom(other: Definitions<T>): void {
		for (const [key, def] of other.byKey) this.byKey.set(key, def)
		this.changed()
	}
}
