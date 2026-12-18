// Checks the free-chat server (server/proxy.js): which calls it refuses and in what words,
// what it sends to Otari, when it asks Otari a second time, that the reply comes back
// unchanged, and each day's limits.
// Run from the repository root: npm test
// Otari and the allowance are stand-ins. No model is called.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { FreeChat } from "../proxy.js";

// The Worker's address in these tests.
const SITE = "https://iskomatch.example.workers.dev";
// IskoMatch Events' page, on another address.
const EVENTS = "https://iskomatch-events.example.workers.dev";

// The Worker's settings, as in wrangler.jsonc, with a made-up key.
const ENV = {
  OTARI_API_KEY: "sk-site-0000000000",
  OTARI_API: "https://otari.example/api/v1",
  FREE_CHATS: "on",
  MAX_TOKENS: 4096,
  MAX_REQUEST_BYTES: 2000,
  VISITOR_CALLS_PER_DAY: 125,
  SITE_CALLS_PER_DAY: 250,
  OTHER_PAGES: EVENTS,
};

// A model call as runtime/llm.js sends it.
const CALL = {
  model: FreeChat.MODEL,
  messages: [
    { role: "system", content: "You are IskoMatch's assistant." },
    { role: "user", content: "Which scholarships can I apply for?" },
  ],
  stream: true,
  tools: [{ type: "function", function: { name: "website_get_matches", description: "Read the matches.", parameters: { type: "object", properties: {} } } }],
  tool_choice: "auto",
};

// The server's log lines, kept here instead of printed.
const LOGS = [];
FreeChat.log = (entry) => LOGS.push(JSON.stringify(entry));

// No pause before a second try, except in the test that checks it.
FreeChat.RETRY_PAUSE_MS = 0;

// A streamed reply, as Otari sends it.
const STREAM = 'data: {"model":"alibaba/qwen3.8-flash","choices":[{"delta":{"content":"Hi"}}]}\n\n'
  + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":1}}\n\n'
  + "data: [DONE]\n\n";

