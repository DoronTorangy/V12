/** How well a computer plays: one table of numbers. Nothing else of the brain asks how hard it is */
export interface Skill {
	/** Ticks between two looks at the game */
	every: number
	/** Seconds until it does something about an enemy who has just come into sight, or about ground that is about to burn */
	reaction: number
	/** The part of the last hits it times well: for the others it strikes too early */
	lastHits: number
	/** How far beside somebody on the move it aims, in cells at the most */
	aim: number
	/** The chance, each look, that it uses an ability that is ready and would do good */
	hands: number
	/** The part of the ground about to burn that it steps off */
	dodges: number
	/** The odds (0 to 1) it wants before it goes for somebody: less is bolder */
	courage: number
	/** The part of its health at which it turns away from a fight, and at which it goes home */
	careful: number
	home: number
	/** Seconds from one gank to the next, at least */
	ganks: number
	/** Steps back between its shots */
	kites: boolean
}

export type Level = 'easy' | 'normal' | 'hard'
export const SKILL: Record<Level, Skill> = {
	easy: {
		every: 14,
		reaction: 0.9,
		lastHits: 0.45,
		aim: 1.7,
		hands: 0.25,
		dodges: 0.1,
		courage: 0.56,
		careful: 0.3,
		home: 0.3,
		ganks: 170,
		kites: false
	},
	normal: {
		every: 8,
		reaction: 0.45,
		lastHits: 0.72,
		aim: 0.9,
		hands: 0.5,
		dodges: 0.4,
		courage: 0.52,
		careful: 0.3,
		home: 0.32,
		ganks: 70,
		kites: true
	},
	hard: {
		every: 5,
		reaction: 0.22,
		lastHits: 0.93,
		aim: 0.35,
		hands: 0.85,
		dodges: 0.75,
		courage: 0.5,
		careful: 0.26,
		home: 0.3,
		ganks: 55,
		kites: true
	}
}

export const skillOf = (level: string | undefined): Skill => SKILL[level as Level] ?? SKILL.normal
