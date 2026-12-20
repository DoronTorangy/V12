import { createSignal, onCleanup, Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { Glyph } from '#client/ui/hud/pieces/glyphs.tsx'
import { useWords } from '#client/ui/words'
import type { FullscreenHost } from '#client/client/fullscreenHost'

/**
 * Full screen for the whole app, from its menus: a square button in the top right corner. Fetched as the app starts,
 * apart from its first load. A game has its own in its HUD
 *
 * @internal
 */
export default function FullscreenButton(props: { toggle: () => void; host?: FullscreenHost }) {
	const [on, setOn] = createSignal(!!document.fullscreenElement)
	const words = useWords()
	const update = () => (props.host ? void props.host().then(setOn) : void setOn(!!document.fullscreenElement))
	update()
	document.addEventListener('fullscreenchange', update)
	// (a shell's window says nothing else as it fills the screen)
	window.addEventListener('resize', update)
	onCleanup(() => {
		document.removeEventListener('fullscreenchange', update)
		window.removeEventListener('resize', update)
	})
	const label = () => words.text(on() ? 'ui.cornerButtons.leaveFullScreen' : 'ui.cornerButtons.fullScreen')
	return (
		<Show when={props.host || document.fullscreenEnabled}>
			<div class='absolute top-3 right-3 z-10'>
				<Button variant='face' size='square-sm' class='leading-none' tip={label()} aria-label={label()} aria-pressed={on() ? 'true' : 'false'} onClick={props.toggle}>
					<Glyph name={on() ? 'fullscreenOff' : 'fullscreen'} size={16} />
				</Button>
			</div>
		</Show>
	)
}
