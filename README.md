# IskoMatch

Find the scholarships you actually qualify for, and why. An open agentic website for
Filipino college students.

## What it does

Answer a few questions once: your year level, school, course, grades, family income and
where you live. IskoMatch checks them against the published rules of 31 scholarships, in
the Philippines and abroad, and gives each program one stamp:

- **Pasado ka!** You meet every rule we can check.
- **Kaya pa!** You miss one rule by a little.
- **Silipin muna** Check one thing on the official page.
- **Hindi pa ngayon** A rule leaves you out for now.

Each stamp comes with its reasons, rule by rule. You can also look up a program by name,
provider or country, even before you answer, and narrow your matches to programs open now
or opening soon, or by who gives them.

Put programs in your envelope to get one checklist of documents, each listed once with
where to get it, and their dates in order.

IskoMatch keeps track of time, too. Rules last checked more than a year ago can't earn
Pasado ka! When a program's last round has closed, it warns you if you'll likely have moved
past the year levels it takes by the next one. And when you come back to your envelope
after six months, it reminds you to answer again and to check papers that must be recent.

The check runs in your browser, with no AI. The assistant, Ask IskoMatch, is optional: it
explains your matches, looks up a program's rules and dates, and plans your envelope. It
can change your search and your envelope when you ask. It can't apply, submit forms or
contact a provider for you.

## IskoMatch Events

A second site, IskoMatch Events (`events/`), lists the events that help you get these
scholarships: info sessions, application workshops, exam reviews, and official exam and
interview days. Each event has a source you can open, and an event whose date isn't
announced yet shows the month it usually happens. Its own assistant answers from the list
and gives each event's official link. It can't sign you up.

IskoMatch's assistant can ask it. When you ask about events, a card first shows
"IskoMatch Events", its address and the first 140 characters of the request, and nothing
is sent until you choose:

- **Allow** asks once. **Always allow** stops the card for that site until you reload the
  page. **Decline** sends nothing, and the assistant says it didn't ask.
- The request names the program and only what you asked for, such as online, a region or
  a month. The assistant is told never to put your name, contact details or answers in
  it, but nothing filters it, so read it on the card.
- IskoMatch Events' assistant then runs in your IskoMatch tab, on the same free chats or
  your own key, and reads the event list in a hidden frame from its own address. It gets
  only the request, never your chat, and it can only read the list.
- A question that asks IskoMatch Events takes about two more model calls than the card's
  estimate, from the same daily allowance.

## Free AI chats

You don't need an AI key to use the assistant: IskoMatch pays for the questions, up to a
daily limit. The page sends each chat to IskoMatch's server, which adds IskoMatch's key
for Otari, the AI service, and streams the answer back. The key never reaches your
browser.

Limits keep the spending small:

- The server refuses web pages other than IskoMatch's and IskoMatch Events', takes only
  the site's model, and limits the size of each chat and each answer.
- Each visitor, and the whole site, gets a set number of model calls a day
  (`wrangler.jsonc`), shared by both sites. One question takes a few calls, because the assistant looks things
  up. The day starts at midnight in the Philippines. During the Open Agentic Web
  Challenge's judging, January 12 to 19 in the Philippines, each visitor and the whole
  site get more.
- The server's Otari key has a spending limit of its own.

When the free questions run out, the assistant says so, and they come back the next day.

The assistant's panel shows only the chat, to everyone. `site/base.css` hides the rest of
what the runtime shows: its model status, its Developer button and developer view, the list
of the page's actions, the window that shows an agent's instructions, ⚙ AI model settings
(for an own AI key) and the "Agents working for you" box, also with `?dev=1` in the
address. The key, the model and the limits stay on the server, and the instructions are
public in each site's network file. The one-line note under the chat says the questions are free up
to a daily limit and where they go, and links to the
[terms and privacy page](site/terms.html), which says what the assistant can do and who it
asks.

If Otari can't be reached, or fails on its side, the server asks it once more before the
assistant tells you to try again. The second try doesn't count as another call.

## Privacy

Both sites link to one page, [site/terms.html](site/terms.html), with these notes in plain
words and the terms of use. Change it with the code it describes, and update its date.

- Your answers stay in the browser tab and are not saved. The envelope and the documents
  you tick, with the dates you started it and ticked each one, are kept in this browser
  only.
- The assistant never gets your grade, family income, age, city or groups. For those, it
  sees only whether each rule passes, which can hint at them. It does see your other
  answers, such as your year level and course.
- Your chats with the assistant go through IskoMatch's server to Otari, which answers
  them, and the server keeps no copy. To count your free questions, it keeps a one-way
  hash of your internet address, never the address itself, and deletes the counts when
  the next day's count starts.
- When the assistant asks IskoMatch Events, only the request on the card goes to its
  assistant, which answers through the same AI service. IskoMatch Events' own server only
  sends the page's files and the event list, and keeps nothing.

## Data

