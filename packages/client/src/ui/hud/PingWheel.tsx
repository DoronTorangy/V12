import { For, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { PING_WHEEL_DEFAULTS, type PingWheelItem } from '#client/client/game/pingWheel'
import { useWords } from '#client/ui/words'

/**
 * The wheel of pings as the HUD draws it (indicators-plan P2, `PingWheelLook.render: 'dom'`, the default): a ring of the
 * kinds around where it was opened, the one the pointer is toward grown and named in the middle, the ones on their
 * cooldown dimmed. Drawn only: the pointer is the view's while the button is held, and it is the view that aims it
 */
export function PingWheel(props: { client: HudClient }) {
	const wheel = () => props.client.pingWheel
	const words = useWords()
	const look = () => wheel().look
	const drawn = () => {
		const render = look().render
		return render === undefined || render === 'dom'
	}
	return (
		<Show when={drawn() && wheel().state()}>
			{(state) => {
				const size = () => look().itemSize ?? PING_WHEEL_DEFAULTS.itemSize
				const radius = () => look().radius ?? PING_WHEEL_DEFAULTS.radius
				const hovered = () => state().items.find((item) => item.def.id === state().hovered)
				return (
					<div
						data-ping-wheel
						role='menu'
						aria-label={words.text('ui.pingWheel.label')}
						class='pointer-events-none absolute z-50'
						style={{ left: `${state().at.x}px`, top: `${state().at.y}px` }}
					>
						<div
							class='absolute rounded-full border border-white/15 bg-black/35 backdrop-blur-[2px]'
							style={{
								width: `${(radius() + size()) * 2}px`,
								height: `${(radius() + size()) * 2}px`,
								left: `${-(radius() + size())}px`,
								top: `${-(radius() + size())}px`
							}}
						/>
						<For each={state().items}>
							{(item) => <Item item={item} size={size()} hovered={state().hovered === item.def.id} labels={look().labels ?? 'hover'} />}
						</For>
						<p
							class='absolute w-40 -translate-x-1/2 -translate-y-1/2 text-center text-[14px] font-bold text-foreground [text-shadow:0_0_3px_#000,0_0_2px_#000]'
							style={{ left: '0px', top: '0px' }}
						>
							{look().labels === 'never' || !hovered() ? '' : words.text(hovered()!.def.label)}
						</p>
					</div>
				)
			}}
		</Show>
	)
}

function Item(props: { item: PingWheelItem; size: number; hovered: boolean; labels: 'always' | 'hover' | 'never' }) {
	const def = () => props.item.def
	const words = useWords()
	// a kind's label is the game's own words
	const label = () => words.text(def().label)
	const color = () => def().color ?? 'var(--vg-gold, #e0bd6f)'
	return (
		<div
			role='menuitem'
			aria-label={label()}
			aria-disabled={!props.item.ready}
			data-ping={def().id}
			data-hovered={props.hovered ? '' : undefined}
			class='absolute grid place-items-center rounded-full border-2 bg-black/70 text-[20px] font-bold transition-transform duration-100'
			style={{
				width: `${props.size}px`,
				height: `${props.size}px`,
				left: `${props.item.x - props.size / 2}px`,
				top: `${props.item.y - props.size / 2}px`,
				'border-color': color(),
				color: color(),
				opacity: props.item.ready ? 1 : 0.4,
				transform: props.hovered ? 'scale(1.3)' : 'scale(1)',
				'box-shadow': props.hovered ? `0 0 14px ${color()}` : 'none'
			}}
		>
			<Show when={def().icon} fallback={<span>{def().glyph ?? def().short ?? label().slice(0, 1)}</span>}>
				{(icon) => <img src={icon()} alt='' class='h-3/5 w-3/5 object-contain' />}
			</Show>
			<Show when={props.labels === 'always'}>
				<span class='absolute top-full mt-0.5 text-[11px] whitespace-nowrap text-foreground [text-shadow:0_0_3px_#000]'>{label()}</span>
			</Show>
		</div>
	)
}
