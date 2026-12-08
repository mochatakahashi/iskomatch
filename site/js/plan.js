// The application envelope: the programs a student keeps, the documents they need for all
// of them (each document once, with the programs that ask for it), the dates in order,
// and what to watch out for. Built from the data and the check results, with no AI.
import { Taxonomy } from "./taxonomy.js";

/**
 * Dates as the data writes them ("2027-01-31") and as people read them.
 */
export class Dates {
  static FORMAT = new Intl.DateTimeFormat("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });

  static MONTH = new Intl.DateTimeFormat("en-US", {month: "long", year: "numeric", timeZone: "UTC"});

  static SHORT_MONTH = new Intl.DateTimeFormat("en-US", {month: "short", timeZone: "UTC"});

  /**
   * :param value: Anything, such as a date read back from storage.
   * :return: True when it is a real date written like "2026-12-07".
   */
  static isDate(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
  }

  /**
   * Format a date for people.
   *
   * :param iso: A date such as "2027-01-31".
   * :return: The date with its weekday, such as "Sun, Jan 31, 2027".
   */
  static text(iso) {
    return Dates.FORMAT.format(new Date(`${iso}T00:00:00Z`));
  }

  /**
   * :param iso: A date such as "2027-09-17".
   * :return: Its month and year, such as "September 2027".
   */
  static month(iso) {
    return Dates.MONTH.format(new Date(`${iso}T00:00:00Z`));
  }

  /**
   * :param iso: A date such as "2027-09-17".
   * :return: Its month, short, such as "Sep".
   */
  static shortMonth(iso) {
    return Dates.SHORT_MONTH.format(new Date(`${iso}T00:00:00Z`));
  }

  /**
   * Move a date by whole years. February 29 becomes February 28 in other years.
   *
   * :param iso: A date such as "2026-09-17".
   * :param years: How many years to add.
   * :return: The date, such as "2027-09-17".
   */
  static addYears(iso, years) {
    const [year, month, day] = iso.split("-").map(Number);
    const date = new Date(Date.UTC(year + years, month - 1, day));
    if (date.getUTCMonth() !== month - 1) {
      date.setUTCDate(0);
    }
    return date.toISOString().slice(0, 10);
  }

  /**
   * Count the days from one date to another.
   *
   * :param from: The first date, such as today.
   * :param to: The second date.
   * :return: The number of days; negative when "to" is earlier.
   */
  static daysBetween(from, to) {
    return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
  }

  /**
   * Today as a date like "2026-12-07", in the visitor's own time zone.
   *
   * :param now: The current time.
   * :return: The date.
   */
  static isoDay(now) {
    const pad = (number) => String(number).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }
}

/**
 * Builds the envelope's checklist, dates and cautions.
 */
export class Plan {
  /**
   * A date this many days away or fewer counts as soon.
   */
  static SOON_DAYS = 30;

  /**
   * A tick or an envelope this many days old or more is about six months old: grades,
   * enrollment and income papers may need new copies.
   */
  static OLD_DAYS = 183;

  /**
   * The order of application states, most urgent first, for sorting results.
   */
  static STATE_ORDER = ["open", "upcoming", "rolling", "unknown", "closed"];

  /**
   * Work out where a program's application stands today. The data was written on one
   * day, so its dates decide over its status word.
   *
   * :param application: The record's application object.
   * :param today: Today's date, such as "2026-12-07".
   * :return: {state, text}. state is open, upcoming, rolling, unknown or closed.
   */
  static applicationState(application, today) {
    const opens = application.opens;
    const deadline = application.deadline;
    if (deadline && deadline < today) {
      return {state: "closed", text: `Last round closed ${Dates.text(deadline)}`};
    }
    if (opens && opens > today) {
      const text = deadline
        ? `Opens ${Dates.text(opens)}, closes ${Dates.text(deadline)}`
        : `Opens ${Dates.text(opens)}`;
      return {state: "upcoming", text: text};
    }
    if (opens && deadline) {
      return {state: "open", text: `Open now, until ${Dates.text(deadline)}`};
    }
    switch (application.status) {
      case "open":
        return {state: "open", text: deadline ? `Open now, until ${Dates.text(deadline)}` : "Open now"};
      case "rolling":
        return {state: "rolling", text: "Apply any time"};
      case "closed":
        return {state: "closed", text: "The last round has closed"};
      default:
        break;
    }
    // It opened, but with no deadline and no word that it's still open, don't promise it is.
    if (opens) {
      return {state: "unknown", text: `Opened ${Dates.text(opens)}, deadline not announced`};
    }
    if (application.status === "upcoming") {
      return {state: "upcoming", text: deadline ? `Opening soon, closes ${Dates.text(deadline)}` : "Opening soon, date not announced"};
    }
    return {state: "unknown", text: deadline ? `Deadline ${Dates.text(deadline)}` : "Dates not announced"};
  }

