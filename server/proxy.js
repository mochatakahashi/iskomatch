// IskoMatch's free AI chats. When site/agent-manifest.json names this server as its
// publisher-funded router (llm_router.publisher_funded), the assistant's runtime sends its
// model calls here with no key. So does IskoMatch Events' page (events/site/), when its
// manifest names this server too and OTHER_PAGES lists its address. This checks each call, adds the site's Otari key and
// streams Otari's reply back unchanged. What such a router must do is in
// tools/agentify-website/references/bundle_and_hosting.md, "Paying for visitors' model calls".

import network from "../site/iskomatch.network.json" with { type: "json" };

/**
 * Answers one model call from IskoMatch's pages, or refuses it in words the chat shows as
 * written (runtime/llm.js shows a site-paid router's plain-text refusal to the visitor).
 */
export class FreeChat {
  /**
   * The path the runtime calls: llm_router.base_url followed by /chat/completions.
   */
  static PATH = "/llm/v1/chat/completions";

  /**
   * The only model this server pays for: the one the assistant's network file names.
   * IskoMatch Events' network names the same one (events/tests/agentified.test.mjs).
   */
  static MODEL = network.llm_config.model_name;

  /**
   * How the model picks its words. The runtime sends no sampling settings, and with
   * Otari's defaults the model sometimes put a letter from another script (Korean, Arabic,
   * Chinese) into an answer. A low temperature keeps answers close to the facts, top_p
   * leaves out the least likely words, where those letters are, and the presence penalty
   * stays 0, because in Qwen models a higher one can mix languages. Not temperature 0:
   * Qwen advises against greedy decoding, which can repeat itself.
   */
  static SAMPLING = { temperature: 0.3, top_p: 0.8, presence_penalty: 0 };

  /**
   * What the visitor reads when a call is refused.
   */
  static SAY = {
    visitorUsedUp: "You've used today's free questions on IskoMatch. They come back tomorrow, or you can add your own AI key in ⚙ AI model settings to keep going.",
    siteUsedUp: "Today's free questions on IskoMatch are used up. They come back tomorrow, or you can add your own AI key in ⚙ AI model settings to keep going.",
    allUsedUp: "IskoMatch's free questions are used up. To keep going, add your own AI key in ⚙ AI model settings.",
    off: "Free questions are off right now. To use the assistant, add your own AI key in ⚙ AI model settings.",
    tooLong: "This chat is too long for a free question. Select New chat, then ask again.",
    busy: "The AI service is busy. Try again in a minute.",
    down: "The AI service didn't answer. Try again in a minute.",
    refused: "The AI service couldn't take this question. Select New chat, then ask again.",
    otherPage: "This server only answers IskoMatch's own pages.",
    notAChat: "This server only takes IskoMatch's own chat requests.",
  };

  /**
   * The clock, replaced in tests.
   */
  static now = () => Date.now();

  /**
   * Write one line to the Worker's log: statuses, codes and sizes only, never what
   * visitors wrote. Replaced in tests.
   */
  static log = (entry) => console.log(JSON.stringify(entry));

  /**
   * How long Otari may take to start its reply, in milliseconds, a second try included.
   * Past it, the visitor is told to try again instead of waiting on. Replaced in tests.
   */
  static WAIT_MS = 45000;

  /**
   * How long to wait before asking Otari a second time, in milliseconds, after a lost
   * connection or a failure on its side. Replaced in tests.
   */
  static RETRY_PAUSE_MS = 1000;

  /**
   * :param env: The Worker's settings and secrets (see wrangler.jsonc): OTARI_API_KEY,
   *     OTARI_API, FREE_CHATS, MAX_TOKENS, MAX_REQUEST_BYTES, VISITOR_CALLS_PER_DAY,
   *     SITE_CALLS_PER_DAY, JUDGING_DAYS, JUDGING_VISITOR_CALLS_PER_DAY,
   *     JUDGING_SITE_CALLS_PER_DAY and OTHER_PAGES.
   * :param allowance: Takes one call from today's allowance. It gets the day, the
   *     visitor's hashed address and the limits ({visitor, site}), and returns "" when the
   *     call may go ahead, or "visitor" or "site" for the allowance that is used up.
   * :param send: fetch, or a stand-in in tests. Workers refuse fetch called as another
   *     object's method, so it is wrapped rather than stored.
   */
  constructor(env, allowance, send = (url, init) => fetch(url, init)) {
    this.env = env;
    this.allowance = allowance;
    this.send = send;
  }

