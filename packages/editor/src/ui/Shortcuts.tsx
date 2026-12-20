import { panelScoped } from '#editor/editor/search'
import { whenWords } from '#editor/editor/actions'
import type { PanelClient } from '#editor/editor/panels'
import { KeysList } from '@v12-engine/client/hud'
import { Button, Dialog } from '@v12-engine/client/kit'
import { overLeaving } from './Lingering'

/**
 * Every key of the editor (S33), made from its actions (`editor.keys`: the editor's own, the game's, its tools'): what
 * each is on, found by name or by key, and put on another by the one who uses the editor. The list a game's keys are
 * shown in (`KeysList`), on the editor's actions
 */
export function Shortcuts(props: { client: PanelClient; close: () => void; open?: boolean }) {
	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title='Every key'
			class='w-[600px]'
			onClose={props.close}
			footer={<Button onClick={props.close}>Done</Button>}
		>
			<div data-editor-keys>
				<KeysList keys={props.client.keys} when={whenWords(props.client.gameTools)} last={panelScoped(props.client)} />
			</div>
		</Dialog>
	)
}
