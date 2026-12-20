import { For, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { shortcutsOf } from '#client/client/shortcuts'
import { actionApplies } from '#client/client/gameActions'
import { Button } from '#client/ui/kit/index'
import { placed } from './format'
import { Glyph } from './pieces/glyphs'
import { useWords } from '#client/ui/words'

/**
 * The button for the list of what the keys and the mouse do, and the list itself: the actions of any use in this game
 * (`actionApplies`), with the keys they are on. `right` puts the button at the top right corner, alone
 *
 * @beta
 */
export function Legend(props: { client: HudClient; right?: string }) {
	return (
		<>
			<LegendButton client={props.client} right={props.right} />
			<LegendPanel client={props.client} />
		</>
	)
}

/** The button of the shortcuts, which opens and closes their list (`ui.legend`) */
export function LegendButton(props: { client: HudClient; right?: string }) {
	const { ui } = props.client
	const words = useWords()
	return (
		<Button
			variant='face'
			size='square-sm'
			class='leading-none'
			style={placed(props.right)}
			tip={words.text(ui.legend() ? 'ui.legend.hide' : 'ui.legend.show')}
			data-tip-key={props.client.keys.key('legend') || undefined}
			aria-label={words.text('ui.legend.title')}
			aria-pressed={ui.legend() ? 'true' : 'false'}
			onClick={() => ui.setLegend(!ui.legend())}
		>
			<Glyph name='legend' size={16} />
		</Button>
	)
}

/** The list of the shortcuts, over the middle of the HUD while it is open (`ui.legend`) */
export function LegendPanel(props: { client: HudClient }) {
	const { ui } = props.client
	const { registry } = props.client.session
	const words = useWords()
	return (
		<>
			<Show when={ui.legend()}>
				<section
					class='panel scroll-thin absolute top-[112px] animate-hud-in left-1/2 z-10 max-h-[calc(100%-90px)] w-[min(1080px,calc(100%-40px))] -translate-x-1/2 overflow-y-auto px-5 pt-3.5 pb-5'
					aria-label={words.text('ui.legend.title')}
				>
					<header class='mb-3 flex items-baseline justify-between'>
						<h2 class='font-display text-[22px] leading-[normal] font-bold text-accent'>{words.text('ui.legend.title')}</h2>
						<Button size='sm' onClick={() => ui.setLegend(false)}>
							{words.text('ui.close')}
							{props.client.keys.key('back') ? ` (${props.client.keys.key('back')})` : ''}
						</Button>
					</header>
					<div class='grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-x-7 gap-y-4'>
						<For each={shortcutsOf(props.client.keys, { applies: (def) => actionApplies(def, registry) })}>
							{(group) => (
								<div>
									<h3 class='mb-1.5 border-b border-border pb-1 font-display text-[16px] leading-[normal] font-bold text-accent'>{group.title}</h3>
									<dl class='grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px] leading-[1.35]'>
										<For each={group.shortcuts}>
											{(shortcut) => (
												<>
													<dt class='font-bold whitespace-nowrap text-foreground'>{shortcut.keys}</dt>
													<dd class='text-muted-foreground'>{shortcut.does}</dd>
												</>
											)}
										</For>
									</dl>
								</div>
							)}
						</For>
					</div>
				</section>
			</Show>
		</>
	)
}
