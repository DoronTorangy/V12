/**
 * Small seeded PRNG (mulberry32). The simulation never touches Math.random so runs are reproducible.
 *
 * @beta
 */
export class Rng {
	private state: number

	constructor(seed: number) {
		this.state = seed >>> 0
	}

	/** Float in [0, 1) */
	next(): number {
		this.state = (this.state + 0x6d2b79f5) >>> 0
		let t = this.state
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}

	/** Where it is in its sequence, for a save. `restore` with it carries on with the very same numbers */
	save(): number {
		return this.state
	}

	/** Sets the generator's state to one taken by `save`, so it goes on with the very same numbers */
	restore(state: number): void {
		this.state = state >>> 0
	}

	/** A float in [min, max), drawn from the sequence */
	range(min: number, max: number): number {
		return min + (max - min) * this.next()
	}

	/** Integer in [min, max] */
	int(min: number, max: number): number {
		return Math.floor(this.range(min, max + 1))
	}
}