  /**
   * Build the plan for the programs in the envelope.
   *
   * :param ids: The program ids in the envelope, in the order they were added.
   * :param catalog: Map of id to scholarship record.
   * :param results: Map of id to check result. A program may have none, such as before
   *   the first check or when the student's study place hides it.
   * :param guide: The document guide's documents object.
   * :param today: Today's date, such as "2026-12-07".
   * :param ready: Map of the document ids the student ticked as ready to the date they
   *   ticked each, or null when that date is unknown.
   * :return: {programs, documents, dates, undated, cautions}. Each program lists the ids
   *   of its own documents; documents lists each one once. Cautions are
   *   {student, assistant} pairs; nothing else holds the student's private answers.
   */
  static build(ids, catalog, results, guide, today, ready = new Map()) {
    const programs = [];
    const needs = new Map();
    const dates = [];
    const undated = [];
    for (const id of ids) {
      const record = catalog.get(id);
      if (!record) {
        continue;
      }
      const result = results.get(id) || null;
      const application = Plan.applicationState(record.application, today);
      programs.push({
        id: id,
        name: record.name,
        group: result ? result.group : null,
        application: application,
        timing: record.application.timing,
        documentNotes: record.documentNotes || "",
        officialUrl: record.officialUrl,
        hasDocumentList: (record.documents || []).length > 0,
        documents: record.documents || [],
      });
      for (const documentId of record.documents || []) {
        if (!needs.has(documentId)) {
          needs.set(documentId, []);
        }
        needs.get(documentId).push(record.name);
      }
      let dated = false;
      for (const [kind, date] of [["opens", record.application.opens], ["deadline", record.application.deadline]]) {
        if (date) {
          dated = true;
          dates.push(Plan.dateEntry(kind, date, record.name, today));
        }
      }
      if (!dated) {
        undated.push({program: record.name, timing: record.application.timing});
      }
    }
    dates.sort((a, b) => a.date.localeCompare(b.date) || a.program.localeCompare(b.program));
    return {
      programs: programs,
      documents: Plan.documents(needs, guide, ready, today),
      dates: dates,
      undated: undated,
      cautions: Plan.cautions(ids, catalog, results),
    };
  }

  /**
   * Describe one date in the plan.
   *
   * :param kind: "opens" or "deadline".
   * :param date: The date.
   * :param program: The program's name.
   * :param today: Today's date.
   * :return: {date, text, kind, program, when}. when is passed, soon or later.
   */
  static dateEntry(kind, date, program, today) {
    const days = Dates.daysBetween(today, date);
    let when = "later";
    if (days < 0) {
      when = "passed";
    } else if (days <= Plan.SOON_DAYS) {
      when = "soon";
    }
    return {date: date, text: Dates.text(date), kind: kind, program: program, when: when};
  }

  /**
   * List each needed document once. Documents for every student come first, then those
   * only some groups need, such as a PWD ID. Within each part, those most programs ask
   * for come first, then the guide's order.
   *
   * The list never depends on the student's groups: the assistant reads it, and a missing
   * PWD ID would tell it that the student is not a PWD.
   *
   * :param needs: Map of document id to the names of the programs that ask for it.
   * :param guide: The document guide's documents object.
   * :param ready: Map of the document ids the student ticked as ready to the date they
   *   ticked each, or null when that date is unknown.
   * :param today: Today's date.
   * :return: The documents, each {id, name, onlyFor, where, tip, neededBy, ready,
   *     tickedOn, old}. onlyFor is a sentence such as "Only for 4Ps families." or "" for
   *     everyone. tickedOn is the tick's date or null; old is true when that is
   *     OLD_DAYS ago or more.
   */
  static documents(needs, guide, ready, today) {
    const order = Taxonomy.DOCUMENTS;
    const documents = [];
    for (const [id, neededBy] of needs) {
      const entry = guide[id] || {name: id, where: "", tip: ""};
      const group = Taxonomy.GROUPS.find((item) => item.id === entry.onlyFor);
      documents.push({
        id: id,
        name: entry.name,
        onlyFor: group ? `Only for ${group.short}.` : "",
        where: entry.where,
        tip: entry.tip || "",
        neededBy: neededBy,
        ready: ready.has(id),
        tickedOn: ready.get(id) || null,
        old: Boolean(ready.get(id)) && Dates.daysBetween(ready.get(id), today) >= Plan.OLD_DAYS,
      });
    }
    documents.sort((a, b) => Number(Boolean(a.onlyFor)) - Number(Boolean(b.onlyFor))
      || b.neededBy.length - a.neededBy.length
      || order.indexOf(a.id) - order.indexOf(b.id));
    return documents;
  }

  /**
   * List what to watch out for in the envelope.
   *
   * :param ids: The program ids in the envelope.
   * :param catalog: Map of id to scholarship record.
   * :param results: Map of id to check result.
   * :return: Cautions as {student, assistant} pairs.
   */
  static cautions(ids, catalog, results) {
    const cautions = [];
    const exclusive = [];
    for (const id of ids) {
      const record = catalog.get(id);
      if (!record) {
        continue;
      }
      const result = results.get(id);
      if ((record.rules || {}).otherScholarship === "not-allowed") {
        exclusive.push(record.name);
      }
      if (!result) {
        continue;
      }
      for (const warning of result.warnings) {
        cautions.push({
          student: `${record.name}: ${warning.student}`,
          assistant: `${record.name}: ${warning.assistant}`,
        });
      }
      if (result.group === "no") {
        cautions.push({
          student: `${record.name}: our check says it doesn't fit you now. ${result.headline.student}`,
          assistant: `${record.name}: the check says it doesn't fit the student now. ${result.headline.assistant}`,
        });
      }
    }
    if (exclusive.length >= 2) {
      const names = Taxonomy.listText(exclusive, "and");
      cautions.push({
        student: `${names} each say you can't hold another scholarship at the same time. If you get more than one, you may have to choose.`,
        assistant: `${names} each say a scholar can't hold another scholarship at the same time. If the student gets more than one, they may have to choose.`,
      });
    }
    return cautions;
  }
}
