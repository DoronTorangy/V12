/** How a match went: who did what on both sides, and the gold of the two as the match went on. One's own side stands behind it, on the field */
import { createMemo, For, type JSX, onMount, Show } from 'solid-js'
import { itemIcon } from '../../look/icons'
import { itemOf } from '../../look/item'
import { SIDE_IDS, SIDES, type Side } from '../../numbers'
import { NOTED } from '../../score'
import { face, nameOf } from '../kit'
import type { Result } from '../over'
import { SIDE_NAMES } from './room'

export const sideOfResult = ({ me }: Pick<Result, 'me'>): Side => ((SIDES.sworn.seats as readonly number[]).includes(me) ? 'sworn' : 'forsworn')

/** Who did most on a side: kills and help first, then damage, and every death against it */
export function bestOf({ match }: Pick<Result, 'match'>, side: Side): number | undefined {
	const worth = ({ player, kills, assists, deaths }: (typeof match.heroes)[number]) =>
		kills * 3 + assists * 1.5 - deaths * 1.5 + (match.over?.heroes[player]?.dealt ?? 0) / 800
	return match.heroes.filter((hero) => hero.side === side).sort((a, b) => worth(b) - worth(a))[0]?.player
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
const much = (value: number | undefined) => (value === undefined ? '' : value >= 10_000 ? `${(value / 1000).toFixed(1)}k` : String(Math.round(value)))

/** How far ahead in gold one's side was, from the start to the end: above the line ahead, below it behind */
function Course(props: { result: Result }): JSX.Element {
	const ahead = createMemo(() => {
		const course = props.result.match.over?.course
		if (!course) return []
		const ours = sideOfResult(props.result)
		const theirs = ours === 'sworn' ? 'forsworn' : 'sworn'
		return course[ours].map((gold, i) => gold - (course[theirs][i] ?? gold))
	})
	const most = () => Math.max(500, ...ahead().map(Math.abs))
	const at = (gold: number, i: number): [number, number] => [(i / Math.max(1, ahead().length - 1)) * 100, 20 - (gold / most()) * 18]
	const path = () =>
		ahead()
			.map((gold, i) => at(gold, i).map((each) => each.toFixed(2)))
			.map((point) => point.join(' '))
			.join(' L ')
	const last = () => ahead().at(-1) ?? 0
	return (
		<Show when={ahead().length > 2}>
			<figure class='rcc-course'>
				<svg viewBox='0 0 100 40' preserveAspectRatio='none' aria-hidden='true'>
					<defs>
						<clipPath id='rcc-over'>
							<rect width='100' height='20' />
						</clipPath>
						<clipPath id='rcc-under'>
							<rect y='20' width='100' height='20' />
						</clipPath>
					</defs>
					<path class='rcc-ahead' clip-path='url(#rcc-over)' d={`M 0 20 L ${path()} L 100 20 Z`} />
					<path class='rcc-behind' clip-path='url(#rcc-under)' d={`M 0 20 L ${path()} L 100 20 Z`} />
					<path class='rcc-level' d='M 0 20 H 100' />
				</svg>
				<figcaption>
					{last() === 0
						? 'Level in gold at the end'
						: `${much(Math.abs(last()))} gold ${last() > 0 ? 'ahead' : 'behind'} at ${clock((ahead().length - 1) * NOTED)}`}
				</figcaption>
			</figure>
		</Show>
	)
}

export function Results(props: {
	result: Result
	again: () => void
	other: () => void
	leave: () => void
	sound: (name: string, volume?: number) => void
}): JSX.Element {
	const { match, outcome, me } = props.result
	const ours = sideOfResult(props.result)
	let again: HTMLButtonElement | undefined
	onMount(() => again?.focus({ preventScroll: true }))
	const press = (run: () => void) => () => {
		props.sound('press-iron')
		run()
	}
	return (
		<main class='rcc-results' data-results={outcome}>
			<header>
				<h1>{outcome === 'victory' ? 'Victory' : 'Defeat'}</h1>
				<p>{`${match.kills[ours]} kills to ${match.kills[ours === 'sworn' ? 'forsworn' : 'sworn']}, in ${clock(match.time)}`}</p>
			</header>
			<Course result={props.result} />
			<table>
				<For each={ours === 'sworn' ? SIDE_IDS : [...SIDE_IDS].reverse()}>
					{(side) => (
						<tbody class={side === ours ? 'rcc-ours' : 'rcc-theirs'}>
							<tr>
								<th scope='colgroup'>{SIDE_NAMES[side]}</th>
								<th>Level</th>
								<th>
									<abbr title='Kills, deaths, assists'>K / D / A</abbr>
								</th>
								<th>Minions</th>
								<th>Damage</th>
								<th>Gold</th>
								<th class='rcc-carried'>Items</th>
							</tr>
							<For each={match.heroes.filter((hero) => hero.side === side)}>
								{(hero) => {
									const all = match.over?.heroes[hero.player]
									return (
										<tr classList={{ 'rcc-you': hero.player === me }}>
											<td>
												<img src={face(hero.hero)} alt='' />
												{nameOf(hero.hero)}
												<Show when={hero.player === bestOf(props.result, side)}>
													<em>{side === ours ? 'Did the most' : 'Their best'}</em>
												</Show>
											</td>
											<td>{hero.level}</td>
											<td>{`${hero.kills} / ${hero.deaths} / ${hero.assists}`}</td>
											<td>{hero.minions}</td>
											<td>{much(all?.dealt)}</td>
											<td>{much(all?.earned)}</td>
											<td class='rcc-carried'>
												<For each={all?.items ?? []}>{(id) => <img src={itemIcon(id)} alt={itemOf(id).name} title={itemOf(id).name} />}</For>
											</td>
										</tr>
									)
								}}
							</For>
						</tbody>
					)}
				</For>
			</table>
			<footer>
				<button ref={again} type='button' class='rcc-key' data-again onClick={press(props.again)}>
					Again
				</button>
				<button type='button' class='rcc-plain' data-other onClick={press(props.other)}>
					Choose another hero
				</button>
				<button type='button' class='rcc-plain' data-leave onClick={press(props.leave)}>
					Leave
				</button>
			</footer>
		</main>
	)
}
