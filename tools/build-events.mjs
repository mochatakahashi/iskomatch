// Checks IskoMatch Events' list, then writes the module its page loads.
//
// Usage (from the repository root):
//   node tools/build-events.mjs          check the list and write events/site/js/event-data.js
//   node tools/build-events.mjs --check  check the list and that the module is up to date
//
// events/site/data/events.json is the source of truth, published as open data. Each event
// names the IskoMatch programs it is for, so this checks those ids against
// site/data/scholarships.json and copies in the programs' names. See docs/events-format.md.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { Taxonomy } from "../site/js/taxonomy.js";
import { EventDates, Events } from "../events/site/js/events.js";

const ROOT = new URL("../", import.meta.url);
const EVENTS = new URL("events/site/data/events.json", ROOT);
const SCHOLARSHIPS = new URL("site/data/scholarships.json", ROOT);
const MODULE = new URL("events/site/js/event-data.js", ROOT);

/**
 * Collects problems in the event list, one line each.
 */
export class EventChecker {
  static TOP_KEYS = ["name", "version", "updated", "license", "about", "format", "events"];

  static EVENT_KEYS = [
    "id", "title", "kind", "scholarships", "organizer", "organizerType", "when", "mode", "place",
    "cost", "registration", "summary", "officialUrl", "sources", "lastChecked", "verification", "notes",
  ];

  static WHEN_KEYS = ["status", "start", "end", "time", "month", "usually"];

  static PLACE_KEYS = ["nationwide", "province", "city", "venue"];

  static REGISTRATION_KEYS = ["url", "closes", "note"];

  static VERIFICATION = ["official", "news", "unofficial"];

  /**
   * :param programIds: The ids in site/data/scholarships.json.
   */
  constructor(programIds) {
    this.programIds = programIds;
    this.errors = [];
  }

  error(where, message) {
    this.errors.push(`${where}: ${message}`);
  }

