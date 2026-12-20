import { For, Show } from 'solid-js'
import type { MapObject, MapObjectOrder } from '@v12-engine/engine'
import type { EditorClient } from '#editor/editor/EditorClient'
import { Button, NumberField, Select } from '@v12-engine/client/kit'
import { common, MIXED } from './rows'
import { chip, note, row, rowName } from './shared'

/*
 * What the selected units of the map do as the game begins (campaign plan MS2): their own first orders, one after the
 * other (`MapObject.orders`), each to go, patrol, guard or hold, to a point or along a path of the map by its name
 */

const KINDS: readonly { value: MapObjectOrder['kind']; label: string }[] = [
	{ value: 'move', label: 'Go' },
	{ value: 'patrol', label: 'Patrol' },
	{ value: 'guard', label: 'Guard' },
	{ value: 'hold', label: 'Hold' }
]

/** The value of the "where" picker meaning a point, not a path */
const POINT = '(point)'

/**
 * The first orders of the selected units, as rows: what each order is, where to, taken out; one more added. Mixed
 * where the units have different ones
 *
 * @internal
 */
export function MapOrders(props: { client: EditorClient; objects: MapObject[]; set: (orders: MapObjectOrder[] | undefined) => void }) {
	const orders = () => common(props.objects, (object) => object.orders) as MapObjectOrder[] | undefined | typeof MIXED
	const list = () => (orders() === MIXED ? [] : ((orders() as MapObjectOrder[] | undefined) ?? []))
	const paths = () => props.client.map.paths.map((path) => path.name).filter(Boolean)
	/** Where a new order goes: the first unit's spot a little ahead, or along the first path there is */
	const fresh = (): MapObjectOrder => {
		const first = props.objects[0]
		return paths().length ? { kind: 'patrol', path: paths()[0] } : { kind: 'move', point: { x: first.x + 8, z: first.z } }
	}
	const change = (index: number, next: MapObjectOrder) => props.set(list().map((order, i) => (i === index ? next : order)))
	return (
		<div class='grid gap-[3px]' data-map-orders>
			<div class={row}>
				<span class={`${rowName} flex-1`}>First orders</span>
				<Button variant='bare' class={chip} tip='One more, after the others' onClick={() => props.set([...list(), fresh()])} data-map-order-add>
					Add
				</Button>
			</div>
			<Show when={orders() === MIXED}>
				<p class={note}>Mixed: each has its own. Add sets the same for all of them</p>
			</Show>
			<For each={list()}>
				{(order, index) => (
					<div class='grid gap-[3px] rounded border border-border/40 px-1.5 py-1' data-map-order={index()}>
						<div class='flex items-center gap-1'>
							<Select
								size='sm'
								class='min-w-0 flex-1'
								value={order.kind}
								options={KINDS}
								onValue={(kind) => change(index(), { ...order, kind: kind as MapObjectOrder['kind'] })}
								aria-label='What it does'
							/>
							<Button
								variant='bare'
								class={chip}
								tip='Take it out'
								onClick={() => props.set(list().filter((_, i) => i !== index()))}
								aria-label='Take the order out'
							>
								×
							</Button>
						</div>
						<Show when={order.kind !== 'hold'}>
							<Select
								searchable
								size='sm'
								class='w-full'
								value={order.path ?? POINT}
								options={[{ value: POINT, label: 'To a point' }, ...paths().map((path) => ({ value: path, label: `Along ${path}` }))]}
								onValue={(where) =>
									change(
										index(),
										where && where !== POINT
											? { kind: order.kind, path: where }
											: { kind: order.kind, point: order.point ?? fresh().point ?? { x: 0, z: 0 } }
									)
								}
								aria-label='Where to'
							/>
						</Show>
						<Show when={order.kind !== 'hold' && !order.path}>
							<div class='flex items-center gap-1'>
								<For each={['x', 'z'] as const}>
									{(axis) => (
										<NumberField
											size='sm'
											class='min-w-0 flex-1'
											value={order.point?.[axis]}
											placeholder={order.kind === 'guard' ? 'where it stands' : axis}
											step={0.5}
											aria-label={axis}
											onValue={(value) =>
												value !== undefined &&
												change(index(), { kind: order.kind, point: { x: order.point?.x ?? 0, z: order.point?.z ?? 0, [axis]: value } })
											}
										/>
									)}
								</For>
							</div>
						</Show>
					</div>
				)}
			</For>
		</div>
	)
}
