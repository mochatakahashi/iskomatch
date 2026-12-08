// Registers IskoMatch Events' reads with the agent runtime, for this page's own assistant.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// The same two reads are shared with other sites' assistants through the action bridge
// (bridge/bridge-actions.js). Both files register the definitions in js/event-actions.js,
// so they always match. Neither reads the page: the list is public, and the page's
// filters belong to the visitor.
import { EventActions } from "./js/event-actions.js";

/**
 * Describes the event list's reads as actions this page's agents can call.
 *
 * There is no write: IskoMatch Events signs nobody up and changes nothing.
 */
class SiteActions {
  /**
   * This page's address, for each event's link.
   */
  static HOME = new URL("./", import.meta.url).href;

  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    for (const definition of EventActions.definitions(SiteActions.HOME)) {
      actions.register(definition);
    }
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
