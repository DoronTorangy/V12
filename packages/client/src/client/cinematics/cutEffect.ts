import type { Cut } from '#client/client/cinematic'
import type { FxHandle } from '#client/client/fx/types'
import type { Stop } from './lanes'

/**
 * Plays an effect for a lane's item (the effects lane's, the units lane's `fx`): held while the cinematic is paused (what
 * was alive stands in the air, and goes on as it plays again), and, where the item `lasts`, played again each time it
 * ends by itself, until the item is over. What it gives back stops it: a seek, the item's end, the cinematic's (at once
 * while the cinematic is paused: a scrub leaves nothing of it). Nothing
 * when it did not play (an effect the game has not)
 *
 * @beta
 */
export function playCutFx(cut: Cut, play: () => FxHandle | undefined, options: { lasts?: boolean } = {}): Stop | undefined {
	const { clock } = cut
	let handle = play()
	if (!handle) return undefined
	let stopped = false
	const begun = (played: FxHandle) => {
		played.hold(clock.paused)
		if (!options.lasts) return
		void played.done.then(() => {
			if (stopped || handle !== played) return
			handle = play()
			if (handle) begun(handle)
		})
	}
	begun(handle)
	const unpause = clock.onPause((paused) => handle?.hold(paused))
	return () => {
		stopped = true
		unpause()
		// stopped while paused (a scrub): gone at once, nothing of it left standing; else as the effect stops
		handle?.stop(clock.paused ? { mode: 'at-once' } : undefined)
	}
}
