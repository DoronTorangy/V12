/**
 * The films of the game as the menu's wall lists them (`menu/places/films.ts`): each is played live in a scene of its own
 * (`scenes.ts`). Their pictures are `public/images/films/<id>.jpg` (`scripts/film-stills.mjs`)
 */
import { roman } from '../menu/chapters'

export interface FilmEntry {
	/** `<mission>-<film>` for one a mission plays, else the id of its own scene */
	id: string
	name: string
	/** The film a mission plays by this name (`cinematics`), where it is one */
	of?: { mission: string; film: string; params?: Record<string, unknown> }
}

export interface FilmColumn {
	name: string
	films: readonly FilmEntry[]
}

const ofMission = (mission: string, film: string, name: string, params?: Record<string, unknown>): FilmEntry => ({
	id: `${mission}-${film}`,
	name,
	of: { mission, film: `${mission}.${film}`, ...(params && { params }) }
})

export const FILMS: readonly FilmColumn[] = [
	{
		name: 'The war',
		films: [
			{ id: 'opening', name: 'The Red Centuries' },
			{ id: 'duel', name: 'The Hill' }
		]
	},
	{
		name: `Chapter ${roman(1)}`,
		films: [
			ofMission('causeway', 'wall', 'An Ordinary Day'),
			ofMission('causeway', 'door', 'The Sea Gate'),
			ofMission('causeway', 'wheel', 'The Wheel', { saved: 1 })
		]
	},
	{
		name: `Chapter ${roman(2)}`,
		films: [ofMission('wood', 'nine', 'Nine Days'), ofMission('wood', 'turn', 'A Town in the Trees'), ofMission('wood', 'smoke', 'Out of the Smoke')]
	},
	{
		name: `Chapter ${roman(3)}`,
		films: [ofMission('stones', 'armies', 'Everybody'), ofMission('stones', 'silence', 'The Silence'), ofMission('stones', 'kell', 'Kell')]
	},
	{
		name: `Chapter ${roman(4)}`,
		films: [
			ofMission('gallowmere', 'offer', 'The Offer'),
			ofMission('gallowmere', 'chapel', 'The Empty Stand'),
			ofMission('gallowmere', 'furnaces', 'What the Furnaces Burn')
		]
	}
]

/** The scene a film is played in */
export const filmScene = ({ id, of }: FilmEntry): { id: string } => ({ id: of ? `film-${id}` : id })