  /**
   * Answer one call: the model's streamed reply, or a plain-text refusal.
   *
   * :param request: The browser's request.
   * :return: The response.
   */
  async handle(request) {
    const page = request.headers.get("Origin") || "";
    // Pages from this Worker's own address, or from an address in OTHER_PAGES, only. That
    // stops other web pages, but a script can fake it, which is why the allowance counts
    // every call too. Both sites' visitors share the one allowance.
    if (!this.answers(page, new URL(request.url).origin)) {
      return FreeChat.refusal(403, FreeChat.SAY.otherPage);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: FreeChat.cors(page, {
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
        }),
      });
    }
    if (request.method !== "POST") {
      return FreeChat.refusal(405, FreeChat.SAY.notAChat, page);
    }
    if (this.env.FREE_CHATS !== "on" || !this.env.OTARI_API_KEY) {
      return FreeChat.refusal(503, FreeChat.SAY.off, page);
    }
    const text = await FreeChat.readText(request, Number(this.env.MAX_REQUEST_BYTES));
    if (text === null) {
      return FreeChat.refusal(413, FreeChat.SAY.tooLong, page);
    }
    const call = FreeChat.parseCall(text);
    if (!call) {
      return FreeChat.refusal(400, FreeChat.SAY.notAChat, page);
    }
    const day = FreeChat.today();
    const visitor = await FreeChat.visitorId(request, day, this.env.OTARI_API_KEY);
    const usedUp = await this.allowance(day, visitor, FreeChat.limits(this.env, day));
    if (usedUp) {
      return FreeChat.refusal(429, usedUp === "visitor" ? FreeChat.SAY.visitorUsedUp : FreeChat.SAY.siteUsedUp, page);
    }
    const body = JSON.stringify(this.upstreamBody(call));
    // Otari has WAIT_MS to start its reply, a second try included. Once it has, the reply
    // streams for as long as it takes.
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), FreeChat.WAIT_MS);
    let note = {};
    let answer;
    try {
      answer = await this.ask(body, stop.signal, note);
      // A lost connection, or a failure on Otari's side, is often gone a moment later, so
      // Otari gets the same call once more, from the same allowance. Not after a refusal,
      // which would come again, nor once the time is up.
      if (answer.again) {
        await new Promise((resolve) => setTimeout(resolve, FreeChat.RETRY_PAUSE_MS));
        note = { attempt: 2 };
        answer = await this.ask(body, stop.signal, note);
      }
    } finally {
      clearTimeout(timer);
    }
    if (answer.refusal) {
      return FreeChat.refusal(...answer.refusal, page);
    }
    FreeChat.log({ upstream: answer.reply.status, bytes: text.length, ...note });
    return new Response(answer.reply.body, {
      status: 200,
      headers: FreeChat.cors(page, {
        "Content-Type": answer.reply.headers.get("Content-Type") || "text/event-stream",
        "Cache-Control": "no-store",
      }),
    });
  }

  /**
   * Send the call to Otari once.
   *
   * :param body: The call for Otari, as upstreamBody builds it, in JSON.
   * :param signal: Ends the call when Otari takes too long to start its reply.
   * :param note: What this try's log line adds: {} for the first, {attempt: 2} for the second.
   * :return: {reply} when Otari started its reply. Otherwise {refusal, again}: refusal is
   *     [status, words] for the visitor, and again is true when one more try is worth it,
   *     after a lost connection or a failure on Otari's side.
   */
  async ask(body, signal, note) {
    let reply;
    try {
      // The browser's own Authorization header, if any, is never passed on.
      reply = await this.send(`${this.env.OTARI_API}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.env.OTARI_API_KEY}` },
        body,
        signal,
      });
    } catch {
      const late = signal.aborted;
      FreeChat.log({ upstream: late ? "timeout" : "unreachable", ...note });
      return { refusal: [late ? 504 : 502, FreeChat.SAY.down], again: !late };
    }
    if (!reply.ok) {
      const code = await FreeChat.errorCode(reply);
      FreeChat.log({ upstream: reply.status, code, ...note });
      const refusal = FreeChat.upstreamRefusal(reply.status, code);
      // Words saying the service didn't answer mean the failure was on Otari's side.
      return { refusal, again: refusal[1] === FreeChat.SAY.down };
    }
    return { reply };
  }

  /**
   * Whether this server answers a page: its own, or one OTHER_PAGES lists.
   *
   * :param page: The page's address, from the request's Origin header, or "".
   * :param own: This Worker's own address.
   * :return: True when it answers that page.
   */
  answers(page, own) {
    return page !== "" && (page === own || FreeChat.otherPages(this.env.OTHER_PAGES).includes(page));
  }

  /**
   * Read OTHER_PAGES: the addresses of other pages this server answers, separated by
   * commas, such as IskoMatch Events'. Each becomes its origin (scheme, host and port),
   * and anything that isn't an http or https address is left out.
   *
   * :param setting: OTHER_PAGES, or undefined when it isn't set.
   * :return: The origins.
   */
  static otherPages(setting) {
    const origins = [];
    for (const part of String(setting || "").split(",")) {
      try {
        const url = new URL(part.trim());
        if (url.protocol === "https:" || url.protocol === "http:") {
          origins.push(url.origin);
        }
      } catch {
        // Not an address: left out.
      }
    }
    return origins;
  }

  /**
   * Build the call to Otari from the runtime's call. Only what the runtime sends is kept,
   * so a caller can't raise the cost with settings of its own, and this server sets the
   * longest reply and the sampling, which the runtime leaves open.
   *
   * :param call: The call parseCall read.
   * :return: The request body for Otari.
   */
  upstreamBody(call) {
    const body = {
      model: FreeChat.MODEL,
      messages: call.messages,
      stream: true,
      // The last chunk then carries the call's token counts, which the runtime keeps in its trace.
      stream_options: { include_usage: true },
      max_tokens: Number(this.env.MAX_TOKENS),
      ...FreeChat.SAMPLING,
    };
    if (call.tools) {
      body.tools = call.tools;
      body.tool_choice = "auto";
    }
    return body;
  }

  /**
   * Read the runtime's call (runtime/llm.js): this site's model, messages, stream: true
   * and, when the agent has tools, tools.
   *
   * :param text: The request body.
   * :return: {messages, tools} (tools null when there are none), or null for anything else.
   */
  static parseCall(text) {
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return null;
    }
    if (!body || typeof body !== "object" || body.model !== FreeChat.MODEL || body.stream !== true) {
      return null;
    }
    if (!Array.isArray(body.messages) || !body.messages.length) {
      return null;
    }
    if (body.tools !== undefined && !Array.isArray(body.tools)) {
      return null;
    }
    return { messages: body.messages, tools: body.tools?.length ? body.tools : null };
  }

  /**
   * Read a request body, stopping as soon as it is longer than the limit.
   *
   * :param request: The request.
   * :param limit: The most bytes to read.
   * :return: The body as text, or null when it is longer than the limit.
   */
  static async readText(request, limit) {
    if (Number(request.headers.get("Content-Length")) > limit) {
      return null;
    }
    if (!request.body) {
      return "";
    }
    const reader = request.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return new Blob(chunks).text();
  }

  /**
   * Today's date in the Philippines (UTC+8, with no daylight saving time), where most
   * visitors are, so the allowance starts again at their midnight and "tomorrow" in the
   * used-up messages means their tomorrow.
   *
   * :return: The date, as "YYYY-MM-DD".
   */
  static today() {
    return new Date(FreeChat.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }

  /**
   * The day's calls allowed. On JUDGING_DAYS, the challenge's judging, each visitor gets
   * JUDGING_VISITOR_CALLS_PER_DAY and the whole site JUDGING_SITE_CALLS_PER_DAY instead
   * of the usual limits, so judges don't find the free chats used up, even several judges
   * on one office network. A missing or unreadable setting leaves its usual limit, never
   * none.
   *
   * :param env: The Worker's settings.
   * :param day: The date in the Philippines, as "YYYY-MM-DD".
   * :return: {visitor, site}.
   */
  static limits(env, day) {
    const judging = /^(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})$/.exec(env.JUDGING_DAYS || "");
    // Dates written as "YYYY-MM-DD" sort as text.
    const onJudgingDay = judging !== null && judging[1] <= day && day <= judging[2];
    const pick = (usual, raised) => {
      const calls = Number(raised);
      return onJudgingDay && Number.isSafeInteger(calls) && calls > 0 ? calls : Number(usual);
    };
    return {
      visitor: pick(env.VISITOR_CALLS_PER_DAY, env.JUDGING_VISITOR_CALLS_PER_DAY),
      site: pick(env.SITE_CALLS_PER_DAY, env.JUDGING_SITE_CALLS_PER_DAY),
    };
  }

  /**
   * The visitor's internet address, hashed with the site's key and today's date. The
   * allowance never holds an address, and one day's hashes can't be matched to the next's.
   *
   * :param request: The request. Cloudflare puts the visitor's address in CF-Connecting-IP.
   * :param day: Today's date.
   * :param secret: The site's Otari key, which only this server knows.
   * :return: The hash, as 32 hex digits.
   */
  static async visitorId(request, day, secret) {
    const address = request.headers.get("CF-Connecting-IP") || "unknown";
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`${day} ${address}`)));
    return Array.from(mac.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  /**
   * Otari's error code for a refused call: its Otari-Error-Code header, or the code in its
   * JSON body.
   *
   * :param reply: Otari's response.
   * :return: The code, such as "budget_exceeded", or "".
   */
  static async errorCode(reply) {
    const header = reply.headers.get("Otari-Error-Code");
    if (header) {
      await reply.body?.cancel();
      return header;
    }
    try {
      const body = await reply.json();
      return typeof body?.code === "string" ? body.code : "";
    } catch {
      return "";
    }
  }

  /**
   * The status and words for a call Otari refused.
   *
   * :param status: Otari's HTTP status.
   * :param code: Otari's error code, or "".
   * :return: [status, words] for the visitor.
   */
  static upstreamRefusal(status, code) {
    // The key's spending limit or budget is reached, or the account is out of credit.
    if (code === "budget_exceeded" || code === "insufficient_funds" || status === 402) {
      return [429, FreeChat.SAY.allUsedUp];
    }
    // A wrong, expired or revoked key, or a key from the other region (421).
    if (status === 401 || status === 403 || status === 421) {
      return [503, FreeChat.SAY.off];
    }
    if (status === 429) {
      return [429, FreeChat.SAY.busy];
    }
    if (status >= 400 && status < 500) {
      return [502, FreeChat.SAY.refused];
    }
    return [502, FreeChat.SAY.down];
  }

  /**
   * A plain-text refusal.
   *
   * :param status: The HTTP status.
   * :param text: The words for the visitor.
   * :param origin: The page's address, for the CORS headers, or "" to send none.
   * :return: The response.
   */
  static refusal(status, text, origin = "") {
    return new Response(text, {
      status,
      headers: FreeChat.cors(origin, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }),
    });
  }

  /**
   * Add the CORS headers for the page's address. IskoMatch's page shares this server's
   * address, so its browser doesn't need them, but they're sent anyway, as the reference
   * asks of every reply (bundle_and_hosting.md). IskoMatch Events' page is on another
   * address: its browser reads a reply, refusals included, only with them.
   *
   * :param origin: The page's address, or "" for none.
   * :param headers: The other headers.
   * :return: The headers, with Access-Control-Allow-Origin when origin is given.
   */
  static cors(origin, headers) {
    return origin ? { ...headers, "Access-Control-Allow-Origin": origin, Vary: "Origin" } : headers;
  }
}
