/** The client's other places, put up while one is looked at, so that going there is only waking them */
import type { Ahead } from '../../menu/stage/page'
import { galleryStage } from './places/gallery'
import { arenaStage } from './places/arena'

export const ahead = (): Ahead[] => [
	{ ...arenaStage, page: { controls: [] } },
	{ ...galleryStage, page: { controls: [] } }
]
