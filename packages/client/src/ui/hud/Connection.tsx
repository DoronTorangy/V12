import { Match, Switch } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, Panel } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'

/**
 * The connection to a server, when it is not there (`client.connection`): "Connection lost, trying again" while it is
 * tried again, then, once it is lost, why, with Try again and Leave. Nothing while connected
 *
 * @beta
 */
export function ConnectionBanner(props: { client: HudClient }) {
	const connection = () => props.client.ui.connection()
	const words = useWords()
	return (
		<Switch>
			<Match when={connection().state === 'trying' && connection()}>
				{(trying) => (
					<Panel class='absolute top-16 left-1/2 -translate-x-1/2 px-4 py-2 text-[14px]' role='status' data-connection='trying'>
						{words.text('ui.connection.trying')}
						<span class='ms-2 text-[12px] text-muted-foreground'>
							{words.text('ui.connection.attempt', { attempt: (trying() as { attempt: number }).attempt })}
						</span>
					</Panel>
				)}
			</Match>
			<Match when={connection().state === 'lost' && connection()}>
				{(lost) => (
					<Panel class='absolute top-1/2 left-1/2 grid -translate-1/2 gap-3 px-6 py-5 text-center' role='alertdialog' data-connection='lost'>
						<p class='text-[15px]'>{words.text('ui.connection.lost')}</p>
						<p class='text-[13px] text-muted-foreground'>{words.text((lost() as { reason?: string }).reason ?? 'ui.connection.unreachable')}</p>
						<div class='flex justify-center gap-2'>
							<Button size='sm' onClick={() => props.client.connection.retry()}>
								{words.text('ui.connection.retry')}
							</Button>
							<Button size='sm' variant='primary' onClick={() => props.client.connection.leave()}>
								{words.text('ui.connection.leave')}
							</Button>
						</div>
					</Panel>
				)}
			</Match>
		</Switch>
	)
}
