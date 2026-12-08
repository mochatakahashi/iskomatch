// The reads this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, such as IskoMatch's, the bridge loads it in a hidden frame on this
// site's origin, which has no page. Only the names in the manifest's "actions.agentTools"
// reach a partner's agents.
//
// It imports only the event list and its logic, which never touch a page.
import { EventActions } from "../js/event-actions.js";

/**
 * Shares the event list's two reads with the sites that call this site's network.
 *
 * Each read runs here, in a hidden frame on this site's origin, with this site's own code
 * and data. It returns only what the public page shows: the events, their dates, places,
 * costs and links. So every site may call them. There is no write to share.
 */
class BridgeActions {
  /**
   * Every site on the web. The reads return only the public list, which is also
   * published as open data (data/events.json).
   */
  static EVERY_SITE = ["*"];

  /**
   * This site's page, for each event's link: the folder above this one.
   */
  static HOME = new URL("../", import.meta.url).href;

  /**
   * Register the shared reads, with the same names, descriptions and input as the page's
   * own (site-actions.js), so the network's instructions fit both.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    for (const definition of EventActions.definitions(BridgeActions.HOME)) {
      actions.register({
        ...definition,
        availability: "bridge",
        callerOrigins: BridgeActions.EVERY_SITE,
      });
    }
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
