import { type Ease, ease as curves } from '#client/client/viewTimers'

/**
 * The eases a cinematic may name (cinematic plan B1): how a key is reached, how a shot accelerates. An ease is a curve
 * from 0 to 1: given how far along the time is, it says how far along the move is. Straight (`linear`) moves at one
 * speed and stops dead; `inOutQuad` starts and ends gently, as a real camera operator does; `outBack` goes a little
 * past and settles. A def names one by its name (`"ease": "inOutCubic"`); code may hand a function. The client's own
 * are the curves of `viewTimers.ease`, registered as the game starts (`kit.eases`); a game adds its own
 * (`GameView.cinematics.eases`, or `kit.eases.add` in code), and one of a name already there takes its place
 *
 * @beta
 */
export class EaseRegistry {
	private readonly eases = new Map<string, Ease>()

	constructor(eases: Record<string, Ease> = curves) {
		for (const [name, ease] of Object.entries(eases)) this.add(name, ease)
	}

	/** Registers an ease under a name, replacing one of that name */
	add(name: string, ease: Ease): void {
		this.eases.set(name, ease)
	}

	/** The ease of a name, or nothing for one not known */
	get(name: string): Ease | undefined {
		return this.eases.get(name)
	}

	/** Whether an ease of that name is registered */
	has(name: string): boolean {
		return this.eases.has(name)
	}

	/**
	 * The ease something names: a function as it is; a name's, or straight for a name not known (the def's key is still
	 * reached, in a straight line) or none
	 */
	of(ease: Ease | string | undefined): Ease {
		if (typeof ease === 'function') return ease
		return (ease ? this.eases.get(ease) : undefined) ?? curves.linear
	}

	/** Every name, in the order they were added: what the editor's Ease field offers */
	names(): string[] {
		return [...this.eases.keys()]
	}
}
