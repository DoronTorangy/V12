/** The players of every map, by who they are to the one who plays: a mission may leave some out */
export const PLAYER = 1
/** Fights beside the player, by itself */
export const ALLY = 2
export const ENEMY = 3
/** The second enemy, where a mission has two */
export const RIVAL = 4

/**
 * The peoples, each with a name and a colour of its own in every chapter, whoever plays it: a map's seats take theirs from here
 * (`map.players = [{ ...seat, ...PEOPLES.brinehold }]`), and so do banners, rings and the minimap by them
 */
export const PEOPLES = {
	brinehold: { name: 'Brinehold', color: [0.1, 0.5, 0.42] },
	coldforge: { name: 'Coldforge', color: [0.92, 0.36, 0.1] },
	windhollow: { name: 'Windhollow', color: [0.86, 0.66, 0.18] },
	mothveil: { name: 'Mothveil', color: [0.68, 0.58, 0.9] },
	dreadmarrow: { name: 'Dreadmarrow', color: [0.85, 0.5, 0.08] }
} satisfies Record<string, { name: string; color: [number, number, number] }>
