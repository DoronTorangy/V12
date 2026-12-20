import { createSignal, onCleanup, Show, untrack } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { PerfSample } from '#client/client/debug/PerfStats'
import type { SystemTiming } from '@v12-engine/engine'
import type { ComputerTiming } from '@v12-engine/engine/ai'
import { PerfList } from './PerfList'

/**
 * The window of the stats (the HUD's 📊, in its popover): how the frame is spent, what is drawn and what memory is
 * used, measured while it is open, and the renderer's switch, which starts the game over (`restart`)
 *
 * @beta
 */
export function StatsWindow(props: { client: HudClient; restart: () => void }) {
	const [sample, setSample] = createSignal<PerfSample>()
	const [systems, setSystems] = createSignal<SystemTiming[]>([])
	const [computers, setComputers] = createSignal<({ name: string } & ComputerTiming)[]>([])
	const read = () => {
		const { debugTools } = props.client
		setSample(debugTools.perf.sample(props.client.state.entities.size, props.client.session.can.timing?.timing()))
		// the simulation's own systems and its computer players can only be timed where it runs: in this tab
		const timing = debugTools.timing()
		setSystems(timing.systems)
		setComputers(timing.computers)
	}
	// measuring costs a little: only while the window is open
	untrack(() => props.client.debugTools.profile(true))
	const timer = setInterval(read, 500)
	onCleanup(() => {
		clearInterval(timer)
		props.client.debugTools.profile(false)
	})
	return (
		<section class='scroll-thin max-h-[70vh] w-[290px] overflow-y-auto px-3 py-2.5 text-[13px]' aria-label='Stats'>
			<Show when={sample()} fallback={<p class='text-muted-foreground'>Measuring…</p>}>
				{(s) => (
					<>
						<h3 class='mb-1.5 text-[14px] font-bold text-accent'>
							{s().renderer} <span class='block text-[11px] font-normal text-muted-foreground'>{s().gpu}</span>
						</h3>
						<PerfList sample={s()} systems={systems()} computers={computers()} counts={[{ label: 'Entities', value: s().entities }]} />
					</>
				)}
			</Show>
		</section>
	)
}
