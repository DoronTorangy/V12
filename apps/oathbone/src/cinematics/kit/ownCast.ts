/** The game's look for a film's scene: the film brings its own people, so none of the game's units is loaded before it */
import type { GameView } from '@v12-engine/client'

export const ownCast = (view: GameView): GameView => ({ ...view, files: { ...view.files, preload: [] } })
