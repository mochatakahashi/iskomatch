# IskoMatch data format

IskoMatch keeps its data in two JSON files, published as open data under the Apache 2.0
license:

- [`site/data/scholarships.json`](../site/data/scholarships.json): each program's
  eligibility rules, dates and documents.
- [`site/data/documents.json`](../site/data/documents.json): what each document is and
  where students usually get it.

The page doesn't read these files directly. `npm run data` checks both and writes
`site/js/scholarship-data.js`, which the page and the tests import. Never edit that file
by hand. `npm run check` fails when the data has a problem or the module is out of date.

## Adding or fixing a program

1. Read the program's official page, or its latest official notice.
2. Add or edit the record in `scholarships.json`. Copy the provider's own words for each
   rule into `ruleText`.
3. Run `npm run data`. It names the record and field of each problem.
4. Run `npm test`, then try the page with `npm run serve`.

Two rules keep the results honest:

- **When the source doesn't say, write `"unknown"`.** Use `"any"` or `"none"` only when
  the source says there is no such limit. An unknown rule sends the program to
  Silipin muna ("check the official page"), never to Pasado ka!
- **Say where the rules came from.** `verification` and `sourceNotes` tell students and
  maintainers how far to trust a record.

## scholarships.json

The top level holds `name`, `version`, `updated` (a date), `license`, `about`, `format`
(a link to this page) and `scholarships`, the list of records.

### A record

| Field | What it holds |
| --- | --- |
| `id` | A unique kebab-case id, such as `dost-sei-jlss`. Don't change it once published: students' envelopes refer to it. |
| `name` | The program's name, as the provider writes it. |
| `provider` | Who runs it. |
| `providerType` | One of `national-government`, `local-government`, `private-foundation`, `company`, `school`, `foreign-government`, `international-org`. |
| `kinds` | One or more of `academic`, `need-based`, `leadership`, `sports`, `arts`, `group-specific`, `short-term`. |
| `studyIn` | `philippines` or `abroad`. |
| `country` | The country of study, such as `Philippines` or `Japan`. |
| `summary` | One or two sentences: who it's for and what it gives. |
| `benefits` | What a scholar gets. Say so when amounts aren't published. |
| `officialUrl` | The provider's page for the program. |
| `sources` | Every web address the record's facts come from. |
| `sourceNotes` | Which facts came from where, and what the sources left out. |
| `lastChecked` | The date someone last compared the record with its sources, such as `2026-12-07`. More than a year later, the page marks the record "Checked over a year ago" and gives it Silipin muna at best. |
| `verification` | Where the rules come from. See below. |
| `application` | The application round. See below. |
| `rules` | The eligibility rules the page checks. See below. |
| `ruleText` | Optional. The provider's own wording, keyed by a rule name from the table below, such as `"grade": "GWA of 85% or equivalent..."`. The page shows it beside the rule, and lists it under "See its rules" when a student looks a program up before answering. |
| `otherRequirements` | Requirements the page can't check, as sentences: an exam, an interview, a parent's job. |
| `priorityGroups` | Groups the provider puts first but doesn't require, from the group ids below. |
| `documents` | The document ids from `documents.json` that the program asks for. Leave it empty when the source has no list. |
| `documentNotes` | The provider's own document details, such as which proof of income it accepts. |
| `notes` | Anything else worth knowing. |

### verification

| Value | Meaning | Effect on the page |
| --- | --- | --- |
| `official` | From the provider's own page or notice. | None. |
| `news` | From news reports or school pages that quote the provider. | A "From news reports" badge. |
| `unofficial` | From blogs, forums or other unofficial pages. | Silipin muna at best, with a note to check the official page. |
| `outdated` | From an earlier round; this year's rules aren't out. | Silipin muna at best, with a note that the rules may have changed. |

### application

| Field | What it holds |
| --- | --- |
| `status` | `open`, `upcoming`, `closed`, `rolling` (apply any time) or `unknown`, as of `lastChecked`. |
| `opens` | The date the round opens, or `null`. |
| `deadline` | The date the round closes, or `null`. |
| `timing` | The dates in words, with anything the dates can't say. |

The page works out the state from today's date, so the dates decide over `status`: a
passed deadline reads "Last round closed", and a future opening date reads "Opens …". A
round that opened without a known deadline is never called open unless `status` says so.

After a deadline passes, the page guesses that the next round closes a year later. A
student whose year level is in `yearLevels` now, but who will have moved up past them by
then, gets a warning that they'll likely miss it. Students count as moving up on August 1,
when most colleges start the school year. So keep the last deadline in the record until
the next round is announced.

### rules

Every record states each rule below except `schools`, which is optional. The build stops
when one is missing, because the page treats a missing rule as having no limit.

