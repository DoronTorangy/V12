/** How the iron name is thrown and what it hangs from. Seconds are counted from when it is let fly; z goes away from who looks */
import type { HangDef, Triple } from '../../kit/chains'
import made from '../ironname.json'

/** How far behind the word's own 0 its weight is: what hangs is moved and turned about there */
export const MIDDLE = 0.1
/** Inside the ring of an eye, where a chain bears on its iron, from the eye's middle */
const RING = 0.072
/**
 * The far ends of the chains, all out of the picture, and their links. The four on top carry it; those below are longer than they need to be
 * and catch it as it flies past and swings back, each at its own moment. (Tried by the thousand and picked: a hard stop, never on its head after)
 */
const PINS: readonly [pin: Triple, links: number][] = [
	[[-9.815, 8.692, 0.803], 24],
	[[-2.15, 9.502, 1.695], 24],
	[[3.633, 9.73, -1.246], 25],
	[[10.168, 8.515, 3.044], 26],
	[[-9.72, -6.706, 4.19], 25],
	[[11.751, -6.405, 4.135], 29],
	[[-3.528, -8.775, -2.42], 24],
	[[4.824, -7.703, -2.692], 22]
]

export const hangDef: HangDef = {
	seconds: 11,
	body: {
		mass: 60,
		size: [12.5, 3, 0.5],
		at: [-0.658, 0.103, 27],
		turned: [-0.7, -0.044, -0.068],
		speed: [-0.029, 1.277, -42.885],
		turning: [-0.753, -1.002, 0.36]
	},
	link: { pitch: 0.352 },
	chains: made.eyes.map(([x, y, z], i) => {
		const [pin, links] = PINS[i]
		const side = Math.hypot(pin[0] - x, pin[1] - y)
		return { eye: [x + ((pin[0] - x) / side) * RING, y + ((pin[1] - y) / side) * RING, z - MIDDLE], pin, links }
	}),
	thrown: { from: [0, 0, 24], until: 0.719, narrow: 0.704 },
	bounce: 0.13,
	calms: [0.758, 2.468]
}
