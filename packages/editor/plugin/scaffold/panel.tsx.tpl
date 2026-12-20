import type { EditorPanelDef, EditorPanelProps } from '@v12-engine/editor'
import { Button } from '@v12-engine/client/kit'
import { createMemo } from 'solid-js'

/** What the panel keeps with the map, under the game's key: the rules read it as `map.data` */
const KEY = '{{id}}'

function {{Type}}View(props: EditorPanelProps) {
	// drawn again as the map changes, and for nothing else
	const count = createMemo(() => (props.editor.changes.of('map'), (props.editor.map.data[KEY] as number | undefined) ?? 0))
	const add = () => props.editor.edit((map) => map.info.setData(KEY, count() + 1), {{name}})
	return (
		<div class='grid gap-1 p-2'>
			<Button size='sm' onClick={add}>
				{count()}
			</Button>
		</div>
	)
}

/**
 * The editor panel `{{id}}`: list it in the game's editor scene (`editorScene({ ...scene, panels: [{{const}}Panel] })`).
 * See docs: How do I make an editor panel?
 */
export const {{const}}Panel: EditorPanelDef = {
	id: '{{id}}',
	name: {{name}},
	side: 'right',
	component: {{Type}}View
}