  isUrl(value) {
    try {
      return ["https:", "http:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }

  text(where, record, key) {
    if (typeof record[key] !== "string" || !record[key].trim()) {
      this.error(where, `${key} must be non-empty text`);
    }
  }

  textOrNull(where, record, key) {
    if (record[key] !== null && (typeof record[key] !== "string" || !record[key].trim())) {
      this.error(where, `${key} must be non-empty text or null`);
    }
  }

  dateOrNull(where, record, key) {
    if (record[key] !== null && !EventDates.isDate(record[key])) {
      this.error(where, `${key} must be a date such as 2027-01-16, or null`);
    }
  }

  oneOf(where, key, value, allowed) {
    if (!allowed.includes(value)) {
      this.error(where, `${key} is ${JSON.stringify(value)}; use one of ${allowed.join(", ")}`);
    }
  }

  /**
   * Report keys that the format doesn't have, such as a misspelled one, and missing ones.
   */
  keys(where, record, allowed) {
    for (const key of Object.keys(record)) {
      if (!allowed.includes(key)) {
        this.error(where, `unknown field ${key}; the fields are ${allowed.join(", ")}`);
      }
    }
    for (const key of allowed) {
      if (!(key in record)) {
        this.error(where, `missing ${key} (write null when there is nothing to say)`);
      }
    }
  }

  isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  checkTop(data) {
    if (!this.isObject(data)) {
      this.error("events.json", "must be an object");
      return;
    }
    this.keys("events.json", data, EventChecker.TOP_KEYS);
    for (const key of ["name", "license", "about", "format"]) {
      this.text("events.json", data, key);
    }
    if (!Number.isInteger(data.version) || data.version < 1) {
      this.error("events.json", "version must be a whole number from 1");
    }
    if (!EventDates.isDate(data.updated)) {
      this.error("events.json", "updated must be a date such as 2026-12-08");
    }
    if (!Array.isArray(data.events)) {
      this.error("events.json", "events must be a list");
    }
  }

  checkEvent(event, index, seen) {
    const where = `event ${typeof event?.id === "string" ? event.id : `#${index + 1}`}`;
    if (!this.isObject(event)) {
      this.error(where, "must be an object");
      return;
    }
    this.keys(where, event, EventChecker.EVENT_KEYS);
    if (typeof event.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*-\d{4}$/.test(event.id)) {
      this.error(where, "id must be lower-case words and digits joined by hyphens, ending with the year the event happens, such as -2027");
    } else if (seen.has(event.id)) {
      this.error(where, "id is used twice");
    } else if (event.when?.status === "confirmed" && EventDates.isDate(event.when.start) && !event.id.endsWith(`-${event.when.start.slice(0, 4)}`)) {
      this.error(where, `id must end with -${event.when.start.slice(0, 4)}, the year the event starts`);
    }
    seen.add(event.id);
    for (const key of ["title", "organizer", "summary"]) {
      this.text(where, event, key);
    }
    this.oneOf(where, "kind", event.kind, Taxonomy.ids(Events.KINDS));
    this.oneOf(where, "organizerType", event.organizerType, Taxonomy.ids(Taxonomy.PROVIDER_TYPES));
    this.oneOf(where, "mode", event.mode, Taxonomy.ids(Events.MODES));
    this.oneOf(where, "verification", event.verification, EventChecker.VERIFICATION);
    this.textOrNull(where, event, "cost");
    this.textOrNull(where, event, "notes");
    if (!Array.isArray(event.scholarships) || event.scholarships.length === 0) {
      this.error(where, "scholarships must list at least one IskoMatch program id");
    } else {
      for (const id of event.scholarships) {
        if (!this.programIds.includes(id)) {
          this.error(where, `scholarships has ${JSON.stringify(id)}, which is not an id in site/data/scholarships.json`);
        }
      }
      if (new Set(event.scholarships).size !== event.scholarships.length) {
        this.error(where, "scholarships lists a program twice");
      }
    }
    if (!this.isUrl(event.officialUrl)) {
      this.error(where, "officialUrl must be a web address");
    }
    if (!Array.isArray(event.sources) || event.sources.length === 0 || !event.sources.every((url) => this.isUrl(url))) {
      this.error(where, "sources must list at least one web address, and only web addresses");
    }
    if (!EventDates.isDate(event.lastChecked)) {
      this.error(where, "lastChecked must be a date such as 2026-12-08");
    }
    this.checkWhen(where, event.when);
    this.checkPlace(where, event.mode, event.place);
    this.checkRegistration(where, event.registration);
  }

  checkWhen(where, when) {
    if (!this.isObject(when)) {
      this.error(where, "when must be an object");
      return;
    }
    this.keys(`${where} when`, when, EventChecker.WHEN_KEYS);
    this.oneOf(where, "when.status", when.status, ["confirmed", "expected"]);
    this.textOrNull(`${where} when`, when, "time");
    if (when.status === "confirmed") {
      if (!EventDates.isDate(when.start)) {
        this.error(where, "a confirmed event needs when.start, a date such as 2027-01-16");
        return;
      }
      this.dateOrNull(`${where} when`, when, "end");
      if (EventDates.isDate(when.end) && when.end < when.start) {
        this.error(where, "when.end is before when.start");
      }
      if (when.month !== null && when.month !== EventDates.month(when.start)) {
        this.error(where, "when.month must be the month of when.start, or null");
      }
      if (when.usually !== null) {
        this.error(where, "when.usually is only for expected events; write null");
      }
    } else if (when.status === "expected") {
      if (when.start !== null || when.end !== null) {
        this.error(where, "an expected event has no date yet: when.start and when.end must be null");
      }
      if (!Number.isInteger(when.month) || when.month < 1 || when.month > 12) {
        this.error(where, "an expected event needs when.month, 1 to 12");
      }
      this.text(`${where} when`, when, "usually");
    }
  }

  checkPlace(where, mode, place) {
    if (mode === "online") {
      if (place !== null) {
        this.error(where, "an online event has no place: write null");
      }
      return;
    }
    if (!this.isObject(place)) {
      this.error(where, "an in-person or hybrid event needs a place");
      return;
    }
    this.keys(`${where} place`, place, EventChecker.PLACE_KEYS);
    if (typeof place.nationwide !== "boolean") {
      this.error(where, "place.nationwide must be true or false");
    }
    if (place.nationwide && place.province !== null) {
      this.error(where, "an event held in every region has place.province null");
    }
    if (!place.nationwide && !Taxonomy.ids(Taxonomy.PROVINCES).includes(place.province)) {
      this.error(where, `place.province is ${JSON.stringify(place.province)}; use a province from Taxonomy.PROVINCES in site/js/taxonomy.js, or Metro Manila`);
    }
    this.textOrNull(`${where} place`, place, "city");
    this.textOrNull(`${where} place`, place, "venue");
  }

  checkRegistration(where, registration) {
    if (registration === null) {
      return;
    }
    if (!this.isObject(registration)) {
      this.error(where, "registration must be an object or null");
      return;
    }
    this.keys(`${where} registration`, registration, EventChecker.REGISTRATION_KEYS);
    if (!this.isUrl(registration.url)) {
      this.error(where, "registration.url must be a web address");
    }
    this.dateOrNull(`${where} registration`, registration, "closes");
    this.textOrNull(`${where} registration`, registration, "note");
  }
}

/**
 * Read, check and write the event module.
 */
export class EventBuild {
  static async run(argv) {
    const checkOnly = argv.includes("--check");
    const data = JSON.parse(await readFile(EVENTS, "utf8"));
    const scholarships = JSON.parse(await readFile(SCHOLARSHIPS, "utf8")).scholarships;
    const checker = new EventChecker(scholarships.map((record) => record.id));
    checker.checkTop(data);
    const seen = new Set();
    (Array.isArray(data.events) ? data.events : []).forEach((event, index) => checker.checkEvent(event, index, seen));
    if (checker.errors.length) {
      for (const line of checker.errors) {
        console.error(`ERROR: ${line}`);
      }
      process.exitCode = 1;
      return;
    }
    const module = EventBuild.moduleText(data, scholarships);
    let current = "";
    try {
      current = await readFile(MODULE, "utf8");
    } catch {
      current = "";
    }
    if (checkOnly) {
      if (current !== module) {
        console.error("ERROR: events/site/js/event-data.js is out of date. Run: node tools/build-events.mjs");
        process.exitCode = 1;
        return;
      }
      console.log(`OK: ${data.events.length} events check out, and events/site/js/event-data.js is up to date.`);
      return;
    }
    if (current !== module) {
      await writeFile(MODULE, module);
    }
    console.log(`OK: ${data.events.length} events checked. Wrote events/site/js/event-data.js.`);
  }

  /**
   * The module the page imports: the list, the programs it names, the regions of the
   * provinces it names, and every region, for the page's region filter.
   *
   * :param data: events.json.
   * :param scholarships: The records in site/data/scholarships.json.
   * :return: The module's text.
   */
  static moduleText(data, scholarships) {
    const {programs, places} = EventBuild.lookups(data.events, scholarships);
    return "// Generated by tools/build-events.mjs from events/site/data/events.json, with the names of\n"
      + "// its programs from site/data/scholarships.json. Do not edit: change the JSON and run the build.\n"
      + `export const EVENT_DATA = ${JSON.stringify(data, null, 2)};\n\n`
      + `export const PROGRAMS = ${JSON.stringify(programs, null, 2)};\n\n`
      + `export const PLACES = ${JSON.stringify(places, null, 2)};\n`;
  }

  /**
   * What the page needs to describe the events: the programs they name, the regions of
   * the provinces they name, and every region.
   *
   * :param events: The events.
   * :param scholarships: The records in site/data/scholarships.json.
   * :return: {programs, places: {provinces, regions}}.
   */
  static lookups(events, scholarships) {
    const named = new Set(events.flatMap((event) => event.scholarships));
    const programs = Object.fromEntries(scholarships
      .filter((record) => named.has(record.id))
      .map((record) => [record.id, {name: record.name, provider: record.provider, officialUrl: record.officialUrl}]));
    const provinces = {};
    for (const event of events) {
      const province = event.place?.province;
      if (province) {
        provinces[province] = Taxonomy.PROVINCES.find((entry) => entry.id === province).region;
      }
    }
    const regions = Object.fromEntries(Taxonomy.REGIONS.map((region) => [region.id, region.label]));
    return {programs, places: {provinces, regions}};
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await EventBuild.run(process.argv.slice(2));
}
