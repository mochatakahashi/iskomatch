# IskoMatch Events data format

IskoMatch Events keeps its list in one JSON file, published as open data under the
Apache 2.0 license: [`events/site/data/events.json`](../events/site/data/events.json).
Each event names the IskoMatch programs it helps with, by their ids in
[`site/data/scholarships.json`](../site/data/scholarships.json).

The page doesn't read the file directly. `npm run data` checks it and writes
`events/site/js/event-data.js`, which the page, its action bridge and the tests import.
Never edit that file by hand. `npm run check` fails when the list has a problem or the
module is out of date. The build also copies in each program's name, so run it again after
a program's name changes.

## What goes in

Only events that help a student get one of IskoMatch's programs:

| Kind | What it is |
| --- | --- |
| `info-session` | The provider, a school or a local government explains a program and how to apply. |
| `application-workshop` | Help with filling in the forms or preparing the documents. |
| `exam-review` | A review for a program's exam, run by the program, a school, a local government or a non-profit. Never a commercial review center. |
| `exam-day` | The program's official exam day. |
| `interview-day` | The program's official interview days. |

Two rules keep the list honest:

- **Every event needs a source you can open.** The organizer's own page or notice comes
  first. An event found only in a post you couldn't open stays out until someone checks
  it.
- **Never guess a date.** When this year's date isn't announced, write
  `"status": "expected"` with the month it usually happens, and say how you know in
  `usually`. The page and the assistant say "Usually in March (date not announced yet)".

## Adding or fixing an event

1. Read the organizer's official page or notice.
2. Add or edit the event in `events.json`, and set `updated` at the top to today.
3. Run `npm run data`. It names the event and field of each problem.
4. Run `npm test`, then try the page with `npm run events`.

When an expected event's date is announced, change it to `confirmed` and keep its id.
Events drop off the page the day after they end, so there's no rush to remove them; take
them out the next time you update the list.

## events.json

The top level holds `name`, `version`, `updated` (a date), `license`, `about`, `format`
(a link to this page) and `events`, the list of events.

### An event

Every field must be there. Write `null` when there's nothing to say. The build refuses
fields it doesn't know, to catch misspellings.

| Field | What it holds |
| --- | --- |
| `id` | A unique kebab-case id that ends with the year the event happens, such as `dost-sei-info-session-cebu-2027`. Don't change it once published: links to the event use it. |
| `title` | The event's name, as the organizer writes it. |
| `kind` | One of the kinds above. |
| `scholarships` | The ids of the IskoMatch programs it helps with. |
| `organizer` | Who runs it. |
| `organizerType` | One of `national-government`, `local-government`, `private-foundation`, `company`, `school`, `foreign-government`, `international-org`. |
| `when` | When it happens. See below. |
| `mode` | `online`, `in-person` or `hybrid` (students choose either). |
| `place` | Where it happens. `null` for online events. See below. |
| `cost` | `"Free"`, the cost in words, or `null` when the source doesn't say. |
| `registration` | How to sign up, or `null` when there's no sign-up or no link. See below. |
| `summary` | One or two sentences: what happens and who it's for. |
| `officialUrl` | The organizer's page for the event, or for the program when the event has none of its own. |
| `sources` | Every web address the event's facts come from. |
| `lastChecked` | The date someone last compared the event with its sources, such as `2026-12-08`. |
| `verification` | Where the facts come from. See below. |
| `notes` | Anything else worth knowing, or `null`. |

### when

| Field | What it holds |
| --- | --- |
| `status` | `confirmed` when the organizer has announced the date, or `expected` when it hasn't yet. |
| `start` | The first day, such as `2027-01-16`. `null` for an expected event. |
| `end` | The last day of an event that runs over several days, or `null`. |
| `time` | The time in words, such as `"9:00 AM to 12:00 NN"`, or `null` when the source doesn't say. |
| `month` | The month it usually happens, 1 to 12. A confirmed event may give the month of `start`, or `null`. |
| `usually` | Expected events only: how you know, such as `"Held in March in 2025 and 2026"`. `null` for a confirmed event. |

### place

| Field | What it holds |
| --- | --- |
| `nationwide` | `true` for an event held in every region, such as an exam at testing centers across the country. |
| `province` | A province from `Taxonomy.PROVINCES` in [`site/js/taxonomy.js`](../site/js/taxonomy.js), or `Metro Manila`. `null` when `nationwide` is `true`. |
| `city` | The city or municipality, or `null`. |
| `venue` | The venue, or `null`. A nationwide event can say where in words, such as `"Testing centers in every region"`. |

### registration

| Field | What it holds |
| --- | --- |
| `url` | The sign-up page. |
| `closes` | The last day to sign up, or `null`. |
| `note` | Anything else about signing up, such as a slot limit, or `null`. |

### verification

| Value | Meaning | Effect on the page |
| --- | --- | --- |
| `official` | From the organizer's own page, notice or social media account. | None. |
| `news` | From news reports or school pages that quote the organizer. | A "From news reports" note. |
| `unofficial` | From another page, such as a post by a student group. | A note to check with the organizer. |

## How the page and the assistant use the list

- An event drops off after its last day, counted in Philippine time. Expected events never
  do: they're listed after the dated ones, in the order their months come next.
- Online events, and events held in every region, match any place a student asks about.
- Asking for online events also finds hybrid ones, and so does asking for in-person ones.
- The assistant gets at most 12 events per answer, and is told how many more fit.
