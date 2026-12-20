/**
 * Where a sound is placed for the ear (`Hearing.mode`): to a side of the listener (`stereo`: a `StereoPannerNode`, the
 * default) or at a place around the head (`hrtf`: a `PannerNode` with the HRTF model, which gives the direction in
 * front of, behind and to the sides, over headphones). Loudness is the player's own (distance in cells, `Hearing.range`),
 * so the panner adds none of its own
 */

/**
 * How the player hears a sound's direction
 *
 * @beta
 */
export type HearingMode = 'stereo' | 'hrtf'

/**
 * Where a sound is for the listener: the side it is on (-1 to 1) and its place in cells to the right of and behind them
 *
 * @beta
 */
export interface Heard {
	/** How loud the sound is for the listener, from its distance */
	gain: number
	/** Which side it is heard from, -1 (left) to 1 (right) */
	pan: number
	/** Cells to the listener's right */
	right: number
	/** Cells behind the listener (negative: ahead) */
	behind: number
}

/**
 * The node that places a sound, whichever the mode
 *
 * @beta
 */
export type Placing = StereoPannerNode | PannerNode

/** Makes the node that places a sound, at `heard` (the middle for a sound that is not in the world) */
export function placing(context: BaseAudioContext, mode: HearingMode, heard?: Heard): Placing {
	if (mode === 'hrtf') {
		const panner = context.createPanner()
		panner.panningModel = 'HRTF'
		// loudness is the player's, from the distance: the panner only turns the direction
		panner.distanceModel = 'linear'
		panner.rolloffFactor = 0
		if (heard) put(panner, heard)
		return panner
	}
	const panner = context.createStereoPanner()
	panner.pan.value = heard?.pan ?? 0
	return panner
}

/** Moves a placed sound to where it is heard from: at once, or eased over `smooth` seconds from `now` */
export function put(node: Placing, heard: Heard, now?: number, smooth = 0.1): void {
	const panner = node as PannerNode
	if (!panner.positionX && !('setPosition' in node)) {
		const stereo = node as StereoPannerNode
		if (now === undefined) stereo.pan.value = heard.pan
		else stereo.pan.setTargetAtTime(heard.pan, now, smooth)
		return
	}
	if (panner.positionX) {
		if (now === undefined) {
			panner.positionX.value = heard.right
			panner.positionY.value = 0
			panner.positionZ.value = heard.behind
		} else {
			panner.positionX.setTargetAtTime(heard.right, now, smooth)
			panner.positionZ.setTargetAtTime(heard.behind, now, smooth)
		}
	} else panner.setPosition(heard.right, 0, heard.behind)
}
