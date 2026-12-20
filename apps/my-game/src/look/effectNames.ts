/*
 * The client's ready-made effects the game plays by name, and each one's colours in the Lowmarch (`effects.ts`,
 * `viewLite.ts`): data alone, read by both of the game's looks
 */

export const EFFECT_NAMES = [
		'fire',
		'embers',
		'burning-ground',
		'fire-trail',
		'torch',
		'campfire',
		'smoke',
		'chimney',
		'dust',
		'dust-trail',
		'rubble-fall',
		'ground-crack',
		'leaves',
		'splash',
		'ripple',
		'mist',
		'shockwave',
		'lightning',
		'glow',
		'blood-splatter'
	] as const

export const EFFECT_COLOURS = {
		fire: { color: '#ffb84d', tint: '#d8501c' },
		embers: { color: '#ffc061' },
		torch: { color: '#ffb84d' },
		campfire: { color: '#ffb04a' },
		dust: { color: '#8a7f6c' },
		'dust-trail': { color: '#9a8d74' },
		'rubble-fall': { color: '#c9c3b6' },
		'ground-crack': { color: '#2c241c' },
		splash: { color: '#dbe6e2' },
		ripple: { color: '#cfdcd8' },
		mist: { color: '#c9d2d0' },
		shockwave: { color: '#eef4f2' },
		lightning: { color: '#dfe8ff' },
		glow: { color: '#ffc46a' },
		'blood-splatter': { color: '#4a0c0c' }
	}
