import { For, type JSX, Show } from 'solid-js'
import { inputDevice, PAD_BUTTONS, type PadButton, padButtonName, padKind } from '#client/client/pad/device'

/** The colours of the four, as each maker prints them */
const COLORS = {
	xbox: { A: '#7ed957', B: '#ff6b5e', X: '#5cb8ff', Y: '#ffd24a' },
	playstation: { A: '#8fb7ff', B: '#ff8a80', X: '#f3a6dc', Y: '#6fe3c0' },
	generic: {}
} as const
const FACES: readonly PadButton[] = ['A', 'B', 'X', 'Y']
/** The ways of the cross: which of its arms is filled */
const ARMS: Partial<Record<PadButton, number>> = { Up: 0, Right: 90, Down: 180, Left: 270 }

/** The button a word of `showBinding` is of, as the controller held names it */
const buttonOf = (word: string): PadButton | undefined => PAD_BUTTONS.find((button) => padButtonName(button) === word)

/**
 * A button of a controller, drawn as the player's has it: a round one with its letter or its sign, a shoulder, an arm of the cross.
 * As large as the text it stands in
 *
 * @beta
 */
export function PadGlyph(props: { button: PadButton }): JSX.Element {
	const name = () => padButtonName(props.button)
	const arm = () => ARMS[props.button]
	const face = () => FACES.includes(props.button)
	const color = () => (COLORS[padKind()] as Partial<Record<PadButton, string>>)[props.button] ?? '#f4ead2'
	return (
		<Show
			when={arm() === undefined}
			fallback={
				<svg
					viewBox='0 0 16 16'
					role='img'
					aria-label={props.button}
					style={{ width: '1.6em', height: '1.6em', display: 'inline-block', 'vertical-align': 'middle' }}
					data-pad-glyph={props.button}
				>
					<path d='M5.5 1h5v4.5H15v5h-4.5V15h-5v-4.5H1v-5h4.5z' fill='#15110c' stroke='#b9ad93' stroke-width='1' stroke-linejoin='round' />
					<path d='M5.5 1h5v4.5L8 8 5.5 5.5z' fill='#ffd873' transform={`rotate(${arm()} 8 8)`} />
				</svg>
			}
		>
			<span
				data-pad-glyph={props.button}
				style={{
					display: 'inline-flex',
					'align-items': 'center',
					'justify-content': 'center',
					'box-sizing': 'border-box',
					height: '1.45em',
					'min-width': '1.45em',
					padding: face() ? '0' : '0 0.3em',
					'border-radius': face() ? '50%' : '0.4em',
					border: `1px solid ${color()}`,
					background: '#15110c',
					color: color(),
					'font-weight': 700,
					'line-height': 1,
					'vertical-align': 'middle'
				}}
			>
				{name()}
			</span>
		</Show>
	)
}

/**
 * A key as it is shown (`client.keys.key`, `showBinding`): its words, or, while the player holds a controller, its buttons drawn
 *
 * @beta
 */
export function KeyText(props: {
	text: string
	/** Whether it is a controller's: what the player used last, when left out */
	pad?: boolean
}): JSX.Element {
	const pad = () => props.pad ?? inputDevice() === 'gamepad'
	return (
		<Show when={pad()} fallback={props.text}>
			<span style={{ display: 'inline-flex', 'align-items': 'center', gap: '0.12em' }}>
				<For each={props.text.split(' + ')}>
					{(word) => (
						<Show when={buttonOf(word)} fallback={word}>
							{(button) => <PadGlyph button={button()} />}
						</Show>
					)}
				</For>
			</span>
		</Show>
	)
}
