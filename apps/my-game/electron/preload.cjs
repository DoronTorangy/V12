// All that the page may ask of the main process (`app.mjs`), and nothing of Electron's own: `src/shell.ts` is the one
// file that reads it
const { contextBridge, ipcRenderer } = require('electron')

/** A message of the main process's, to a function of the page's; gives back what stops it */
const listen = (channel, listener) => {
	const heard = () => listener()
	ipcRenderer.on(channel, heard)
	return () => ipcRenderer.removeListener(channel, heard)
}

contextBridge.exposeInMainWorld('v12Shell', {
	fullscreen: (on) => ipcRenderer.invoke('v12:fullscreen', on),
	close: () => ipcRenderer.invoke('v12:close'),
	destroy: () => ipcRenderer.invoke('v12:destroy'),
	onResized: (listener) => listen('v12:resized', listener),
	onCloseRequested: (listener) => {
		ipcRenderer.send('v12:close-is-heard', true)
		const off = listen('v12:close-requested', listener)
		return () => {
			ipcRenderer.send('v12:close-is-heard', false)
			off()
		}
	},
	openFolder: (folder) => ipcRenderer.invoke('v12:open-folder', folder),
	records: {
		list: (folder) => ipcRenderer.invoke('v12:records', 'list', folder),
		read: (folder, id) => ipcRenderer.invoke('v12:records', 'read', folder, id),
		write: (folder, id, text) => ipcRenderer.invoke('v12:records', 'write', folder, id, text),
		remove: (folder, id) => ipcRenderer.invoke('v12:records', 'remove', folder, id)
	},
	log: {
		append: (file, text) => ipcRenderer.invoke('v12:log', 'append', file, text),
		size: (file) => ipcRenderer.invoke('v12:log', 'size', file),
		rename: (from, to) => ipcRenderer.invoke('v12:log', 'rename', from, to)
	},
	updates: {
		check: () => ipcRenderer.invoke('v12:update-check'),
		install: () => ipcRenderer.invoke('v12:update-install')
	}
})