[`site/data/scholarships.json`](site/data/scholarships.json),
[`site/data/documents.json`](site/data/documents.json) and
[`events/site/data/events.json`](events/site/data/events.json) are open data. Each record lists its
sources, when it was last checked and where its rules come from. A rule the sources don't
state is "unknown", so it can never earn Pasado ka! The format is in
[docs/data-format.md](docs/data-format.md). An event goes on the list only with a source
you can open, and never with a guessed date: see
[docs/events-format.md](docs/events-format.md).

IskoMatch is a student project. No scholarship provider runs it, and a match is not an
approval: always read the official page before you apply.

## Run it

You need Node.js 22 or later. There is nothing to install.

```sh
npm run serve   # IskoMatch at http://127.0.0.1:8080, without the chat (see Run the server)
npm test        # the engine, both pages, the assistants' actions and the server
npm run check   # the data, the event list, the shared files and both agent networks
npm run build   # after you change the data, the event list, a shared file or a .hocon
```

`npm run build` copies the files both sites share from `site/` into `events/site/`:
`site/runtime/`, `site/fonts/`, `site/base.css` and `site/js/assistant-panel.js`. Change
them in `site/` only. `npm run check` fails when a copy differs.

## Run the server

The free-chat server is a Cloudflare Worker, which also serves `site/`. Its code is in
`server/`, and its settings, the limits included, in `wrangler.jsonc`. Its Otari key is a
secret, never in the repository.

To try it on this computer:

1. Copy `.env.example` to `.env`, and paste the server's Otari key after
   `OTARI_API_KEY=`. Git ignores `.env`.
2. Run `npm run server` and open http://127.0.0.1:8787. It serves a copy of `site/`
   whose chats go to the server on this computer, so run it again after you change the
   site. The first run fetches Wrangler, Cloudflare's tool.
3. For IskoMatch Events, run `npm run events` in a second terminal and open
   http://[::1]:8081. Its chats go to the same server, and IskoMatch's assistant asks
   this copy.

To put it on Cloudflare (the free plan is enough):

1. In the Cloudflare dashboard, open Workers & Pages, create an application and import
   this GitHub repository, with the default deploy command (`npx wrangler deploy`). Keep
   the name `iskomatch`, as in `wrangler.jsonc`.
2. In the Worker's settings, under Variables and Secrets, add the secret `OTARI_API_KEY`
   with the server's Otari key. From then on, each push to `main` deploys the site and
   the server.

The page sends its chats to `llm_router.base_url` in `site/agent-manifest.json`: the
Worker's address followed by `/llm/v1`. If you deploy your own copy, change it to your
Worker's address and run `npm run network`.

To put IskoMatch Events on Cloudflare, import the repository a second time, named
`iskomatch-events`, with `events/` as its root folder: `events/wrangler.jsonc` serves
`events/site/` and needs no secret. Its page sends its chats to the same Worker address,
in `events/site/agent-manifest.json`, and `OTHER_PAGES` in `wrangler.jsonc` lets the
server answer it.

The files name the two sites by their workers.dev addresses,
`https://iskomatch.rodmina-ibe.workers.dev` and
`https://iskomatch-events.rodmina-ibe.workers.dev`; the local copies swap in the
addresses on this computer. If you deploy your own copy, replace both everywhere in the
repository, `server/local-site.mjs` included, and run `npm run build`. Then check the
link the way another site would:

```sh
node tools/agentify-website/scripts/check_partner.mjs https://iskomatch-events.rodmina-ibe.workers.dev/iskomatch_events --origin https://iskomatch.rodmina-ibe.workers.dev
```

Give the server an Otari key of its own, with a spending limit. To stop the free chats,
set `FREE_CHATS` to `"off"` in `wrangler.jsonc` and push, or delete that key on otari.ai.
Visitors can still add their own.

## How it's made

- `site/` is the whole website: plain HTML, CSS and JavaScript.
- `site/js/eligibility.js` checks the rules, `site/js/plan.js` builds the envelope, and
  `site/js/assistant-view.js` decides everything the assistant may read.
- `site/site-actions.js` holds the six actions the assistant can call, and
  `site/iskomatch.hocon` describes its two agents.
- `server/` is the free-chat server: `server/proxy.js` checks each chat and passes it to
  Otari, and `server/allowance.js` counts the day's free calls. `wrangler.jsonc` sets it
  up on Cloudflare.
- `events/site/` is IskoMatch Events: `events/site/data/events.json` is its list,
  `events/site/js/event-actions.js` holds the two reads its assistant and IskoMatch's can
  call, and `events/site/iskomatch_events.hocon` describes its assistant. Its page and
  the reads share `events/site/js/events.js`, which finds and describes events.
- `tools/build-data.mjs` checks the data and writes `site/js/scholarship-data.js`.
  `tools/build-events.mjs` does the same for the event list, and `tools/copy-shared.mjs`
  copies the shared files into `events/site/`.
- `tools/agentify-website/` is the Open Agentic Web starter both assistants are built on.
  Its runtime is copied into `site/runtime/`, and from there into `events/site/runtime/`.

## License

Apache 2.0, see [LICENSE](LICENSE). The starter and its runtime keep their own Apache 2.0
license files.
