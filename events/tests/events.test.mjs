// Tests for IskoMatch Events' list: finding and describing events (js/events.js), the
// assistant's two reads (js/event-actions.js), and the data checker
// (tools/build-events.mjs). Run from the repository root with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { EventDates, Events } from "../site/js/events.js";
import { EventActions } from "../site/js/event-actions.js";
import { EventBuild, EventChecker } from "../../tools/build-events.mjs";
import { checkSchema, validateData } from "../site/runtime/actions.js";
import { FIXTURES, event } from "./fixtures.mjs";

const SCHOLARSHIPS = JSON.parse(await readFile(new URL("../../site/data/scholarships.json", import.meta.url), "utf8")).scholarships;
const PROGRAM_IDS = SCHOLARSHIPS.map((record) => record.id);
const HOME = "http://[::1]:8081/";


const DATA = {events: FIXTURES, ...EventBuild.lookups(FIXTURES, SCHOLARSHIPS), updated: "2026-12-08"};
const ids = (list) => list.map((item) => item.id);
const on = (today) => new Events(DATA, today);
const ANYWHERE = ["a-online-info-2027", "f-expected-march-2027", "e-exam-nationwide-2027"];

/**
 * :param events: Events to check, in order.
 * :return: The checker's problems, one line each.
 */
function problems(events) {
  const checker = new EventChecker(PROGRAM_IDS);
  const seen = new Set();
  events.forEach((item, index) => checker.checkEvent(item, index, seen));
  return checker.errors;
}

test("dates are checked, written out and counted in Philippine time", () => {
  assert.equal(EventDates.isDate("2027-02-28"), true);
  assert.equal(EventDates.isDate("2027-02-30"), false);
  assert.equal(EventDates.isDate("2027-2-28"), false);
  assert.equal(EventDates.text("2027-01-16"), "Sat, Jan 16, 2027");
  assert.equal(EventDates.monthEnd("2028-02-01"), "2028-02-29");
  assert.equal(EventDates.monthEnd("2027-12-01"), "2027-12-31");
  assert.equal(EventDates.today(Date.UTC(2026, 11, 7, 16, 0)), "2026-12-08");
  assert.equal(EventDates.today(Date.UTC(2026, 11, 7, 15, 59)), "2026-12-07");
});

test("events drop off after their last day, and dated events come first", () => {
  assert.deepEqual(ids(on("2026-12-08").list()), [
    "c-hybrid-review-2026", "b-cebu-workshop-2027", "a-online-info-2027",
    "f-expected-march-2027", "e-exam-nationwide-2027",
  ]);
  assert.ok(ids(on("2026-12-09").list()).includes("c-hybrid-review-2026"), "listed on its last day");
  assert.ok(!ids(on("2026-12-10").list()).includes("c-hybrid-review-2026"), "gone the day after");
});

test("an event whose date isn't announced comes back in its month each year", () => {
  const march = on("2026-12-08").get("f-expected-march-2027");
  assert.equal(on("2026-12-08").nextLikely(march), "2027-03-01");
  assert.deepEqual(on("2026-12-08").span(march), ["2027-03-01", "2027-03-31"]);
  assert.equal(on("2027-03-20").nextLikely(march), "2027-03-01");
  assert.equal(on("2027-04-01").nextLikely(march), "2028-03-01");
  assert.equal(on("2027-04-01").isOver(march), false);
});

test("asking for online or in-person events also finds events that offer both", () => {
  const events = on("2026-12-08");
  assert.deepEqual(ids(events.list({mode: "online"})), ["c-hybrid-review-2026", "a-online-info-2027", "f-expected-march-2027"]);
  assert.deepEqual(ids(events.list({mode: "in-person"})), ["c-hybrid-review-2026", "b-cebu-workshop-2027", "e-exam-nationwide-2027"]);
});

test("a program is found by its id, its name or its provider's words, plurals too", () => {
  const events = on("2026-12-08");
  assert.deepEqual(ids(events.list({program: "DOST-SEI scholarships"})), ["c-hybrid-review-2026", "a-online-info-2027", "e-exam-nationwide-2027"]);
  assert.deepEqual(ids(events.list({program: "CP-GIFTS"})), ["b-cebu-workshop-2027"]);
  assert.deepEqual(ids(events.list({program: "Japanese Government MEXT"})), ["f-expected-march-2027"]);
  assert.deepEqual(ids(events.list({programs: ["dost-sei-jlss"]})), ["e-exam-nationwide-2027"]);
  assert.equal(Events.matchesWords("sm", "Cosmos Hall"), false);
  assert.equal(Events.matchesWords("the scholarship program", "Anything at all"), true);
  assert.equal(Events.matchesWords("RA 10931", "Free Tuition under RA 10931"), true);
});

