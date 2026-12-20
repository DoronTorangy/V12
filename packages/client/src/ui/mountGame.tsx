import { GameMount, type GameMountProps } from './GameMount'

export { GameMount }
import { render } from './kit'

/**
 * A game's element, loading screen and HUD put into an element: what `launch` fetches the first time it shows a game.
 * One module, imported by name, so the kit comes with what the HUD uses of it and not all of it (OF2)
 */
export function mountGame(element: HTMLElement, props: GameMountProps): () => void {
	return render(element, GameMount, props)
}
