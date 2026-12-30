/**
 * Many things at once: twenty of one small spell are heard as a few of them, the first at full and the others under it, and while an ultimate
 * goes off everything small steps back for it (the music and the air too: `soundscape.ts`)
 */
import type { Vec2 } from '@v12-engine/engine'

/** How loud each of one sound is that begins near the others within `SOON` seconds. The rest of them are not heard */
const EACH = [1, 0.7, 0.5]
const SOON = 0.7
/** How near is near, in cells */
const NEAR = 14
/**
 * So many of all the small sounds together begin within `SOON` seconds, half as many under an ultimate: the other voices are for who falls and
 * for the great spells
 */
const ROOM = 20
/** How long an ultimate has the field to itself, in seconds from where it goes off, how far that reaches, and what is left of what is small */
const GREAT = { lasts: 2.8, reach: 46, leaves: 0.45 }

interface Begun {
	sound: string
	at: Vec2
	when: number
}

const far = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z)
const seconds = () => performance.now() / 1000

export class Crowding {
	private begun: Begun[] = []
	private greatest?: { at: Vec2; until: number }

	/** An ultimate begins to gather `before` seconds ahead of going off, or goes off now */
	great(at: Vec2, before = 0, now = seconds()): void {
		this.greatest = { at, until: now + before + GREAT.lasts }
	}

	/** Whether an ultimate has the field round a place */
	isUnderGreat(at: Vec2, now = seconds()): boolean {
		return !!this.greatest && now < this.greatest.until && far(this.greatest.at, at) < GREAT.reach
	}

	/** One of the small sounds, as loud as there is room for it; nothing where there is none */
	small(sound: string, at: Vec2, volume = 0.8, now = seconds()): { sound: string; at: Vec2; volume: number } | null {
		this.begun = this.begun.filter(({ when }) => now - when < SOON)
		const others = this.begun.filter((one) => one.sound === sound && far(one.at, at) < NEAR).length
		const under = this.isUnderGreat(at, now)
		if (others >= EACH.length || this.begun.length >= (under ? ROOM / 2 : ROOM)) return null
		// (where it is now: the place of what it stands on moves on)
		this.begun.push({ sound, at: { x: at.x, z: at.z }, when: now })
		return { sound, at, volume: volume * EACH[others]! * (under ? GREAT.leaves : 1) }
	}
}