test("a place finds the events there, and online events and ones held in every region", () => {
  const events = on("2026-12-08");
  assert.deepEqual(ids(events.list({near: "Cebu City"})), ["b-cebu-workshop-2027", ...ANYWHERE]);
  assert.deepEqual(ids(events.list({near: "Region 7"})), ["b-cebu-workshop-2027", ...ANYWHERE]);
  assert.deepEqual(ids(events.list({near: "Central Visayas"})), ["b-cebu-workshop-2027", ...ANYWHERE]);
  assert.deepEqual(ids(events.list({near: "NCR"})), ["c-hybrid-review-2026", ...ANYWHERE]);
  assert.deepEqual(ids(events.list({near: "Davao"})), ANYWHERE);
  assert.deepEqual(ids(events.list({near: "Region 1"})), ANYWHERE, "Region 1 is not Region 10");
  assert.deepEqual(ids(events.list({region: "VII"})), ["b-cebu-workshop-2027", ...ANYWHERE]);
});

test("a city asked for with \"City\" finds the events there, and not ones elsewhere in a province of that name", () => {
  const inPerson = (id, place) => event(id, {mode: "in-person", place: {nationwide: false, venue: null, ...place}});
  const list = [
    inPerson("g-cdo-exam-2027", {province: "Misamis Oriental", city: "Cagayan de Oro"}),
    inPerson("h-lucena-workshop-2027", {province: "Quezon", city: "Lucena"}),
    inPerson("i-quezon-city-session-2027", {province: "Metro Manila", city: "Quezon City"}),
  ];
  const events = new Events({events: list, ...EventBuild.lookups(list, SCHOLARSHIPS), updated: "2026-12-08"}, "2026-12-08");
  assert.deepEqual(ids(events.list({near: "Cagayan de Oro City"})), ["g-cdo-exam-2027"]);
  assert.deepEqual(ids(events.list({near: "City of Cagayan de Oro"})), ["g-cdo-exam-2027"]);
  assert.deepEqual(ids(events.list({near: "Cagayan de Oro"})), ["g-cdo-exam-2027"]);
  assert.deepEqual(ids(events.list({near: "Quezon City"})), ["i-quezon-city-session-2027"], "Lucena is in Quezon province, not Quezon City");
  assert.deepEqual(ids(events.list({near: "Quezon"})), ["h-lucena-workshop-2027", "i-quezon-city-session-2027"]);
  assert.deepEqual(ids(events.list({near: "Lucena City"})), ["h-lucena-workshop-2027"]);
  assert.equal(Events.cityAsked("Davao City"), "davao");
  assert.equal(Events.cityAsked("City"), "");
  assert.equal(Events.cityAsked("Cebu"), "");
});

test("dates find the events on those days, and undated events by their month", () => {
  const events = on("2026-12-08");
  assert.deepEqual(ids(events.list({from: "2027-01-12", to: "2027-01-31"})), ["a-online-info-2027"]);
  assert.deepEqual(ids(events.list({from: "2027-01-11", to: "2027-01-11"})), ["b-cebu-workshop-2027"]);
  assert.deepEqual(ids(events.list({from: "2027-03-15", to: "2027-04-30"})), ["f-expected-march-2027"]);
  assert.deepEqual(ids(events.list({includeUndated: false})), ["c-hybrid-review-2026", "b-cebu-workshop-2027", "a-online-info-2027"]);
  assert.deepEqual(ids(events.list({kinds: ["exam-review", "exam-day"]})), ["c-hybrid-review-2026", "e-exam-nationwide-2027"]);
});

test("an answer lists at most a dozen events and says how many more fit", () => {
  const many = Array.from({length: 15}, (_, index) => event(`many-${index}-2027`));
  const found = new Events({...DATA, events: many}, "2026-12-08").find({}, HOME);
  assert.equal(found.today, "2026-12-08");
  assert.equal(found.total, 15);
  assert.equal(found.events.length, Events.MOST);
  assert.equal(found.more, 3);
});

