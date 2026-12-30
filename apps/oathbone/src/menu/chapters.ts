/**
 * The campaign as the menus know it: twelve chapters in four parts (`design/plan.md`, section 5), each with its number, its
 * name, the people one plays in it, and what its loading screen says (`design/script/`, each chapter's **Loading**, word
 * for word). The campaign's menu shows all twelve on its map whether or not a chapter is built yet (`campaign.ts` lists
 * what is); the loading screen of a mission is found here by the mission's id
 */

/** The four peoples one plays */
export type People = 'brinehold' | 'coldforge' | 'windhollow' | 'mothveil'

/** A people as the menus draw it: its name, and its one colour as CSS and as light */
export const PEOPLES: Record<People, { name: string; colour: string; light: [number, number, number] }> = {
	brinehold: { name: 'Brinehold', colour: '#4fc4ad', light: [0.36, 1, 0.84] },
	coldforge: { name: 'Coldforge', colour: '#f2853a', light: [1, 0.5, 0.2] },
	windhollow: { name: 'Windhollow', colour: '#e6c145', light: [1, 0.82, 0.3] },
	mothveil: { name: 'Mothveil', colour: '#b9a4f2', light: [0.74, 0.64, 1] }
}

/** The four parts, in order */
export const PARTS = ['The war', 'The deal', 'The four bones', 'The Door'] as const

export interface Chapter {
	id: string
	/** 1 to 12 */
	number: number
	name: string
	/** Which part it is of, from 0 */
	part: number
	people: People
	/** What its loading screen says, while it loads */
	loading: string
}

const chapter = (id: string, part: number, people: People, name: string, loading: string): Omit<Chapter, 'number'> => ({
	id,
	name,
	part,
	people,
	loading
})

export const CHAPTERS: readonly Chapter[] = [
	chapter(
		'causeway',
		0,
		'brinehold',
		'The Endless War',
		'Year 412 of the war. Four thousand Windhollow riders are one day from Lantern Harbor, the capital of Brinehold. King Orsen has eight hundred men between them and his city.'
	),
	chapter(
		'wood',
		0,
		'coldforge',
		'The Uncharted Wood',
		'The same winter. The furnaces of the Cold Mountain have fuel for nine more days. In the east stands a wood that is on no map. Every scout sent there was lost, and Coldforge has always blamed Windhollow.'
	),
	chapter(
		'stones',
		0,
		'windhollow',
		'The Dead Get Up',
		"Early spring. The last good grass in Harrowfell lies round five old stones. Windhollow's herds are starving. Brinehold wants the grass so that Windhollow can't have it. Coldforge wants it for the road. The people from the wood want Ashka."
	),
	chapter(
		'gallowmere',
		1,
		'coldforge',
		'The Black Accord',
		'Two weeks after the dead stood up. They hold the plains now. In the Cold Mountain the last furnace, the great one, has gone out. It has never been out before.'
	),
	chapter(
		'harborfall',
		1,
		'brinehold',
		'The Fall of the Harbor',
		'Lantern Harbor, forty thousand people, the largest city in the world. It has never been taken. Tonight nobody in it believes that matters.'
	),
	chapter('mountain', 1, 'coldforge', 'The Broken Promise', 'The war is over. Coldforge has won it. For eleven days the mountain has been warm.'),
	chapter(
		'ring',
		2,
		'windhollow',
		'Four Banners',
		'What is left of Brinehold lives on ships. Windhollow has food for three weeks. The people from the wood have no wood. Torrun has called them all to the Old Ring, where nobody has spoken in four hundred years.'
	),
	chapter(
		'kinfall',
		2,
		'windhollow',
		'The Grave Guard',
		"Kinfall: a mile of cliff over the northern sea. For four hundred years Windhollow has carried its dead up there on ropes, so that nothing can reach them. At the top lies Torrun's first forefather, with the third Oathbone in his hands."
	),
	chapter(
		'firsttest',
		2,
		'mothveil',
		'The First Test',
		'The Last Door stands where it always stood, in a green valley that the Withering has not reached. With three bones in it, it hums. Malcor says it needs blood.'
	),
	chapter(
		'fortress',
		2,
		'brinehold',
		'The Bone Fortress',
		'On the place where Lantern Harbor stood, the Dreadmarrow have built something out of it. In its deepest hall lies the fourth Oathbone, which they dug from the ashes of the wood. Two armies go in. They have not forgiven each other anything.'
	),
	chapter(
		'tithe',
		3,
		'mothveil',
		'The Tithe',
		'The valley of the Last Door is the last green place in the world. Everybody who is still alive is in it: thirty-one thousand people. The Dreadmarrow are six hours away.'
	),
	chapter(
		'lastfire',
		3,
		'coldforge',
		'The Last Fire',
		'The Door is open. Twenty thousand people have to pass through it, and it takes until dawn. It can only be closed from this side.'
	)
].map((each, index) => ({ ...each, number: index + 1 }))

/**
 * How far the campaign is built: the chapters that are offered, and the one after them that may be looked at though it is not
 * finished. Every later one lies on the map as a place not yet reached, whether or not something of it is registered
 */
export const OFFERED: readonly string[] = ['causeway', 'wood', 'stones']
export const LOOK_AHEAD: readonly string[] = ['gallowmere']

/** A chapter by its mission's id: none for a mission that is not one of the twelve */
export const chapterOf = (id: string): Chapter | undefined => CHAPTERS.find((each) => each.id === id)

/** A chapter's number as it is cut in stone */
export const roman = (number: number): string =>
	['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][number - 1] ?? String(number)
