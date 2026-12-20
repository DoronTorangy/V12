/*
 * The game a menu plays behind it (`MenuDef.behind`): a module of its own, fetched by a menu that has one, played while
 * the menu shows.
 */
import { createSignal } from 'solid-js'
import { Mounted } from '#client/ui/kit/index'
import type { LoadingLook } from '#client/ui/GameMount.tsx'
import type { playScene } from './Scene'
import type { GameScene, MenuScene, SceneOpenContext } from './types'

/** The loading screen of a backdrop that says none: nothing drawn */
const nothing: LoadingLook = { component: () => null }

// (`play` given by the menu: this importing it would part the menu's module from the first load's, for 4 KB more of that)
export default function MenuBackdrop(props: { behind: NonNullable<MenuScene['behind']>; context: SceneOpenContext; play: typeof playScene; keepsMusic: boolean }) {
	const [ready, setReady] = createSignal(false)
	// (no screen of its own: the picture eases in as the game is on. A menu says one with `behind: { scene, loading }`)
	const { behind, context } = props
	const { scene, loading = nothing } = 'scene' in behind ? behind : { scene: behind as GameScene<any> }
	const on = () => setReady(true)
	const mount = (place: HTMLElement) => {
		const element = document.createElement('div')
		element.className = 'h-full'
		place.append(element)
		// (a menu is ready as it is drawn: what plays behind it holds nothing back)
		return props.play(
			scene,
			element,
			{ ...context, args: {}, hold: () => () => {} },
			{ behind: true, keepsMusic: props.keepsMusic, loading, onLoaded: on }
		)
	}
	return (
		<Mounted
			class='absolute inset-0'
			style={{ opacity: ready() ? 1 : 0, transition: 'opacity calc(400ms * var(--vg-motion)) ease-out' }}
			data-backdrop={ready() ? 'on' : 'loading'}
			mount={mount}
		/>
	)
}
