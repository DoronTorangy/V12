/** The titles called out in the upper middle, one after the other, and the last falls in short at the right (`titles.ts` says what they are) */
import { createEffect, createMemo, createSignal, For, type JSX, on, onCleanup, Show } from 'solid-js'
import type { MatchTold } from '../report'
import { Face, Sign } from './faces'
import { advance, emptyQueue, enqueue, titlesOf } from './titles'
import { nameIn, type Part, sideOfPlayer, told } from './told'
import './titles.css'

/** So many assisting faces beside the killer's */
const FACES = 4

export function Titles({ client }: Part): JSX.Element {
	const [queue, setQueue] = createSignal(emptyQueue())
	const now = () => performance.now() / 1000
	let timer: ReturnType<typeof setTimeout> | undefined
	const step = () => {
		clearTimeout(timer)
		const before = queue()
		const after = advance(before, now())
		if (after !== before) {
			setQueue(after)
			if (after.shown?.sound) client.sounds?.play(after.shown.sound, undefined, after.shown.weight === 3 ? 1 : 0.75, 0, 'interface')
		}
		// (looked at again a few times a second, and only while something stands or waits)
		if (after.shown || after.waiting.length) timer = setTimeout(step, 100)
	}
	onCleanup(() => clearTimeout(timer))
	createEffect(
		on(
			() => told(client),
			(match, before: MatchTold | undefined) => {
				if (!match || !before || match === before) return match ?? before
				const titles = titlesOf(before, match, client.session.playerId, ({ type }) => nameIn(client, type))
				if (titles.length) {
					setQueue((queue) => enqueue(queue, titles))
					step()
				}
				return match
			}
		)
	)
	const shown = createMemo(() => queue().shown)
	return (
		<div class='rc-titles' aria-live='polite' data-rc-titles>
			<Show when={shown()} keyed>
				{(title) => (
					<div class={`rc-title rc-title-${title.tone} rc-weighs-${title.weight}`} data-rc-title={title.id}>
						<Show when={title.killer && title.victim}>
							<div class='rc-title-faces'>
								<span class='rc-title-with'>
									<For each={title.assists?.slice(0, FACES)}>{(one) => <Face client={client} one={one} />}</For>
								</span>
								<Face client={client} one={title.killer!} class='rc-face-big' />
								<Sign of='swords' />
								<Face client={client} one={title.victim!} class='rc-face-big rc-face-fallen' />
								<span class='rc-title-with' />
							</div>
						</Show>
						<strong>{title.text}</strong>
						<Show when={title.under}>{(under) => <small>{under()}</small>}</Show>
					</div>
				)}
			</Show>
		</div>
	)
}

/** So many lines at once at the right: what is older has been called out */
const LINES = 5

/** Who fell lately, in a line each: who did it, with whom, and who it was */
export function Feed({ client }: Part): JSX.Element {
	const ids = createMemo<number[]>(
		() =>
			told(client)
				?.news.slice(-LINES)
				.map(({ id }) => id) ?? [],
		[],
		{
			equals: (a, b) => a.length === b.length && a.every((id, i) => id === b[i])
		}
	)
	return (
		<ul class='rc-feed' data-rc-news aria-label='Who fell'>
			<For each={ids()}>
				{(id) => {
					// (what is told of a fall does not change any more: read once, and kept while the line goes)
					const news = told(client)!.news.find((each) => each.id === id)!
					return (
						<li class={`rc-by-${news.killer ? sideOfPlayer(news.killer.player) : 'none'}`}>
							<Show when={news.killer}>{(killer) => <Face client={client} one={killer()} />}</Show>
							<For each={news.assists?.slice(0, FACES)}>{(one) => <Face client={client} one={one} class='rc-face-small' />}</For>
							<Sign of='swords' />
							<Show
								when={news.what === 'tower' || news.what === 'gatehouse'}
								fallback={<Face client={client} one={news.victim} class='rc-face-fallen' />}
							>
								<span class={`rc-feed-what rc-of-${sideOfPlayer(news.victim.player)}`}>
									<Sign of='tower' /> {news.what === 'tower' ? 'Tower' : 'Gatehouse'}
								</span>
							</Show>
						</li>
					)
				}}
			</For>
		</ul>
	)
}
