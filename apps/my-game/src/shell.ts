/** What the Electron shell's preload script puts on the window (`electron/preload.cjs`): its full screen */
type ShellBridge = { fullscreen(on?: boolean): Promise<boolean> }
const bridge = typeof window !== 'undefined' ? (window as unknown as { v12Shell?: ShellBridge }).v12Shell : undefined
/** The shell's full screen, where the page is in the shell: the Dock and the menu bar hidden, and Esc the game's */
export const shellFullscreen = bridge ? (on?: boolean) => bridge.fullscreen(on) : undefined
