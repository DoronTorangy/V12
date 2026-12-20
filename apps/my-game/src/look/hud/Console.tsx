import type { HudWidgetProps } from '@v12-engine/client'
import type { JSX } from 'solid-js'

/*
 * The client's parts the look dresses (`book-two.md` §7b, T49): each drawn inside a wrapper of the look's that its
 * stylesheet dresses (`console.css`), so nothing of the HUD's behaviour is written again. The console itself is the
 * client's frames, in the `warden` skin's brass (`look/ui/theme.ts`)
 */

/** A client's part inside a wrapper of the look's (`console.css` dresses it), laid out as if the wrapper were not there */
export function Dressed(props: HudWidgetProps & { widget: string; children?: JSX.Element }): JSX.Element {
	return (
		<div class={`wd-hud wd-hud-${props.widget}`} style={{ display: 'contents' }}>
			{props.children}
		</div>
	)
}
