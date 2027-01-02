/** What the hero carries: six slots, each used by a click or its key. Dragged onto another, an item changes places with what is there */
import type { HeroPanelInfo } from '@v12-engine/client'
import { Slot, TipCard } from '@v12-engine/client/hud'
import { createSignal, Index, type JSX, onCleanup, Show } from 'solid-js'
import { wordsOf } from '../items'
import { itemIcon } from './icons'
import { keyOr } from './pad'
import { mine, type Part } from './told'

/** So many pixels from where it was pressed an item is dragged, and not clicked */
const DRAGGED = 6

interface Dragged {
	item: number
	icon: string
	from: number
	/** The slot under the pointer, where the item would go */
	onto?: number
	x: number
	y: number
}

const slotAt = (x: number, y: number): number | undefined => {
	const found = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-rc-slot]')
	return found ? Number(found.dataset.rcSlot) : undefined
}

export function Pack(props: Part & { hero: HeroPanelInfo }): JSX.Element {
	const [drag, setDrag] = createSignal<Dragged>()
	/** The press that was a drag ends in a click where it began: that one uses nothing */
	let spent = false
	let stop: (() => void) | undefined
	onCleanup(() => stop?.())

	const press = (event: PointerEvent, from: number) => {
		const held = props.hero.items[from]
		if (event.button !== 0 || !held) return
		stop?.()
		spent = false
		const begun = { x: event.clientX, y: event.clientY }
		const moves = (event: PointerEvent) => {
			const { clientX: x, clientY: y } = event
			if (!drag() && Math.hypot(x - begun.x, y - begun.y) < DRAGGED) return
			const onto = slotAt(x, y)
			setDrag({ item: held.id, icon: held.icon ?? itemIcon(held.item), from, x, y, ...(onto !== from && { onto }) })
		}
		const ends = (event: PointerEvent) => {
			if (event.button !== 0) return
			const done = drag()
			stop?.()
			if (!done) return
			spent = true
			setTimeout(() => (spent = false))
			if (done.onto !== undefined) props.client.controller.moveItem(props.hero.id, done.item, done.onto)
		}
		const off = () => stop?.()
		// (heard wherever the pointer goes, over the land too)
		window.addEventListener('pointermove', moves)
		window.addEventListener('pointerup', ends)
		window.addEventListener('pointercancel', off)
		window.addEventListener('blur', off)
		stop = () => {
			window.removeEventListener('pointermove', moves)
			window.removeEventListener('pointerup', ends)
			window.removeEventListener('pointercancel', off)
			window.removeEventListener('blur', off)
			setDrag(undefined)
			stop = undefined
		}
	}
	const use = (item: { id: number; usable: boolean }) => {
		if (!spent && item.usable) props.client.controller.useItem(item.id)
	}
	// (the whole interface is enlarged, and where the pointer is, is not)
	const px = (at: number) => `${at / (props.client.hud.scale?.() ?? 1)}px`

	return (
		<>
			{/* (the browser's own dragging of a picture would take the pointer away) */}
			<div class='rc-items' onDragStart={(event) => event.preventDefault()}>
				<Index each={props.hero.items}>
					{(item, i) => {
						const hotkey = () => (item()?.usable ? keyOr(props.client, `hero.slot.${i + 1}`, String(i + 1)) : undefined)
						return (
							<div
								class='rc-item'
								classList={{ 'rc-taken': drag()?.from === i, 'rc-onto': drag()?.onto === i }}
								data-rc-slot={i}
								onPointerDown={(event) => press(event, i)}
							>
								<Show when={item()} fallback={<span class='rc-empty'>{i + 1}</span>}>
									{(item) => (
										<Slot
											name={item().name}
											icon={item().icon}
											glyph={item().item}
											label={item().icon ? undefined : item().name.slice(0, 2)}
											hotkey={hotkey()}
											cooldown={item().cooldown}
											seconds={item().seconds}
											size='sm'
											tip={() => (
												<TipCard name={item().name} icon={item().icon} hotkey={hotkey()}>
													{wordsOf(item().item, mine(props.client)?.hero) || item().description}
												</TipCard>
											)}
											onPress={() => use(item())}
										/>
									)}
								</Show>
							</div>
						)
					}}
				</Index>
			</div>
			<Show when={drag()}>
				{(now) => <img class='rc-held' src={now().icon} alt='' style={{ left: px(now().x), top: px(now().y) }} data-rc-held />}
			</Show>
		</>
	)
}
