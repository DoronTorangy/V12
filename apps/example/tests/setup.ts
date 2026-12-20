import { consoleSink, rootConsole, rootLogger } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'

// every test also runs the engine's self checks: cached stats against stats added up from scratch, scenery that should have been woken up...
setDebugChecks(true)

// the AI's think warning (a module over `warnAfterMs`, 4 ms by default) is a measure of the machine's load as much as of
// the module: a suite run with the others says it of every module that happened to wait. A test of the warning sets its
// own limit (`warnAfterMs: 1`) and reads the entry it wants; the rest of what the console says is as it was
rootConsole.stop()
rootLogger.to((entry) => {
	if (entry.category === 'ai' && entry.level === 'warn' && /^the module ".*" took [\d.]+ ms, over 4: said once$/.test(entry.message)) return
	consoleSink(entry)
})
