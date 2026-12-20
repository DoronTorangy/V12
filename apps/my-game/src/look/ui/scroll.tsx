import { splitProps, type JSX } from 'solid-js'
import { cn } from '@v12-engine/client/kit'

/*
 * A scroll of parchment: a sheet in its worn frame rolled on a dowel at the top and the bottom, for words (a mission's
 * description on the campaign menu, the loading screen's paragraph, the briefing). Its words in ink, in the reading face
 */

/** A scroll of the look */
export function Scroll(props: JSX.HTMLAttributes<HTMLDivElement>) {
	const [own, rest] = splitProps(props, ['class', 'children'])
	return (
		<div {...rest} class={cn('wd wd-scroll', own.class)} data-look='warden'>
			<div class='wd-frame-parchment px-2 py-1 text-[16px] leading-relaxed text-[#2e2213]'>{own.children}</div>
		</div>
	)
}
