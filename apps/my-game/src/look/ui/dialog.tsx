import { For, onMount, Show } from 'solid-js'
import type { OwnDialogProps } from '@v12-engine/client'
import { Button } from './button'

/*
 * A dialog of the look (warcraftcn-ui's dialog, ported on the kit's): a leather panel in its stone and brass, the title
 * in the display face, the words, and its buttons as the look's, the first of `primary` framed. The game's dialog box
 * (`GameView.hud.overlays.dialog`): the keyboard kept in it and its answer stay the client's
 */

/** A dialog's box, as the client's overlays draw a game's own */
export function Dialog(props: OwnDialogProps) {
	let body: HTMLDivElement | undefined
	onMount(() => {
		const made = props.dialog.body?.()
		if (made && body) body.append(made)
	})
	return (
		<div class='wd wd-frame-panel flex w-[min(520px,90vw)] flex-col gap-4 p-2' data-look='warden' role='dialog' aria-label={props.dialog.title}>
			<div class='wd-display text-[24px] leading-tight text-accent'>{props.dialog.title}</div>
			<Show when={props.dialog.message}>
				<div class='text-[16px] leading-relaxed text-foreground/90'>{props.dialog.message}</div>
			</Show>
			<div ref={body} />
			<div class='flex justify-end gap-3'>
				<For each={props.dialog.buttons}>
					{(button) => (
						<Button
							framed={button.variant === 'primary'}
							class={button.variant === 'danger' ? 'text-[#ffb3a3]' : ''}
							onClick={() => props.dialog.close(button.value)}
						>
							{button.label}
						</Button>
					)}
				</For>
			</div>
		</div>
	)
}
