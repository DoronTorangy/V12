import { Show } from 'solid-js'
import type { OwnTipProps } from '@v12-engine/client'
import { Kbd } from '@v12-engine/client/kit'

/*
 * A tooltip of the look (warcraftcn-ui's `Tooltip`, ported): a small parchment scroll, the words in ink, a key in brass
 * beside them. The game's tooltip box (`GameView.hud.overlays.tooltip`): where and when it shows stays the client's
 */

/** A tooltip's box, as the client's overlays draw a game's own */
export function Tooltip(props: OwnTipProps) {
	const content = () => props.tip.content
	return (
		<div class='wd wd-frame-parchment wd-scroll-tip max-w-[340px] px-1 text-[14px] leading-snug' data-look='warden'>
			<div class='flex items-start gap-2'>
				<div class='flex-1'>{typeof content() === 'string' ? (content() as string) : (content() as () => never)()}</div>
				<Show when={props.tip.key}>
					<Kbd tone='accent'>{props.tip.key}</Kbd>
				</Show>
			</div>
		</div>
	)
}
