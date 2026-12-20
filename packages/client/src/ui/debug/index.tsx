/**
 * `@v12-engine/client/debug`: the debug tools, an entry of their own (design review U14). The client's HUD fetches it
 * the first time one is drawn (the debug panel, Alt+Shift+D, where the player may use the debug tools; the stats' window), so a
 * game played without them carries none of it. The map editor's Console, Performance and Played panels draw them too,
 * and a game's own debug screen can. Each takes the client as the HUD's parts do (`HudClient`)
 */
export { AiTab } from './AiTab'
export { DebugPanel } from './DebugPanel'
export { ConsoleWindow, Entities, EventLog, Inspector } from './DevTools'
export { LogConsole, type LogConsoleProps } from './LogConsole'
export { PerfList, type PerfListProps } from './PerfList'
export { StatsWindow } from './Stats'