class FreeChatTest {
  /**
   * A request from the page, as the browser sends it.
   *
   * :param body: The call, or text to send as it is.
   * :param origin: The page's address, or "" for a request with no Origin.
   * :param method: The HTTP method.
   * :param headers: More headers.
   * :return: The request.
   */
  static request(body, { origin = SITE, method = "POST", headers = {} } = {}) {
    const init = { method, headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.5", ...headers } };
    if (origin) {
      init.headers.Origin = origin;
    }
    if (method === "POST") {
      init.body = typeof body === "string" ? body : JSON.stringify(body);
    }
    return new Request(`${SITE}${FreeChat.PATH}`, init);
  }

  /**
   * A stand-in for Otari that records each call.
   *
   * :param reply: Makes the response, or an Error to throw as a failed connection.
   * :return: {calls, send}.
   */
  static otari(reply = () => new Response(STREAM, { headers: { "Content-Type": "text/event-stream" } })) {
    const calls = [];
    const send = async (url, init) => {
      calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      if (reply instanceof Error) {
        throw reply;
      }
      return reply();
    };
    return { calls, send };
  }

  /**
   * A stand-in for the allowance that records each call it takes.
   *
   * :param answer: What it answers: "", "visitor" or "site".
   * :return: {taken, take}.
   */
  static allowance(answer = "") {
    const taken = [];
    const take = async (day, visitor, limits) => {
      taken.push({ day, visitor, limits });
      return answer;
    };
    return { taken, take };
  }

  /**
   * Send one request through the server.
   *
   * :return: {response, otari, allowance}.
   */
  static async run(request, { env = ENV, reply, answer = "" } = {}) {
    const otari = FreeChatTest.otari(reply);
    const allowance = FreeChatTest.allowance(answer);
    const response = await new FreeChat(env, allowance.take, otari.send).handle(request);
    return { response, otari, allowance };
  }

  /**
   * Check a plain-text refusal and that nothing reached Otari.
   */
  static async assertRefused(run, status, words) {
    assert.equal(run.response.status, status);
    assert.equal(run.response.headers.get("Content-Type"), "text/plain; charset=utf-8");
    assert.equal(await run.response.text(), words);
    assert.equal(run.otari.calls.length, 0);
  }

  /**
   * Another web page, or a request with no Origin, gets a refusal with no CORS headers,
   * and takes nothing from the allowance.
   */
  static async testRefusesOtherPages() {
    for (const origin of ["https://elsewhere.example", ""]) {
      const run = await FreeChatTest.run(FreeChatTest.request(CALL, { origin }));
      await FreeChatTest.assertRefused(run, 403, FreeChat.SAY.otherPage);
      assert.equal(run.response.headers.get("Access-Control-Allow-Origin"), null);
      assert.equal(run.allowance.taken.length, 0);
    }
  }

  /**
   * IskoMatch Events' page gets the same answers as IskoMatch's own, with its own address
   * in the CORS header of each, refusals included, so its chat can show them. Without
   * OTHER_PAGES, it is refused like any other page.
   */
  static async testAnswersOtherPages() {
    const preflight = await FreeChatTest.run(FreeChatTest.request(null, { origin: EVENTS, method: "OPTIONS" }));
    assert.equal(preflight.response.status, 204);
    assert.equal(preflight.response.headers.get("Access-Control-Allow-Origin"), EVENTS);
    assert.equal(preflight.response.headers.get("Access-Control-Allow-Headers"), "Content-Type");
    const chat = await FreeChatTest.run(FreeChatTest.request(CALL, { origin: EVENTS }));
    assert.equal(chat.response.status, 200);
    assert.equal(chat.response.headers.get("Access-Control-Allow-Origin"), EVENTS);
    assert.equal(await chat.response.text(), STREAM);
    assert.equal(chat.allowance.taken.length, 1);
    const usedUp = await FreeChatTest.run(FreeChatTest.request(CALL, { origin: EVENTS }), { answer: "visitor" });
    await FreeChatTest.assertRefused(usedUp, 429, FreeChat.SAY.visitorUsedUp);
    assert.equal(usedUp.response.headers.get("Access-Control-Allow-Origin"), EVENTS);
    const { OTHER_PAGES, ...alone } = ENV;
    const refused = await FreeChatTest.run(FreeChatTest.request(CALL, { origin: EVENTS }), { env: alone });
    await FreeChatTest.assertRefused(refused, 403, FreeChat.SAY.otherPage);
    assert.equal(refused.response.headers.get("Access-Control-Allow-Origin"), null);
    assert.equal(refused.allowance.taken.length, 0);
  }

  /**
   * OTHER_PAGES keeps each address's origin and leaves out what isn't an http or https
   * address, such as "null", the Origin of a sandboxed frame.
   */
  static testReadsOtherPages() {
    assert.deepEqual(
      FreeChat.otherPages(" https://iskomatch-events.example/ , http://[::1]:8081,null,,ftp://files.example,not an address"),
      ["https://iskomatch-events.example", "http://[::1]:8081"],
    );
    assert.deepEqual(FreeChat.otherPages(undefined), []);
  }

  /**
   * IskoMatch Events' network asks for the one model this server pays for, or its calls
   * would all be refused.
   */
  static async testEventsUseTheModel() {
    const events = JSON.parse(await readFile(new URL("../../events/site/iskomatch_events.network.json", import.meta.url), "utf8"));
    assert.equal(events.llm_config.model_name, FreeChat.MODEL);
  }

  /**
   * The page's own preflight is answered, and other methods are refused.
   */
  static async testAnswersPreflight() {
    const preflight = await FreeChatTest.run(FreeChatTest.request(null, { method: "OPTIONS" }));
    assert.equal(preflight.response.status, 204);
    assert.equal(preflight.response.headers.get("Access-Control-Allow-Origin"), SITE);
    assert.equal(preflight.response.headers.get("Access-Control-Allow-Methods"), "POST");
    const get = await FreeChatTest.run(FreeChatTest.request(null, { method: "GET" }));
    await FreeChatTest.assertRefused(get, 405, FreeChat.SAY.notAChat);
  }

  /**
   * With free chats off, or no key set, the visitor reads that free questions are off.
   */
  static async testOffWithoutSwitchOrKey() {
    for (const env of [{ ...ENV, FREE_CHATS: "off" }, { ...ENV, OTARI_API_KEY: undefined }]) {
      const run = await FreeChatTest.run(FreeChatTest.request(CALL), { env });
      await FreeChatTest.assertRefused(run, 503, FreeChat.SAY.off);
      assert.equal(run.allowance.taken.length, 0);
    }
  }

  /**
   * A call longer than MAX_REQUEST_BYTES is refused, whether it says its length or not.
   */
  static async testRefusesLongChats() {
    const long = { ...CALL, messages: [...CALL.messages, { role: "user", content: "x".repeat(3000) }] };
    const run = await FreeChatTest.run(FreeChatTest.request(long));
    await FreeChatTest.assertRefused(run, 413, FreeChat.SAY.tooLong);
    assert.equal(run.allowance.taken.length, 0);
    const declared = { headers: new Headers({ "Content-Length": "5000" }), body: null };
    assert.equal(await FreeChat.readText(declared, 2000), null);
  }

  /**
   * Anything but the runtime's call for this site's model is refused.
   */
  static async testRefusesOtherCalls() {
    const others = [
      "not json",
      { ...CALL, model: "openai/gpt-5" },
      { ...CALL, stream: false },
      { ...CALL, messages: [] },
      { ...CALL, tools: "website_get_matches" },
    ];
    for (const body of others) {
      const run = await FreeChatTest.run(FreeChatTest.request(body));
      await FreeChatTest.assertRefused(run, 400, FreeChat.SAY.notAChat);
      assert.equal(run.allowance.taken.length, 0);
    }
  }

  /**
   * When the visitor's or the site's allowance is used up, the visitor reads which, as
   * plain text with the CORS header, and nothing reaches Otari.
   */
  static async testUsedUpMessages() {
    const visitor = await FreeChatTest.run(FreeChatTest.request(CALL), { answer: "visitor" });
    await FreeChatTest.assertRefused(visitor, 429, FreeChat.SAY.visitorUsedUp);
    assert.equal(visitor.response.headers.get("Access-Control-Allow-Origin"), SITE);
    const [taken] = visitor.allowance.taken;
    assert.match(taken.day, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(taken.limits, { visitor: 125, site: 250 });
    const site = await FreeChatTest.run(FreeChatTest.request(CALL), { answer: "site" });
    await FreeChatTest.assertRefused(site, 429, FreeChat.SAY.siteUsedUp);
  }

  /**
   * Otari gets the site's key, never the browser's, and only the runtime's call with this
   * server's longest reply and sampling. Other settings in the browser's call are dropped.
   */
  static async testForwardsWithSiteKey() {
    const request = FreeChatTest.request({ ...CALL, temperature: 2, top_p: 1, presence_penalty: 2, max_tokens: 100000 }, { headers: { Authorization: "Bearer sk-visitor-0000000000" } });
    const { otari } = await FreeChatTest.run(request);
    assert.equal(otari.calls.length, 1);
    const [call] = otari.calls;
    assert.equal(call.url, "https://otari.example/api/v1/chat/completions");
    assert.equal(call.headers.Authorization, "Bearer sk-site-0000000000");
    assert.deepEqual(call.body, {
      model: FreeChat.MODEL,
      messages: CALL.messages,
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: 4096,
      temperature: 0.3,
      top_p: 0.8,
      presence_penalty: 0,
      tools: CALL.tools,
      tool_choice: "auto",
    });
    const { tools, tool_choice, ...noTools } = CALL;
    const plain = await FreeChatTest.run(FreeChatTest.request(noTools));
    assert.equal("tools" in plain.otari.calls[0].body, false);
    assert.equal("tool_choice" in plain.otari.calls[0].body, false);
  }

  /**
   * Otari's streamed reply reaches the page unchanged.
   */
  static async testStreamsReplyUnchanged() {
    const { response } = await FreeChatTest.run(FreeChatTest.request(CALL));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "text/event-stream");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), SITE);
    assert.equal(await response.text(), STREAM);
  }

  /**
   * Each kind of refusal from Otari becomes words the visitor can act on. Only a failure on
   * Otari's side, or a lost connection, is tried a second time first: a refusal would come
   * again.
   */
  static async testOtariRefusals() {
    const json = (status, body, headers = {}) => () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
    const cases = [
      [json(403, { detail: "Key has exceeded budget limit" }, { "Otari-Error-Code": "budget_exceeded" }), 429, FreeChat.SAY.allUsedUp, 1],
      [json(403, { detail: "Key has exceeded budget limit", code: "budget_exceeded" }), 429, FreeChat.SAY.allUsedUp, 1],
      [json(402, { detail: "Insufficient funds", code: "insufficient_funds" }), 429, FreeChat.SAY.allUsedUp, 1],
      [json(500, { detail: "Key has exceeded budget limit", code: "budget_exceeded" }), 429, FreeChat.SAY.allUsedUp, 1],
      [json(401, { detail: "API key has expired" }), 503, FreeChat.SAY.off, 1],
      [json(421, { detail: "Use https://eu.api.otari.ai" }), 503, FreeChat.SAY.off, 1],
      [json(429, { code: "rate_limited" }), 429, FreeChat.SAY.busy, 1],
      [json(400, { detail: "Bad request" }), 502, FreeChat.SAY.refused, 1],
      [() => new Response("Bad gateway", { status: 502 }), 502, FreeChat.SAY.down, 2],
      [new Error("connection refused"), 502, FreeChat.SAY.down, 2],
    ];
    for (const [reply, status, words, tries] of cases) {
      const { response, otari } = await FreeChatTest.run(FreeChatTest.request(CALL), { reply });
      assert.equal(response.status, status, words);
      assert.equal(response.headers.get("Content-Type"), "text/plain; charset=utf-8");
      assert.equal(await response.text(), words);
      assert.equal(otari.calls.length, tries, `${status} ${words}`);
    }
  }

  /**
   * After a lost connection or a failure on Otari's side, Otari gets the same call once
   * more, after a pause, and the visitor gets that reply. The second try takes nothing more
   * from the allowance, and its log line says it was the second.
   */
  static async testTriesAgain() {
    const pause = FreeChat.RETRY_PAUSE_MS;
    FreeChat.RETRY_PAUSE_MS = 30;
    try {
      const failures = {
        "a failure on Otari's side": () => new Response("Service unavailable", { status: 503 }),
        "a lost connection": () => {
          throw new TypeError("Network connection lost.");
        },
      };
      for (const [failure, fail] of Object.entries(failures)) {
        LOGS.length = 0;
        const times = [];
        const reply = () => {
          times.push(performance.now());
          return times.length === 1 ? fail() : new Response(STREAM, { headers: { "Content-Type": "text/event-stream" } });
        };
        const { response, otari, allowance } = await FreeChatTest.run(FreeChatTest.request(CALL), { reply });
        assert.equal(response.status, 200, failure);
        assert.equal(response.headers.get("Access-Control-Allow-Origin"), SITE);
        assert.equal(await response.text(), STREAM);
        assert.equal(otari.calls.length, 2, failure);
        assert.deepEqual(otari.calls[1], otari.calls[0], "the second try sends the same call");
        assert.equal(allowance.taken.length, 1, "the second try takes nothing more from the allowance");
        assert.ok(times[1] - times[0] >= 25, `the second try waits a moment after ${failure}`);
        const [first, second] = LOGS.map((line) => JSON.parse(line));
        assert.equal(LOGS.length, 2);
        assert.equal("attempt" in first, false);
        assert.equal(second.attempt, 2);
        assert.equal(second.upstream, 200);
      }
    } finally {
      FreeChat.RETRY_PAUSE_MS = pause;
    }
  }

  /**
   * When Otari doesn't start its reply in time, the visitor is told to try again instead of
   * waiting on, and Otari isn't asked again. A second try gets only the time the first one
   * left. A reply that started in time is never cut off.
   */
  static async testStopsWaitingForOtari() {
    const wait = FreeChat.WAIT_MS;
    FreeChat.WAIT_MS = 20;
    try {
      let calls = 0;
      // Like fetch, it fails at once when the time is already up.
      const silent = (url, init) => new Promise((resolve, reject) => {
        calls += 1;
        const stop = () => reject(new DOMException("The operation was aborted.", "AbortError"));
        if (init.signal.aborted) {
          stop();
        }
        init.signal.addEventListener("abort", stop);
      });
      const late = await new FreeChat(ENV, FreeChatTest.allowance().take, silent).handle(FreeChatTest.request(CALL));
      assert.equal(late.status, 504);
      assert.equal(late.headers.get("Content-Type"), "text/plain; charset=utf-8");
      assert.equal(await late.text(), FreeChat.SAY.down);
      assert.equal(calls, 1, "a call that ran out of time isn't sent again");

      const signals = [];
      const failsThenSilent = (url, init) => {
        signals.push(init.signal);
        return signals.length === 1 ? Promise.resolve(new Response("Service unavailable", { status: 503 })) : silent(url, init);
      };
      const second = await new FreeChat(ENV, FreeChatTest.allowance().take, failsThenSilent).handle(FreeChatTest.request(CALL));
      assert.equal(second.status, 504);
      assert.equal(signals.length, 2);
      assert.equal(signals[1], signals[0], "both tries share one time limit");

      let signal;
      const prompt = (url, init) => {
        signal = init.signal;
        return Promise.resolve(new Response(STREAM, { headers: { "Content-Type": "text/event-stream" } }));
      };
      const answered = await new FreeChat(ENV, FreeChatTest.allowance().take, prompt).handle(FreeChatTest.request(CALL));
      await new Promise((resolve) => setTimeout(resolve, 3 * FreeChat.WAIT_MS));
      assert.equal(signal.aborted, false);
      assert.equal(await answered.text(), STREAM);
    } finally {
      FreeChat.WAIT_MS = wait;
    }
  }

  /**
   * The log gets statuses, codes and sizes, never what the visitor wrote, their address or
   * the key.
   */
  static async testLogHoldsNoChat() {
    LOGS.length = 0;
    await FreeChatTest.run(FreeChatTest.request(CALL));
    const refused = () => new Response(JSON.stringify({ detail: "Key has exceeded budget limit", code: "budget_exceeded" }), { status: 403 });
    await FreeChatTest.run(FreeChatTest.request(CALL), { reply: refused });
    assert.equal(LOGS.length, 2);
    const log = LOGS.join("\n");
    for (const secret of ["Which scholarships", "IskoMatch's assistant", "website_get_matches", "203.0.113.5", ENV.OTARI_API_KEY]) {
      assert.ok(!log.includes(secret), `The log holds "${secret}".`);
    }
  }

  /**
   * The allowance gets a hash that stays the same for one visitor all day, changes with the
   * day and the address, and holds no address.
   */
  static async testVisitorIdKeepsNoAddress() {
    const from = (address) => FreeChatTest.request(CALL, { headers: { "CF-Connecting-IP": address } });
    const today = await FreeChat.visitorId(from("203.0.113.5"), "2026-12-08", ENV.OTARI_API_KEY);
    assert.match(today, /^[0-9a-f]{32}$/);
    assert.equal(await FreeChat.visitorId(from("203.0.113.5"), "2026-12-08", ENV.OTARI_API_KEY), today);
    assert.notEqual(await FreeChat.visitorId(from("203.0.113.5"), "2026-12-09", ENV.OTARI_API_KEY), today);
    assert.notEqual(await FreeChat.visitorId(from("203.0.113.6"), "2026-12-08", ENV.OTARI_API_KEY), today);
  }

  /**
   * The day changes at midnight in the Philippines (16:00 UTC).
   */
  static async testDayIsThePhilippineDate() {
    const now = FreeChat.now;
    try {
      FreeChat.now = () => Date.parse("2026-12-08T15:59:00Z");
      assert.equal(FreeChat.today(), "2026-12-08");
      FreeChat.now = () => Date.parse("2026-12-08T16:00:00Z");
      assert.equal(FreeChat.today(), "2026-12-09");
    } finally {
      FreeChat.now = now;
    }
  }

  /**
   * On the judging days, and only then, each visitor and the whole site get the judging
   * limits. A missing or unreadable setting leaves its usual limit, never none.
   */
  static async testJudgingDaysRaiseTheLimits() {
    const env = {
      ...ENV,
      JUDGING_DAYS: "2027-01-12/2027-01-19",
      JUDGING_VISITOR_CALLS_PER_DAY: 300,
      JUDGING_SITE_CALLS_PER_DAY: 900,
    };
    assert.deepEqual(FreeChat.limits(env, "2027-01-11"), { visitor: 125, site: 250 });
    assert.deepEqual(FreeChat.limits(env, "2027-01-12"), { visitor: 300, site: 900 });
    assert.deepEqual(FreeChat.limits(env, "2027-01-19"), { visitor: 300, site: 900 });
    assert.deepEqual(FreeChat.limits(env, "2027-01-20"), { visitor: 125, site: 250 });
    for (const unread of [
      ENV,
      { ...ENV, JUDGING_DAYS: "2027-01-12/2027-01-19" },
      { ...env, JUDGING_DAYS: "2027-01-12" },
      { ...env, JUDGING_VISITOR_CALLS_PER_DAY: "many", JUDGING_SITE_CALLS_PER_DAY: 0 },
    ]) {
      assert.deepEqual(FreeChat.limits(unread, "2027-01-15"), { visitor: 125, site: 250 });
    }
    // Each limit falls back on its own.
    assert.deepEqual(FreeChat.limits({ ...env, JUDGING_SITE_CALLS_PER_DAY: undefined }, "2027-01-15"), { visitor: 300, site: 250 });
    assert.deepEqual(FreeChat.limits({ ...env, JUDGING_VISITOR_CALLS_PER_DAY: undefined }, "2027-01-15"), { visitor: 125, site: 900 });
    // A call at 2 AM on Jan 12 in the Philippines gets the judging limits.
    const now = FreeChat.now;
    try {
      FreeChat.now = () => Date.parse("2027-01-11T18:00:00Z");
      const run = await FreeChatTest.run(FreeChatTest.request(CALL), { env });
      assert.equal(run.response.status, 200);
      const [taken] = run.allowance.taken;
      assert.equal(taken.day, "2027-01-12");
      assert.deepEqual(taken.limits, { visitor: 300, site: 900 });
    } finally {
      FreeChat.now = now;
    }
  }

  /**
   * wrangler.jsonc's judging days are the challenge's judging period, Jan 11, 10 AM to
   * Jan 18, 5 PM Pacific time, as dates in the Philippines, and they raise both limits.
   */
  static async testJudgingDaysMatchTheRules() {
    const settings = await readFile(new URL("../../wrangler.jsonc", import.meta.url), "utf8");
    const read = (name) => new RegExp(`"${name}":\\s*"?([^",\\s]+)`).exec(settings)?.[1];
    const now = FreeChat.now;
    const dates = [];
    try {
      for (const moment of ["2027-01-11T10:00:00-08:00", "2027-01-18T17:00:00-08:00"]) {
        FreeChat.now = () => Date.parse(moment);
        dates.push(FreeChat.today());
      }
    } finally {
      FreeChat.now = now;
    }
    assert.deepEqual(dates, ["2027-01-12", "2027-01-19"]);
    assert.equal(read("JUDGING_DAYS"), dates.join("/"));
    assert.ok(Number(read("JUDGING_VISITOR_CALLS_PER_DAY")) > Number(read("VISITOR_CALLS_PER_DAY")));
    assert.ok(Number(read("JUDGING_SITE_CALLS_PER_DAY")) > Number(read("SITE_CALLS_PER_DAY")));
  }
}

