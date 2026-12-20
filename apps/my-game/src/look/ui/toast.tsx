import { Show } from 'solid-js'
import type { OwnToastProps } from '@v12-engine/client'
import { Button } from './button'

/*
 * A toast of the look (warcraftcn-ui's `Toast`, ported): a strip of dark stone in a brass rim that comes up from below,
 * its words parchment, coloured by its tone (the Hearth's gold, a sickly green, blood); a button with it when it has one
 */

const TONES = { default: 'text-[#ecdcb6]', success: 'text-[#b9e08f]', danger: 'text-[#ff9a86]' }

/** A toast's box, as the client's overlays draw a game's own */
export function Toast(props: OwnToastProps) {
	return (
		<div class='wd wd-toast wd-frame-stone flex min-w-[260px] max-w-[420px] items-center gap-3 px-2 py-1' data-look='warden' role='status'>
			<div class={`wd-display flex-1 text-[15px] ${TONES[props.toast.tone] ?? TONES.default}`}>{props.toast.message}</div>
			<Show when={props.toast.action}>
				{(action) => (
					<Button
						size='sm'
						onClick={() => {
							action().run()
							props.close()
						}}
					>
						{action().label}
					</Button>
				)}
			</Show>
		</div>
	)
}
