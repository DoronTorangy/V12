/** The armory: every item of the mode on one page, and one of them opened beside, with what it is made of and what is made of it */
import { createSignal, For, type JSX, onCleanup, onMount } from 'solid-js'
import { items } from '../../items'
import { itemIcon } from '../../look/icons'
import { goldOf, type Item, ItemDetails, itemOf, madeOf } from '../../look/item'
import { keys } from '../page'

/** The shelves: the great ones by what they are for, and what they are made from under them */
const GREAT = { attack: 'Attack', magic: 'Magic', defence: 'In front', team: 'For the team' } as const
const on = (tag: string, tier: string) => items.filter((item) => item.tags?.includes(tag) && (item.tier === 'legendary') === (tier === 'great'))
const PARTS = (['attack', 'magic', 'defence', 'team'] as const).flatMap((tag) => on(tag, 'part'))
const SMALL = [
	{ name: 'Parts', list: PARTS },
	{ name: 'Boots', list: items.filter(({ tags }) => tags?.includes('boots')) },
	{ name: 'Used up', list: items.filter(({ tags }) => tags?.includes('used')) },
	{ name: 'From the traders', list: items.filter(({ tags }) => tags?.includes('trader')) }
]

export function Armory(props: { back: () => void; sound: (name: string, volume?: number) => void }): JSX.Element {
	const first = on('attack', 'great')[0].id
	const [picked, pick] = createSignal(first)
	let grid: HTMLDivElement | undefined
	/** What goes into the one picked, and what comes of it: lit among the others */
	const kin = () => new Set([...(itemOf(picked()).from ?? []), ...madeOf(picked()).map(({ id }) => id)])
	const choose = (id: string) => {
		if (id !== picked()) props.sound('press-iron', 0.5)
		pick(id)
	}
	/** The next one to a side: the nearest whose middle lies that way on the screen */
	const step = (dx: number, dy: number) => {
		const all = [...grid!.querySelectorAll<HTMLElement>('[data-item]')]
		const middle = (each: HTMLElement) => {
			const box = each.getBoundingClientRect()
			return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
		}
		const now = middle(all.find((each) => each.dataset.item === picked())!)
		const far = (each: HTMLElement) => {
			const at = middle(each)
			const [along, across] = dx ? [(at.x - now.x) * dx, Math.abs(at.y - now.y)] : [(at.y - now.y) * dy, Math.abs(at.x - now.x)]
			return along > 4 ? along + across * 3 : Infinity
		}
		const next = all.reduce((best, each) => (far(each) < far(best) ? each : best))
		if (far(next) < Infinity) choose(next.dataset.item!)
	}
	onMount(() =>
		onCleanup(
			keys(({ key }) => {
				const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key]
				if (way) step(way[0], way[1])
				return !!way
			})
		)
	)
	const tile = (item: Item) => (
		<button
			type='button'
			class='rcc-item'
			data-item={item.id}
			aria-pressed={picked() === item.id}
			classList={{ 'rcc-kin': kin().has(item.id) }}
			onClick={() => choose(item.id)}
			onPointerEnter={() => props.sound('hover', 0.3)}
		>
			<img src={itemIcon(item.id)} alt='' />
			<span>{item.name}</span>
			<small>{goldOf(item.id)}</small>
		</button>
	)
	return (
		<main class='rcc-sheet rcc-armory'>
			<header>
				<h1>Armory</h1>
				<button type='button' class='rcc-back' data-pad-back onClick={() => props.back()}>
					Back
				</button>
			</header>
			<div class='rcc-shelves' ref={grid}>
				<div class='rcc-great'>
					<For each={Object.entries(GREAT)}>
						{([tag, name]) => (
							<section aria-label={name}>
								<h2>{name}</h2>
								<For each={on(tag, 'great')}>{tile}</For>
							</section>
						)}
					</For>
				</div>
				<div class='rcc-small'>
					<For each={SMALL}>
						{({ name, list }) => (
							<section aria-label={name}>
								<h2>{name}</h2>
								<div>
									<For each={list}>{tile}</For>
								</div>
							</section>
						)}
					</For>
				</div>
			</div>
			<aside>
				<ItemDetails item={picked()} onPick={choose} />
			</aside>
		</main>
	)
}
