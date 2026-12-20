import { Show } from 'solid-js'
import type { GameShare, WatchingController } from '#client/client/screens/index'
import { Button, Panel, Text } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'

/**
 * What the panel that shares a game is given: the sharing (`GameShare`)
 *
 * @beta
 */
export interface SharePanelProps {
	/** The game share, which keeps a game shared with other pages and shows its state */
	share: GameShare
}

/**
 * The client's panel of a game shared for watching: whether it is, how many watch, and what starts or stops it
 *
 * @beta
 */
export function SharePanel(props: SharePanelProps) {
	// (a share is this panel's for as long as it stands: another is another panel)
	const { share } = props
	const words = useWords()
	const watchers = () => share.watchers()
	return (
		<Panel class='grid gap-1 px-3 py-2 text-[13px]' data-share>
			<Show
				when={watchers() !== undefined}
				fallback={
					<>
						<Show when={share.note()}>
							<p>{share.note()}</p>
						</Show>
						<Button
							size='sm'
							tip={words.text('ui.share.tip', { name: words.text(share.name), relay: share.relay })}
							onClick={() => void share.start()}
						>
							{words.text('ui.share.start')}
						</Button>
					</>
				}
			>
				<p>{words.text('ui.share.watching', { count: watchers()! })}</p>
				<Button size='sm' onClick={() => share.stop()}>
					{words.text('ui.share.stop')}
				</Button>
			</Show>
		</Panel>
	)
}

/**
 * What the screen of a game watched is given while it waits: what is watched, and what it waits for (`WatchingController`)
 *
 * @beta
 */
export interface WatchWaitingProps {
	/** The game watched from another page, while it has not come: what it is and what is waited for */
	watching: WatchingController
}

/**
 * The client's screen while a game watched from another page has not come
 *
 * @beta
 */
export function WatchWaiting(props: WatchWaitingProps) {
	const words = useWords()
	return (
		<Panel class='absolute top-1/2 left-1/2 grid min-w-80 -translate-1/2 gap-3 px-8 py-6' data-watching>
			<Text kind='title'>{words.text(props.watching.name)}</Text>
			<p class='text-[14px] text-muted-foreground'>{props.watching.note()}</p>
		</Panel>
	)
}
