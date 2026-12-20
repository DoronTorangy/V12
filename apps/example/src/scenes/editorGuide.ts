import type { PanelClient } from '@v12-engine/editor'

/**
 * Help › The guide in the example's editors: the library's guide to the editor, opened in the code editor the dev
 * server runs (a game that ships its editor gives the address of its own guide instead). With F1 in a panel, the page
 * of the docs it is on (`editor/look#add-sounds-and-music-to-the-map` is docs/editor/look.md)
 */
export const editorGuide = (editor: PanelClient, page = 'editor/index'): void => void editor.project.openInEditor(`../../docs/${page.split('#')[0]}.md`)
