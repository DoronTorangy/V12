/**
 * Who to play, before a match: the twenty-five by their place in a side, what the one in hand can do, and the vow to take
 * along. Plain, until the mode has screens of its own (`design/red-centuries/plan.md`, 8)
 */
import { abilityText, describeAbility, type Stats } from '@v12-engine/engine'
import { createSignal, For, type JSX, onCleanup, onMount } from 'solid-js'
import { render } from 'solid-js/web'
import { HEROES, type Place, PLACES } from '../heroes/index'
import type { HeroPart } from '../heroes/part'
import type { Pick } from '../match'
import { vows } from '../vows'
import './pick.css'

const TITLES: Record<Place, string> = { top: 'Top', jungle: 'Jungle', middle: 'Middle', bottom: 'Bottom', support: 'Support' }
const KEPT = 'centuries:pick'

/** The place a hero is made for, and by it the seat of who plays them */
export const placeOf = (hero: string | undefined): number =>
	Math.max(
		0,
		Object.values(PLACES).findIndex((parts) => parts.some(({ unit }) => unit.id === hero))
	)

/** What a hero can do, each with its key and its words, the numbers as they are at level one */
export function kitOf({ unit, abilities, buffs }: HeroPart) {
	const stats = { attackDamage: 0, abilityPower: 0, armor: 0, magicResist: 0, ...unit.stats } as Stats
	const facts = { stats, heroLevel: 1, ownAttackDamage: stats.attackDamage }
	const { innate, learns = [] } = unit.hero!
	return [innate, ...learns].flatMap((id, i) => {
		const ability = abilities.find((one) => one.id === id)
		return ability
			? [
					{
						key: ['', 'Q', 'W', 'E', 'R'][i],
						name: ability.name,
						says: abilityText(describeAbility(ability, 1, facts, (id) => buffs.find((buff) => buff.id === id)))
					}
				]
			: []
	})
}

function kept(): Pick {
	try {
		const { hero, vow } = JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Partial<Pick>
		if (HEROES.some(({ unit }) => unit.id === hero) && vows.some(({ id }) => id === vow)) return { hero: hero!, vow: vow! }
	} catch {
		// (what is kept is no pick: the first of each)
	}
	return { hero: HEROES[0].unit.id, vow: vows[0].id }
}

function PickScreen(props: { onPlay: (pick: Pick) => void }): JSX.Element {
	const was = kept()
	const [hero, setHero] = createSignal(was.hero)
	const [vow, setVow] = createSignal(was.vow)
	const part = () => HEROES.find(({ unit }) => unit.id === hero())!
	const play = () => {
		const pick = { hero: hero(), vow: vow() }
		localStorage.setItem(KEPT, JSON.stringify(pick))
		props.onPlay(pick)
	}
	const key = (event: KeyboardEvent) => {
		if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) play()
	}
	onMount(() => addEventListener('keydown', key))
	onCleanup(() => removeEventListener('keydown', key))
	return (
		<main class='rc-pick' data-rc-pick>
			<section class='rc-pick-all' aria-label='Heroes'>
				<For each={Object.entries(PLACES) as [Place, HeroPart[]][]}>
					{([place, parts]) => (
						<div>
							<h2>{TITLES[place]}</h2>
							<For each={parts}>
								{({ unit }) => (
									<button type='button' data-hero={unit.id} aria-pressed={hero() === unit.id} onClick={() => setHero(unit.id)} onDblClick={play}>
										<img src={`/images/folk/${unit.id}.webp`} alt='' />
										<span>{unit.name}</span>
									</button>
								)}
							</For>
						</div>
					)}
				</For>
			</section>
			<aside>
				<h1>{part().unit.name}</h1>
				<p>{part().unit.description}</p>
				<dl>
					<For each={kitOf(part())}>
						{({ key, name, says }) => (
							<>
								<dt>
									<b>{key}</b> {name}
								</dt>
								<dd>{says}</dd>
							</>
						)}
					</For>
				</dl>
				<h2>Vow</h2>
				<div class='rc-pick-vows'>
					<For each={vows}>
						{(one) => (
							<button type='button' data-vow={one.id} title={one.description} aria-pressed={vow() === one.id} onClick={() => setVow(one.id)}>
								{one.name}
							</button>
						)}
					</For>
				</div>
				<p class='rc-pick-vow'>{vows.find(({ id }) => id === vow())?.description}</p>
				<button type='button' class='rc-pick-play' data-play onClick={play}>
					Play
				</button>
			</aside>
		</main>
	)
}

/** Asks who to play, over the page, and is gone once it is said */
export function askWho(target: HTMLElement): Promise<Pick> {
	return new Promise((resolve) => {
		const host = document.createElement('div')
		target.before(host)
		const gone = render(
			() => (
				<PickScreen
					onPlay={(pick) => {
						gone()
						host.remove()
						resolve(pick)
					}}
				/>
			),
			host
		)
	})
}