| Rule | Values |
| --- | --- |
| `citizenship` | `"any"`, `"unknown"` or `["filipino"]`. Dual citizens count as Filipino. |
| `yearLevels` | `"any"`, `"unknown"` or a list of the levels a student may be in when applying: `grade-12` (incoming freshmen), `1st`, `2nd`, `3rd`, `4th`, `5th`. |
| `schoolTypes` | `"any"`, `"unknown"` or a list of `public` and `private`. |
| `schools` | Optional. `"any"`, or `{"names": ["University of Santo Tomas", ...]}` for programs open only to partner schools. The page always asks the student to check the list. |
| `fields` | `"any"`, `"unknown"` or a list of course fields: `it-computing`, `engineering`, `natural-sciences-math`, `agriculture-fisheries-forestry`, `education`, `health-nursing`, `business-accountancy`, `arts-humanities-communication`, `social-sciences`, `maritime`, `architecture-design`, `other`. Put the exact course list in `ruleText.fields`. |
| `grade` | `"none"`, `"unknown"`, or the lowest grade allowed on the provider's own scale: `{"scale": "1to5", "max": 2.0}` (1.0 is highest), `{"scale": "percent", "min": 85}` or `{"scale": "4pt", "min": 3.0}`. |
| `incomeMaxAnnual` | `"none"`, `"unknown"` or the highest yearly family income in pesos, such as `350000`. Convert a monthly limit to a year. |
| `residence` | `"none"`, `"unknown"` or `{"regions": [...], "places": [...]}` with at least one entry. See below. |
| `maxAge` | `"none"`, `"unknown"` or the age limit in whole years. A student at exactly that age gets Silipin muna, since birth-date cutoffs differ. |
| `requiredGroups` | `"none"`, `"unknown"` or a list of groups; the student needs to be in at least one: `pwd`, `indigenous`, `4ps`, `solo-parent-child`, `ofw-dependent`, `farmer-fisher-dependent`. |
| `requiredStrengths` | `"none"` or a list of `academics`, `leadership`, `sports`, `arts`; the student needs at least one. |
| `otherScholarship` | `"allowed"`, `"not-allowed"` or `"unknown"`: whether a scholar may hold another scholarship. `"not-allowed"` warns students who already have one. |

**residence.** `regions` takes region ids: `NCR`, `CAR`, `I`, `II`, `III`, `IV-A`,
`MIMAROPA`, `V`, `VI`, `NIR`, `VII`, `VIII`, `IX`, `X`, `XI`, `XII`, `XIII`, `BARMM`.
`places` takes province, city or municipality names as people write them: `"Cebu"`,
`"Province of Iloilo"`, `"Quezon City"`. A province's name, with or without "Province of",
counts as the whole province, unless it has "City" in it; any other name counts as a city
or municipality. When a rule names cities, also give their region. A student from that
region who left out their city is asked for it, and students elsewhere are told the
program isn't for them. Without a region, every student who left out their city is asked
for it.

```json
"residence": {"regions": ["X"], "places": ["Cagayan de Oro"]}
```

### How a program gets its stamp

| Stamp | When |
| --- | --- |
| Pasado ka! | Every rule the page can check passes. |
| Kaya pa! | Exactly one rule is missed by a little, and nothing else fails: a grade just short (by up to 0.25 on the 1.0 to 5.0 and 4.0 scales, or 3 points in percent), a family income up to 10% over the limit, or a year level one year early. Its reason also says how many other rules still need checking on the official page. |
| Silipin muna | A rule is `"unknown"`, the program is limited to partner schools, a grade is too close to call between scales, the student is exactly at the age limit, the student left out an answer a rule needs, `verification` is `unofficial` or `outdated`, or `lastChecked` is more than a year ago. |
| Hindi pa ngayon | A rule leaves the student out, or two rules are missed by a little. |

## documents.json

The top level holds `name`, `version`, `updated`, `license`, `about` and `documents`, an
object keyed by document id:

```json
"pwd-id": {
  "name": "PWD ID",
  "onlyFor": "pwd",
  "where": "Your city or municipal Persons with Disability Affairs Office (PDAO) or social welfare office.",
  "tip": "Bring a medical certificate that states the disability."
}
```

| Field | What it holds |
| --- | --- |
| `name` | The document's common name. |
| `where` | Where students usually get it. |
| `tip` | Optional. One practical tip. |
| `onlyFor` | Optional. A group id from the `requiredGroups` list, for documents only that group needs. The checklist says "Only for …" and lists the document last. |

Every id must also be in `Taxonomy.DOCUMENTS` in
[`site/js/taxonomy.js`](../site/js/taxonomy.js), which sets the checklist order when
programs ask for documents equally often. The same file holds the other id lists on this
page; it is the source of truth when they differ.
