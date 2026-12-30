/** The opening's third part, shots 16 to 24: she asks, he says "next year", the wind drops, and one snowflake does not melt (`design/opening.md`) */
import { type Film, line, sound } from '../kit'
import { type Cast, eyes, MOVES } from './cast'

/** Where the two stand to talk, on a line five metres south of the stone: the king to the west, the queen to the east */
export const TALK = { orsen: { x: 97.6, z: 95.5 }, ashka: { x: 103, z: 95.5 } }
/** Where her hand is, when she holds it up: before her, to her left; and how high */
const PALM = { x: TALK.ashka.x - 0.93, z: TALK.ashka.z - 0.17, h: 1.85 }

export function asking(film: Film, cast: Cast): void {
	const { orsen, ashka, oma, torrun } = cast
	// they walk out to the middle while the last court settles; she comes round the stone
	orsen.face(orsen.walk(59.5, [TALK.orsen], { speed: 1.6 }) + 0.5, TALK.ashka)
	ashka.face(ashka.walk(55.5, [{ x: 107.6, z: 101.5 }, TALK.ashka], { speed: 1.6 }) + 0.5, TALK.orsen)

	// 16: the two across the frame, the stone between them
	film.shot(65, 67.6, { x: 100.3, z: 95.5, h: 2.3, distance: 14.5, yaw: 0, pitch: 3, lens: 34 }, { to: { distance: 13.5 }, ease: 'steady' })
	// 17: her face as she says it, from his side of her and not from behind him (his anchor, her wings); her hand opens toward him
	film.shot(67.6, 73, { ...TALK.ashka, h: eyes(ashka) - 0.1, distance: 3.6, yaw: 52, pitch: 0, lens: 20 }, { aperture: 2.4, to: { distance: 2.9 } })
	line(film, 68, 'cinderhart', 'My mountain is going cold.', 2.3)
	ashka.play(69.6, MOVES.ask, { then: 'Idle_A', blend: 0.4 })
	line(film, 70.7, 'cinderhart', 'Our children with it.', 2.1)
	// 18: him, from where she stands (her wings would fill a shot over her shoulder): he looks down, and shakes his head
	film.shot(73, 77, { ...TALK.orsen, h: eyes(orsen) - 0.1, distance: 4.3, yaw: 284, pitch: 2, lens: 22 }, { aperture: 2.8, to: { distance: 3.9 } })
	orsen.play(73, MOVES.refuse, { then: 'Idle_A', blend: 0.4 })
	line(film, 74, 'tidesworn', 'Next year.', 2.4)
	// 19: nobody moves, from behind the Windhollow
	film.shot(77, 80, { x: 100, z: 96, h: 2, distance: 36, yaw: 315, pitch: 12, lens: 40 })
	// 20: the one who raised her
	film.shot(80, 82.5, { on: oma, h: eyes(oma), distance: 4.4, yaw: 36, pitch: 0, lens: 16 }, { aperture: 2.2, to: { distance: 4 } })
	oma.face(81, TALK.ashka, 1)
	// 21: the storm-shepherd looks straight up
	film.shot(82.5, 85, { on: torrun, h: eyes(torrun), distance: 4.4, yaw: 135, pitch: -25, lens: 28 })
	// 22: one snowflake, onto her open hand
	film.shot(85, 87, { ...PALM, distance: 2.8, yaw: 28, pitch: 14, lens: 22 }, { aperture: 2, to: { distance: 2.5 } })
	ashka.play(83.6, MOVES.palm, { blend: 0.5 })
	snowflake(film, 85.1, 86.7, PALM, PALM.h + 0.08)
	sound(film, 86.7, 'snowflake')
	// 23: her eyes, from her hand to him
	film.shot(87, 91, { on: ashka, h: eyes(ashka), distance: 3.6, yaw: 74, pitch: 0, lens: 14 }, { aperture: 2, to: { distance: 2.8 } })
	line(film, 89.6, 'glazemother', "Ashka. Don't.", 2)
	// 24: from behind his legs, the hammer going up against the sky
	film.shot(91, 93, { x: 101.4, z: 95.5, h: 3.2, distance: 7, yaw: 68, pitch: -24, lens: 48 })
}

/** One snowflake that falls to a place of the world and stays there: the only one in the sky, so it is drawn by itself, not by the weather */
function snowflake(film: Film, from: number, lands: number, at: { x: number; z: number }, height: number): void {
	film.during(from, 89, () => {
		// (pinned where it lands; what falls is inside it, so the pin's own place on the screen is left alone)
		const landing = document.createElement('div')
		const flake = landing.appendChild(document.createElement('div'))
		const fall = Math.max(lands - film.time, 0)
		flake.style.cssText = `width:1.3vw;height:1.3vw;border-radius:50%;background:radial-gradient(circle,#fff 0 35%,rgba(255,255,255,.55) 60%,transparent 75%);
			filter:blur(.4px);pointer-events:none;transform:translate(3vw,-46vh);transition:transform ${fall}s cubic-bezier(.3,.1,.6,1)`
		const pinned = film.cut.ui.pin(landing, at, { height })
		requestAnimationFrame(() => (flake.style.transform = 'translate(0,0)'))
		return () => pinned.remove()
	})
}
