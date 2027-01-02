/** The speed of the game, for who wants it: a button in the corner, and one short line beside it that is in nothing's way */
import { Glyph } from '@v12-engine/client/hud'
import { createEffect, createSignal, type JSX, onCleanup, Show } from 'solid-js'
import type { Part } from './told'

/** Whether it is up: kept from one match to the next */
const [shown, setShown] = createSignal(false)
const EVERY = 500

export function Counter({ client }: Part): JSX.Element {
	const [line, setLine] = createSignal('')
	createEffect(() => {
		if (!shown()) return
		const { debugTools } = client
		const read = () => {
			const sample = debugTools.perf.sample(client.state.entities.size, client.session.can.timing?.timing())
			if (!sample) return
			const { fps, cpuTime, gpuTime } = sample
			setLine(`${Math.round(fps)} fps · CPU ${cpuTime.toFixed(1)}${gpuTime === undefined ? '' : ` · GPU ${gpuTime.toFixed(1)}`} ms`)
		}
		// (measuring costs a little: only while it is read)
		debugTools.profile(true)
		const timer = setInterval(read, EVERY)
		onCleanup(() => {
			clearInterval(timer)
			debugTools.profile(false)
		})
	})
	return (
		<div class='rc-speed'>
			<button
				type='button'
				class='rc-corner'
				data-tip={shown() ? 'Hide the speed' : 'Show the speed'}
				data-tip-placement='bottom'
				aria-label='Speed of the game'
				aria-pressed={shown()}
				onClick={() => setShown(!shown())}
			>
				<Glyph name='stats' size={16} />
			</button>
			<Show when={shown() && line()}>
				<output class='rc-counter' data-rc-counter>
					{line()}
				</output>
			</Show>
		</div>
	)
}
