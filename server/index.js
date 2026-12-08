// The Cloudflare Worker behind IskoMatch. Cloudflare serves the files of site/ itself;
// only paths under /llm/ run this code (wrangler.jsonc, assets.run_worker_first).
// See README.md, "Free AI chats".

import { DurableObject } from "cloudflare:workers";
import { DailyAllowance } from "./allowance.js";
import { FreeChat } from "./proxy.js";

/**
 * The one Durable Object that counts today's free calls (server/allowance.js).
 */
export class Allowance extends DurableObject {
  /**
   * Take one call from today's allowance.
   *
   * :param day: Today's date.
   * :param visitor: The visitor's hashed address.
   * :param limits: Today's calls allowed: {visitor, site}.
   * :return: "", "site" or "visitor", as DailyAllowance.take.
   */
  async take(day, visitor, limits) {
    return new DailyAllowance(this.ctx.storage).take(day, visitor, limits);
  }
}

export default {
  /**
   * Answer the free-chat path; anything else under /llm/ doesn't exist.
   *
   * :param request: The request.
   * :param env: The Worker's settings, secrets and bindings.
   * :return: The response.
   */
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === FreeChat.PATH) {
      const counter = env.ALLOWANCE.get(env.ALLOWANCE.idFromName("free-chats"));
      return new FreeChat(env, (day, visitor, limits) => counter.take(day, visitor, limits)).handle(request);
    }
    if (path.startsWith("/llm/")) {
      return FreeChat.refusal(404, "Not found.");
    }
    // Only /llm/* runs this code, so this is a fallback: serve the file from site/.
    return env.ASSETS.fetch(request);
  },
};
