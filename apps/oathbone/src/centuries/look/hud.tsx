/**
 * The interface of a match (`design/red-centuries/plan.md`, 7): one low bar in the middle (`bar.tsx`), the score with the clock and what comes next at
 * the top (`top.tsx`), what is called out under it (`callouts.tsx`), everybody's numbers on Tab (`scores.tsx`). Nothing stands in the middle of the field
 */
import type { HudClient, HudWidgetDef } from '@v12-engine/client'
import { createSignal, Index, type JSX, onCleanup, Show } from 'solid-js'
import { Edges, HeroBar } from './bar'
import { Counter } from './counter'
import { Fallen } from './fallen'
import './hud.css'
import { LookedAt } from './looked'
import { Practice } from './practice'
import { Scores } from './scores'
import { Shop } from './shop'
import { Feed, Titles } from './callouts'
import type { Part } from './told'
import { Friends, Top } from './top'

/** Whether a key is held down, for what is only there as long as it is */
function held(client: HudClient, action: string): () => boolean {
	const [down, setDown] = createSignal(false)
	onCleanup(client.keys.on(action, (press) => (setDown(press.down !== false), true)))
	return down
}

const Tab = ({ client }: Part): JSX.Element => {
	const shown = held(client, 'rc.scores')
	return (
		<Show when={shown()}>
			<Scores client={client} />
		</Show>
	)
}

/** The hero's own numbers, while C is held */
function Numbers({ client }: Part): JSX.Element {
	const shown = held(client, 'rc.numbers')
	return (
		<Show when={shown() && client.ui.slot('hero')}>
			{(hero) => (
				<dl class='rc-numbers'>
					<Index each={hero().stats}>
						{(stat) => (
							<>
								<dt>{stat().label}</dt>
								<dd>{stat().value}</dd>
							</>
						)}
					</Index>
				</dl>
			)}
		</Show>
	)
}

const over = (id: string, order: number, component: HudWidgetDef['component']): HudWidgetDef => ({
	id,
	place: 'over-map',
	order,
	section: false,
	// (over all of the map, and clicks go through where nothing is drawn)
	style: 'inset: 0; pointer-events: none',
	component
})

export const widgets: HudWidgetDef[] = [
	// (the client's own is a window that lies over the last falls and the map)
	{ id: 'stats', place: 'tray', order: 20, section: 'inline', component: Counter },
	over('rc.edges', 5, Edges),
	over('rc.fallen', 15, Fallen),
	over('rc.clock', 20, Top),
	over('rc.news', 25, Feed),
	over('rc.friends', 30, Friends),
	over('rc.looked', 35, LookedAt),
	over('rc.practice', 40, Practice),
	over('rc.bar', 170, HeroBar),
	over('rc.titles', 175, Titles),
	over('rc.numbers', 180, Numbers),
	over('rc.shop', 190, Shop),
	over('rc.scores', 200, Tab)
]
