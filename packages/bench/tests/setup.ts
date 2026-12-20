import { consoleSink, rootConsole, rootLogger } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'

// every benchmark and test also runs the engine's self checks, as the example's tests do
setDebugChecks(true)

// the AI's think warning (a module over `warnAfterMs`) is a measure of the machine's load here, not of the module
rootConsole.stop()
rootLogger.to((entry) => {
	if (entry.category === 'ai' && entry.level === 'warn' && /^the module ".*" took [\d.]+ ms, over 4: said once$/.test(entry.message)) return
	consoleSink(entry)
})
