/*
 * The sounds of grass on fire, made in code (`SoundPlayer.make`, by the names `foliage-fire` and `foliage-catch`): a
 * crackle that loops, and the whoosh of a cell catching. A game's own of another name takes their place
 * (`FoliageFireLook.sound`, `catches`).
 */

/**
 * The roar and crackle of grass burning, made in code: a low rumble of noise under pops and snaps at random, two
 * seconds that loop without a seam (the rumble's filter run round the loop once before it is written)
 *
 * @internal
 */
export function fireCrackleSound(context: BaseAudioContext): AudioBuffer {
	const rate = context.sampleRate
	const length = Math.floor(rate * 2)
	const buffer = context.createBuffer(1, length, rate)
	const out = buffer.getChannelData(0)
	// the rumble: noise low-passed twice, its filter warmed over the loop first so that its end meets its start
	let low = 0
	let lower = 0
	for (let pass = 0; pass < 2; pass++)
		for (let i = 0; i < length; i++) {
			low += (Math.random() * 2 - 1 - low) * 0.06
			lower += (low - lower) * 0.08
			if (pass === 1) out[i] = lower * 2.2
		}
	// the snaps: short bursts of bright noise that die away at once, some loud and most quiet
	const snaps = Math.floor(2 * 38)
	for (let n = 0; n < snaps; n++) {
		const at = Math.floor(Math.random() * length)
		const loud = 0.15 + Math.random() ** 3 * 0.75
		const fall = rate * (0.002 + Math.random() * 0.01)
		let previous = 0
		for (let k = 0; k < fall * 6; k++) {
			const noise = Math.random() * 2 - 1
			// a high-pass: a crack, not a thud
			const bright = noise - previous
			previous = noise
			out[(at + k) % length] += bright * loud * Math.exp(-k / fall)
		}
	}
	return buffer
}

/**
 * The whoosh of a cell of grass catching fire, made in code: noise swelling and falling over a third of a second, its
 * pitch rising as it goes. A different one every time it is made
 *
 * @internal
 */
export function fireCatchSound(context: BaseAudioContext): AudioBuffer {
	const rate = context.sampleRate
	const length = Math.floor(rate * 0.38)
	const buffer = context.createBuffer(1, length, rate)
	const out = buffer.getChannelData(0)
	let low = 0
	for (let i = 0; i < length; i++) {
		const t = i / length
		// the filter opens as it goes: a rush that brightens
		low += (Math.random() * 2 - 1 - low) * (0.04 + 0.3 * t)
		const envelope = Math.min(1, t / 0.25) * Math.exp(-Math.max(0, t - 0.25) / 0.18)
		out[i] = low * envelope * 1.6
	}
	return buffer
}