test("a search that finds nothing also gives the closest events and the filters they were found without", () => {
  const find = (args) => EventActions.findEvents(on("2026-12-08"), HOME, "2026-12-08", args);
  const cebuOnline = find({program: "CP-GIFTS", mode: "online"});
  assert.equal(cebuOnline.total, 0);
  assert.deepEqual(cebuOnline.closest.leftOut, ["mode"]);
  assert.deepEqual(ids(cebuOnline.closest.events), ["b-cebu-workshop-2027"]);
  const mextExamsNearDavao = find({program: "MEXT", kinds: ["exam-day"], near: "Davao"});
  assert.deepEqual(mextExamsNearDavao.closest.leftOut, ["kinds"]);
  assert.deepEqual(ids(mextExamsNearDavao.closest.events), ["f-expected-march-2027"]);
  const datedInMay = find({from: "2027-05-01", to: "2027-05-31", includeUndated: false});
  assert.deepEqual(datedInMay.closest.leftOut, ["from", "to", "includeUndated"], "steps that leave out nothing asked are skipped");
  assert.equal(datedInMay.closest.total, 5);
  assert.equal(find({program: "DOST-SEI"}).closest, undefined, "only a search that finds nothing gets closest events");
});

test("each event reads plainly, with its links", () => {
  const events = on("2026-12-08");
  const online = events.brief(events.get("a-online-info-2027"), HOME);
  assert.equal(online.date, "Sat, Jan 16, 2027");
  assert.equal(online.kind, "Info session");
  assert.equal(online.howToJoin, "Online");
  assert.equal(online.place, "Online");
  assert.deepEqual(online.forPrograms, ["DOST-SEI Undergraduate Scholarship (Merit and RA 7687)"]);
  assert.equal(online.registrationUrl, "https://example.org/register");
  assert.equal(online.registrationCloses, "2027-01-14");
  assert.equal(online.link, "http://[::1]:8081/#event-a-online-info-2027");
  const cebu = events.brief(events.get("b-cebu-workshop-2027"), HOME);
  assert.equal(cebu.date, "Sun, Jan 10, 2027 to Mon, Jan 11, 2027");
  assert.equal(cebu.place, "Cebu Provincial Capitol, Cebu City, Cebu");
  assert.equal(cebu.howToJoin, "In person");
  assert.equal(cebu.cost, "Not stated");
  assert.equal(cebu.registrationUrl, null);
  assert.equal(events.brief(events.get("e-exam-nationwide-2027"), HOME).place, "In every region");
  assert.equal(events.brief(events.get("f-expected-march-2027"), HOME).date, "Usually in March (date not announced yet)");
});

test("one event in full, and a plain answer for an id that isn't there", () => {
  const events = on("2026-12-08");
  const full = events.detail("f-expected-march-2027", HOME);
  assert.equal(full.usually, "Held in March in 2026");
  assert.equal(full.over, false);
  assert.equal(full.verification, "official");
  assert.deepEqual(full.sources, ["https://example.org/source"]);
  assert.equal(events.detail("d-over-2026", HOME).over, true);
  const unknown = events.detail("no-such-event-2027", HOME);
  assert.equal(unknown.ok, false);
  assert.match(unknown.reason, /find_events/);
});

test("the assistant's two reads take valid input and read the list for today", async () => {
  const clock = () => Date.UTC(2026, 11, 8, 4, 0);
  const [find, get] = EventActions.definitions(HOME, clock, DATA);
  assert.deepEqual([find.name, get.name], ["find_events", "get_event"]);
  for (const definition of [find, get]) {
    assert.equal(definition.effect, "read");
    checkSchema(definition.inputSchema);
  }
  const all = await find.execute({mode: "any"});
  assert.equal(all.today, "2026-12-08");
  assert.equal(all.listUpdated, "2026-12-08");
  assert.equal(all.total, 5);
  assert.deepEqual(ids((await find.execute({mode: "online", includeUndated: false})).events), ["c-hybrid-review-2026", "a-online-info-2027"]);
  assert.throws(() => validateData(find.inputSchema, {from: "2027-13-01"}), /Invalid arguments\.from/);
  assert.throws(() => validateData(find.inputSchema, {mode: "anywhere"}), /Invalid arguments\.mode/);
  assert.equal((await get.execute({id: "a-online-info-2027"})).title, "DOST-SEI Scholarship Info Session");
  assert.equal((await get.execute({id: "no-such-event-2027"})).ok, false);
  assert.ok(Array.isArray(EventActions.DATA.events));
  assert.ok(EventDates.isDate(EventActions.DATA.updated));
});

