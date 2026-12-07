# IskoMatch

Find the scholarships you actually qualify for, and why. An open agentic website for
Filipino college students.

## What it does

Answer a few questions once: your year level, school, course, grades, family income and
where you live. IskoMatch checks them against the published rules of 29 scholarships, in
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

## Privacy

- Your answers stay in the browser tab and are not saved. The envelope and the documents
  you tick, with the dates you started it and ticked each one, are kept in this browser
  only.
- The assistant never gets your grade, family income, age, city or groups. For those, it
  sees only whether each rule passes, which can hint at them. It does see your other
  answers, such as your year level and course. Your messages go to the AI provider you
  choose in the assistant's settings.

## Data

[`site/data/scholarships.json`](site/data/scholarships.json) and
[`site/data/documents.json`](site/data/documents.json) are open data. Each record lists its
sources, when it was last checked and where its rules come from. A rule the sources don't
state is "unknown", so it can never earn Pasado ka! The format is in
[docs/data-format.md](docs/data-format.md).

IskoMatch is a student project. No scholarship provider runs it, and a match is not an
approval: always read the official page before you apply.

## Run it

You need Node.js 22 or later. There is nothing to install.

```sh
npm run serve   # the site at http://127.0.0.1:8080
npm test        # the engine, the page and the assistant's actions
npm run check   # the data and the agent network are valid and up to date
npm run build   # after you change the data or site/iskomatch.hocon
```

## How it's made

- `site/` is the whole website: plain HTML, CSS and JavaScript.
- `site/js/eligibility.js` checks the rules, `site/js/plan.js` builds the envelope, and
  `site/js/assistant-view.js` decides everything the assistant may read.
- `site/site-actions.js` holds the five actions the assistant can call, and
  `site/iskomatch.hocon` describes its two agents.
- `tools/build-data.mjs` checks the data and writes `site/js/scholarship-data.js`.
- `tools/agentify-website/` is the Open Agentic Web starter the assistant is built on. Its
  runtime is copied into `site/runtime/`.

## License

Apache 2.0, see [LICENSE](LICENSE). The starter and its runtime keep their own Apache 2.0
license files.
