// What Electron's API does not have: the app's presentation options (`NSApp.presentationOptions`), said and read. Without
// it `setSimpleFullScreen` leaves AutoHideDock|AutoHideMenuBar, whose Dock and menu bar come back at the screen's edges.
// A Node-API addon, whose functions are stable across Electron's versions, with the few it asks for declared here so that
// no headers are needed: `tools.mjs` compiles it with the system's clang (Xcode's command line tools) and nothing else,
// as `npm run app` and `npm run package` start. Electron gives the symbols as the addon is loaded (`-undefined dynamic_lookup`).
#import <AppKit/AppKit.h>
#include <stddef.h>
#include <stdint.h>

typedef struct napi_env__ *napi_env;
typedef struct napi_value__ *napi_value;
typedef struct napi_callback_info__ *napi_callback_info;
typedef int napi_status;
typedef napi_value (*napi_callback)(napi_env, napi_callback_info);
extern napi_status napi_get_cb_info(napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **);
extern napi_status napi_get_value_uint32(napi_env, napi_value, uint32_t *);
extern napi_status napi_create_uint32(napi_env, uint32_t, napi_value *);
extern napi_status napi_create_function(napi_env, const char *, size_t, napi_callback, void *, napi_value *);
extern napi_status napi_set_named_property(napi_env, napi_value, const char *, napi_value);

static uint32_t first_argument(napi_env env, napi_callback_info info) {
	size_t count = 1;
	napi_value argument = NULL;
	uint32_t value = 0;
	napi_get_cb_info(env, info, &count, &argument, NULL, NULL);
	if (count > 0) napi_get_value_uint32(env, argument, &value);
	return value;
}

static napi_value number(napi_env env, uint32_t value) {
	napi_value out = NULL;
	napi_create_uint32(env, value, &out);
	return out;
}

/** The app's options said; what they read as after */
static napi_value set_options(napi_env env, napi_callback_info info) {
	NSApp.presentationOptions = (NSApplicationPresentationOptions)first_argument(env, info);
	return number(env, (uint32_t)NSApp.presentationOptions);
}

/** The options of this app, whether or not it is the active one */
static napi_value own_options(napi_env env, napi_callback_info info) {
	return number(env, (uint32_t)NSApp.presentationOptions);
}

/** The options the system holds now: the active app's */
static napi_value system_options(napi_env env, napi_callback_info info) {
	return number(env, (uint32_t)NSApp.currentSystemPresentationOptions);
}

/**
 * A key pressed and let go, as an AppKit event posted inside the app, by its key code: for the probes alone, as macOS
 * refuses an agent real keys. It comes in by the app's event queue, where the system's own have already been through
 * what the system takes (Cmd+Tab never gets this far)
 */
static napi_value post_key(napi_env env, napi_callback_info info) {
	uint32_t code = first_argument(env, info);
	for (int down = 1; down >= 0; down--) {
		NSEvent *event = [NSEvent keyEventWithType:down ? NSEventTypeKeyDown : NSEventTypeKeyUp
		                                  location:NSZeroPoint
		                             modifierFlags:0
		                                 timestamp:NSProcessInfo.processInfo.systemUptime
		                              windowNumber:NSApp.keyWindow.windowNumber
		                                   context:nil
		                                characters:code == 53 ? @"\x1b" : @""
		               charactersIgnoringModifiers:code == 53 ? @"\x1b" : @""
		                                 isARepeat:NO
		                                   keyCode:(unsigned short)code];
		[NSApp postEvent:event atStart:NO];
	}
	return number(env, code);
}

static void put(napi_env env, napi_value exports, const char *name, napi_callback callback) {
	napi_value function = NULL;
	napi_create_function(env, name, (size_t)-1, callback, NULL, &function);
	napi_set_named_property(env, exports, name, function);
}

napi_value napi_register_module_v1(napi_env env, napi_value exports) {
	put(env, exports, "setOptions", set_options);
	put(env, exports, "ownOptions", own_options);
	put(env, exports, "systemOptions", system_options);
	put(env, exports, "postKey", post_key);
	return exports;
}
