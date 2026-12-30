import { createSignal, Index, type JSX, Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'

/** A page of a long list: what it is called at the side, and whatever is on it */
export interface ListPage {
	id: string
	label: string
}

/**
 * A long list on pages: their names down the side, one page beside them. The arrows up and down go from name to name, as
 * tabs do. What the settings and the keys are on where a game lays them out so (`GameSettings.pages`)
 */
export function Pages<P extends ListPage>(props: { pages: readonly P[]; label: string; children: (page: () => P) => JSX.Element }) {
	const [chosen, setChosen] = createSignal<string>()
	// (one that is gone, as its last setting is not shown any more, gives way to the first)
	const page = () => props.pages.find((each) => each.id === chosen()) ?? props.pages[0]
	const key = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
		const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
		if (!by) return
		event.preventDefault()
		const next = props.pages[(props.pages.indexOf(page()) + by + props.pages.length) % props.pages.length]
		setChosen(next.id)
		event.currentTarget.querySelector<HTMLElement>(`[data-page="${next.id}"]`)?.focus()
	}
	return (
		<div class='grid grid-cols-[minmax(110px,auto)_1fr] items-start gap-5' data-pages>
			<div role='tablist' aria-orientation='vertical' aria-label={props.label} class='grid gap-1' onKeyDown={key}>
				<Index each={props.pages}>
					{(each) => (
						<Button
							variant={page().id === each().id ? 'chosen' : 'ghost'}
							role='tab'
							aria-selected={page().id === each().id}
							tabindex={page().id === each().id ? 0 : -1}
							data-page={each().id}
							onClick={() => setChosen(each().id)}
						>
							{each().label}
						</Button>
					)}
				</Index>
			</div>
			{/* (drawn anew for another page alone: a setting changed on this one leaves the keyboard and the scroll where they are) */}
			<Show when={page()?.id} keyed>
				{(shown) => (
					<div
						role='tabpanel'
						aria-label={page().label}
						class='scroll-thin grid max-h-[62vh] content-start gap-2 overflow-y-auto pe-1'
						data-page-shown={shown}
					>
						{props.children(page)}
					</div>
				)}
			</Show>
		</div>
	)
}