test("the checker passes good events", () => {
  assert.deepEqual(problems(FIXTURES), []);
});

test("the checker names each problem", () => {
  const withoutNotes = event("x-2027");
  delete withoutNotes.notes;
  const confirmed = (fields) => ({status: "confirmed", start: "2027-01-16", end: null, time: null, month: null, usually: null, ...fields});
  const expected = (fields) => ({status: "expected", start: null, end: null, time: null, month: 3, usually: "Every March", ...fields});
  const cases = [
    [event("x-2027", {scholarships: ["dost-sei"]}), /not an id in site\/data\/scholarships\.json/],
    [event("x-2027", {scholarships: []}), /at least one IskoMatch program/],
    [event("x-2027", {venue: "Hall"}), /unknown field venue/],
    [withoutNotes, /missing notes/],
    [event("x-2027", {kind: "seminar"}), /kind is "seminar"/],
    [event("x-2027", {verification: "outdated"}), /verification is "outdated"/],
    [event("X 2027"), /id must be/],
    [event("x-event"), /id must be/],
    [event("x-2026"), /must end with -2027/],
    [event("x-2027", {when: confirmed({start: null})}), /needs when\.start/],
    [event("x-2027", {when: confirmed({end: "2027-01-15"})}), /end is before/],
    [event("x-2027", {when: confirmed({month: 2})}), /month of when\.start/],
    [event("x-2027", {when: confirmed({usually: "Every January"})}), /only for expected events/],
    [event("x-2027", {when: expected({start: "2027-03-01"})}), /no date yet/],
    [event("x-2027", {when: expected({month: 13})}), /needs when\.month/],
    [event("x-2027", {when: expected({usually: null})}), /usually must be non-empty/],
    [event("x-2027", {place: {nationwide: false, province: "Cebu", city: null, venue: null}}), /online event has no place/],
    [event("x-2027", {mode: "in-person"}), /needs a place/],
    [event("x-2027", {mode: "in-person", place: {nationwide: false, province: "Cebu City", city: null, venue: null}}), /place\.province is "Cebu City"/],
    [event("x-2027", {mode: "hybrid", place: {nationwide: true, province: "Cebu", city: null, venue: null}}), /every region has place\.province null/],
    [event("x-2027", {registration: {url: "not a link", closes: null, note: null}}), /registration\.url/],
    [event("x-2027", {officialUrl: "javascript:alert(1)"}), /officialUrl/],
    [event("x-2027", {sources: []}), /sources must list/],
    [event("x-2027", {lastChecked: "Dec 8"}), /lastChecked/],
    [event("x-2027", {cost: ""}), /cost must be non-empty text or null/],
  ];
  for (const [item, pattern] of cases) {
    assert.match(problems([item]).join("\n"), pattern, JSON.stringify(item));
  }
  assert.match(problems([event("x-2027"), event("x-2027")]).join("\n"), /used twice/);
});

test("the checker checks the top of the file", () => {
  const checker = new EventChecker(PROGRAM_IDS);
  checker.checkTop({name: "IskoMatch Events", version: 0, updated: "today", license: "Apache-2.0", about: "x", format: "y", events: {}, extra: 1});
  const text = checker.errors.join("\n");
  assert.match(text, /unknown field extra/);
  assert.match(text, /version must be/);
  assert.match(text, /updated must be/);
  assert.match(text, /events must be a list/);
});

test("the published list checks out, and its module is up to date", async () => {
  const data = JSON.parse(await readFile(new URL("../site/data/events.json", import.meta.url), "utf8"));
  const checker = new EventChecker(PROGRAM_IDS);
  checker.checkTop(data);
  const seen = new Set();
  data.events.forEach((item, index) => checker.checkEvent(item, index, seen));
  assert.deepEqual(checker.errors, []);
  const module = await readFile(new URL("../site/js/event-data.js", import.meta.url), "utf8");
  assert.equal(module, EventBuild.moduleText(data, SCHOLARSHIPS), "Run: node tools/build-events.mjs");
});
