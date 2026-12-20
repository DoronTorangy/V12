import { Dialog as ArkDialog } from '@ark-ui/solid/dialog'
import { Toast, Toaster } from '@ark-ui/solid/toast'
import { createSignal, ErrorBoundary, For, lazy, onCleanup, onMount, Show, Suspense } from 'solid-js'
import { Portal } from 'solid-js/web'
import * as look from './classes'
import { Button } from './components'
import { Dialog, DialogButtons } from './dialog'
import type { OverlayLooks } from '#client/client/overlays'
import { installTooltips, type Overlays, type ShownTip } from './overlays'
import { hasOwn, OwnPiece } from './Own'
import { TipBox } from './popover'

/** Ark's and Zag's menu, some 35 KB, fetched as the first menu opens: every page has an `OverlayRoot`, a start screen opens no menu */
const MenuAt = lazy(() => import('./menu').then((module) => ({ default: module.MenuAt })))

/**
 * What the kit floats over a place, called up from code anywhere: tooltips, toasts, dialogs and menus (see
 * `overlays.ts`). The app has one for the page; a game has one of its own, in its element (`mount`), for its own
 * overlays and the tooltips of what is in it. Put what is under it in its place (`OverlayPlaceContext`) for its
 * popovers to go there too
 *
 * @beta
 */
export function OverlayRoot(props: {
	overlays: Overlays
	mount?: HTMLElement
	/** The boxes of what floats as the game draws them (`OverlayLooks`): the kit's own where one is left out */
	own?: OverlayLooks
}) {
	// (the place's overlays are fixed for as long as it stands: another set would be another place)
	const { overlays } = props
	// the tooltip of this place: what has one to show says so (`data-tip`), and Ark's tooltip shows it
	const [tip, setTip] = createSignal<ShownTip>()
	onMount(() => {
		const stop = installTooltips(props.mount ?? document, setTip)
		onCleanup(() => {
			stop()
			// what was opened over it goes with it
			overlays.clear()
		})
	})
	return (
		<>
			<TipBox tip={tip()} onClose={() => setTip(undefined)} mount={props.mount} own={props.own?.tooltip} />
			<Portal mount={props.mount}>
				{/* in a game's element they are at its corner, not the page's: Ark fixes them to the page by itself */}
				<Toaster toaster={overlays.toaster} class={props.mount ? 'absolute!' : undefined}>
					{(each) => (
						<Show
							when={hasOwn(props.own?.toast) && props.own?.toast}
							keyed
							fallback={
								<Toast.Root class={look.toast({ tone: each().meta?.tone })}>
									<Toast.Description class='flex-1'>{each().description}</Toast.Description>
									<Show when={each().action}>
										{(action) => (
											<Toast.ActionTrigger
												asChild={(trigger) => (
													<Button size='sm' variant='ghost' {...trigger()}>
														{action().label}
													</Button>
												)}
											/>
										)}
									</Show>
								</Toast.Root>
							}
						>
							{/* the game's own: where it is among the others, and its time, are still Ark's */}
							{(mine) => (
								<Toast.Root class={look.toastMotion()}>
									<OwnPiece
										own={mine}
										given={{
											toast: {
												id: each().id!,
												message: String(each().description ?? ''),
												tone: each().meta?.tone ?? 'default',
												action: each().meta?.action
											},
											close: () => overlays.toaster.dismiss(each().id)
										}}
									/>
								</Toast.Root>
							)}
						</Show>
					)}
				</Toaster>
			</Portal>
			<For each={overlays.dialogs()}>
				{(open) => (
					<Show
						when={hasOwn(props.own?.dialog) && props.own?.dialog}
						keyed
						fallback={
							<Dialog
								open
								mount={props.mount}
								title={open.title}
								onClose={() => open.close(undefined)}
								footer={<DialogButtons buttons={open.buttons} onPick={(value) => open.close(value)} />}
							>
								<Show when={open.message}>
									<Dialog.Description>{open.message}</Dialog.Description>
								</Show>
								<Show when={open.body}>{(body) => body()()}</Show>
							</Dialog>
						}
					>
						{/* the game's own box: the page behind it, the keyboard kept in it and Escape are still Ark's */}
						{(mine) => (
							<Dialog.Root open lazyMount unmountOnExit onOpenChange={(details) => !details.open && open.close(undefined)}>
								<Portal mount={props.mount}>
									<Dialog.Backdrop />
									<Dialog.Positioner>
										<ArkDialog.Content class='outline-none' aria-label={open.title}>
											<OwnPiece own={mine} given={{ dialog: open }} />
										</ArkDialog.Content>
									</Dialog.Positioner>
								</Portal>
							</Dialog.Root>
						)}
					</Show>
				)}
			</For>
			<Show when={overlays.menu()} keyed>
				{(open) => (
					// a Suspense of its own: one further up would hide what is under it while the menu's code comes. A fetch that fails closes the menu
					<Suspense>
						<ErrorBoundary fallback={() => (queueMicrotask(overlays.closeMenu), null)}>
							<MenuAt at={open.at} items={open.items} placement={open.placement} onClose={overlays.closeMenu} mount={props.mount} own={props.own?.menu}>
								{open}
							</MenuAt>
						</ErrorBoundary>
					</Suspense>
				)}
			</Show>
		</>
	)
}
