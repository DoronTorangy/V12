import type { WavesReport } from '@v12-engine/engine/ai'
import { For, Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { link, quiet, clock } from './shared'

/** The waves: the one whose turn it is (its group, free against wanted, when it may go), the waves sent */
export function Waves(props: { waves: WavesReport; seconds: (tick: number) => number; look: (at: [number, number]) => void }) {
	const waves = () => props.waves
	return (
		<div class='grid gap-0.5' data-ai-waves>
			<Show when={waves().current} fallback={<p class={quiet}>No wave to come.</p>}>
				{(current) => (
					<p class='tabular-nums'>
						wave {waves().index + 1}:
						<For each={Object.entries(current().units)}>
							{([key, [free, wanted]]) => (
								<span class={free < wanted ? 'text-accent' : quiet}>
									{' '}
									{key} {free}/{wanted}
								</span>
							)}
						</For>
						<span class={quiet}> · {current().status}</span>
					</p>
				)}
			</Show>
			<Show when={waves().sent.length}>
				<ul class='pl-1.5'>
					<For each={[...waves().sent].reverse()}>
						{(sent) => (
							<li class='tabular-nums'>
								{sent.squad} of {sent.size} at{' '}
								<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(sent.at)}>
									{sent.at[0]}, {sent.at[1]}
								</Button>
								<span class={quiet}> · {clock(props.seconds(sent.tick))}</span>
							</li>
						)}
					</For>
				</ul>
			</Show>
			<Show when={waves().skipped}>
				<p class={quiet}>{waves().skipped} skipped</p>
			</Show>
		</div>
	)
}
