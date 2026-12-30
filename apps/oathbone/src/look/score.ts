/**
 * Which music plays when. A map, or the rules as the day goes on (`world.setEnvironment`), names the calm of the hour (`MapEnvironment.music`);
 * what it goes over into while the enemy is in sight, in a fight and over dead land is said here, by that name. The pieces themselves are
 * made in `art/music`, and `design/music.md` lists them by chapter
 */
export interface Land {
	/** What one hears of the place itself: a loop of `sounds.json` */
	air: string
	/** The enemy is in sight, and nobody has struck yet. None: the calm goes on */
	danger?: string
	battle?: string
	/** Over land the demons have killed: the same music, rotten */
	dead?: string
}

const BRINEHOLD = { battle: 'battle-brinehold', dead: 'rotten-brinehold' }
const COLDFORGE = { battle: 'battle-coldforge', dead: 'rotten-coldforge' }
const WINDHOLLOW = { battle: 'battle-windhollow', dead: 'rotten-windhollow' }
const MOTHVEIL = { battle: 'battle-mothveil', dead: 'rotten-mothveil' }
const AGAINST_THE_DEAD = { battle: 'battle-dead' }

/** By the name of the calm */
export const LANDS: Record<string, Land> = {
	title: { air: 'ambience-menu' },
	'last-dawn': { air: 'ambience-meeting' },

	'causeway-calm': { air: 'ambience-coast', danger: 'danger', ...BRINEHOLD },
	'causeway-after': { air: 'ambience-coast', ...BRINEHOLD },
	'wood-calm': { air: 'ambience-mothwood', danger: 'wood-danger', ...COLDFORGE },
	'wood-danger': { air: 'ambience-mothwood', ...COLDFORGE },
	'wood-burns': { air: 'ambience-mothwood', ...COLDFORGE },
	'stones-calm': { air: 'ambience-grass', danger: 'danger', ...WINDHOLLOW },
	'stones-danger': { air: 'ambience-grass', ...WINDHOLLOW, ...AGAINST_THE_DEAD },
	skarneth: { air: 'ambience-grass', ...WINDHOLLOW, ...AGAINST_THE_DEAD },

	'accord-calm': { air: 'ambience-mountain', ...COLDFORGE },
	'harbor-calm': { air: 'ambience-harbor', danger: 'harbor-danger', ...BRINEHOLD },
	'mountain-calm': { air: 'ambience-mountain', danger: 'mountain-danger', ...COLDFORGE },
	'banners-calm': { air: 'ambience-grass', ...WINDHOLLOW },
	'graves-calm': { air: 'ambience-mountain', ...WINDHOLLOW },
	'test-calm': { air: 'ambience-mothwood', ...MOTHVEIL },
	'fortress-calm': { air: 'ambience-coast', ...AGAINST_THE_DEAD, dead: 'rotten-brinehold' },
	'tithe-calm': { air: 'ambience-mothwood', ...MOTHVEIL },
	'last-calm': { air: 'ambience-mothwood', battle: 'battle-last', dead: 'rotten-coldforge' }
}

/** What the field is like, looked at twice a second */
export interface Field {
	/** The health lost lately near what the camera looks at (`soundscape.ts`) */
	heat: number
	/** Whether an enemy is in sight of the camera */
	watched: boolean
	/** How much of what the camera sees is dead land, 0 to 1 */
	dead: number
	/** Nobody has won or lost yet */
	playing: boolean
}

/** So much health lost is a battle, and so little the end of one */
const BATTLE = { begins: 700, ends: 60 }
/** So much of the view dead, and the music rots; so little, and it is alive again */
const DEAD = { begins: 0.6, ends: 0.35 }
/** An enemy walks in and out of sight: how long the danger is still heard after the last was seen, in seconds */
const UNEASE = 14
/** Seconds one piece takes to come in over the other. A battle does not wait */
export const FADES = { battle: 1.5, danger: 4, dead: 4, calm: 5 }
export type Mood = keyof typeof FADES

/** Which of a land's pieces it is time for. It holds on to what it said: a fight with a pause in it is one fight */
export class Score {
	private mood: Mood = 'calm'
	private uneasy = 0

	/** `dt` seconds after the last look */
	next(land: string, field: Field, dt: number): { mood: Mood; track: string } {
		const pieces: Partial<Land> = LANDS[land] ?? {}
		const fights = field.playing && field.heat > (this.mood === 'battle' ? BATTLE.ends : BATTLE.begins)
		const rots = field.dead > (this.mood === 'dead' ? DEAD.ends : DEAD.begins)
		this.uneasy = field.watched && field.playing ? UNEASE : Math.max(0, this.uneasy - dt)
		if (fights && pieces.battle) this.mood = 'battle'
		else if (rots && pieces.dead) this.mood = 'dead'
		else if (this.uneasy > 0 && pieces.danger) this.mood = 'danger'
		else this.mood = 'calm'
		return { mood: this.mood, track: this.mood === 'calm' ? land : pieces[this.mood]! }
	}
}