test("other pages and requests with no Origin are refused", FreeChatTest.testRefusesOtherPages);
test("the page's preflight is answered and other methods are refused", FreeChatTest.testAnswersPreflight);
test("IskoMatch Events' page is answered like IskoMatch's own, only when OTHER_PAGES lists it", FreeChatTest.testAnswersOtherPages);
test("OTHER_PAGES keeps only http and https origins", FreeChatTest.testReadsOtherPages);
test("IskoMatch Events' network asks for the model this server pays for", FreeChatTest.testEventsUseTheModel);
test("free chats off, or no key, says so", FreeChatTest.testOffWithoutSwitchOrKey);
test("calls over the size limit are refused", FreeChatTest.testRefusesLongChats);
test("anything but the runtime's call for this site's model is refused", FreeChatTest.testRefusesOtherCalls);
test("a used-up allowance says whose, and nothing reaches Otari", FreeChatTest.testUsedUpMessages);
test("Otari gets the site's key and only the runtime's call", FreeChatTest.testForwardsWithSiteKey);
test("the streamed reply reaches the page unchanged", FreeChatTest.testStreamsReplyUnchanged);
test("Otari's refusals become words the visitor can act on", FreeChatTest.testOtariRefusals);
test("a lost connection or a failure on Otari's side is tried once more", FreeChatTest.testTriesAgain);
test("a call Otari doesn't start answering in time is ended with a message", FreeChatTest.testStopsWaitingForOtari);
test("the log holds no chat, address or key", FreeChatTest.testLogHoldsNoChat);
test("the allowance gets a daily hash, never an address", FreeChatTest.testVisitorIdKeepsNoAddress);
test("the day changes at midnight in the Philippines", FreeChatTest.testDayIsThePhilippineDate);
test("on the judging days, and only then, each visitor and the whole site get more calls", FreeChatTest.testJudgingDaysRaiseTheLimits);
test("wrangler.jsonc's judging days are the challenge's judging period in the Philippines", FreeChatTest.testJudgingDaysMatchTheRules);
