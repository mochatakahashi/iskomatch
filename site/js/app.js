// The IskoMatch page. It reads the student's answers, runs the eligibility check, shows
// the four result groups, narrows them with the search box and keeps the application
// envelope.
//
// The page's own buttons and the assistant's actions (site-actions.js) call the same
// operations, so both follow one set of rules. An operation that refuses its input
// returns {ok: false, reason, field} and changes nothing. Operations never move focus:
// the page's own handlers do that.
//
// Nothing here sends anything anywhere. The envelope and the ticked documents are kept
// in this browser's storage; the answers are not kept at all. Report a mistake only opens
// a new GitHub issue with the report filled in, and the student sends it there.
import { AssistantPanel } from "./assistant-panel.js";
import { AssistantView } from "./assistant-view.js";
import { Eligibility, Places } from "./eligibility.js";
import { Grades } from "./grades.js";
import { Dates, Plan } from "./plan.js";
import { DOCUMENT_GUIDE, SCHOLARSHIP_DATA } from "./scholarship-data.js";
import { Taxonomy } from "./taxonomy.js";

/**
 * The current time. Tests replace Clock.now to pin today's date.
 */
export class Clock {
  static now() {
    return new Date();
  }
}

/**
 * The envelope and the ticked documents, kept in this browser between visits, with the
 * dates the envelope was started and last changed and the date of each tick.
 */
export class Storage {
  static KEY = "iskomatch.v1";

  /**
   * :return: The saved {envelope, ready, started, changed}, or {} when nothing is saved
   *   or storage is off. Older visits saved ready as a list of ids, without dates.
   */
  static read() {
    try {
      const text = globalThis.localStorage ? globalThis.localStorage.getItem(Storage.KEY) : null;
      return text ? JSON.parse(text) : {};
    } catch {
      return {};
    }
  }

  /**
   * :param data: The {envelope, ready, started, changed} to save.
   */
  static write(data) {
    try {
      if (globalThis.localStorage) {
        globalThis.localStorage.setItem(Storage.KEY, JSON.stringify(data));
      }
    } catch {
      // Private browsing can refuse storage. The page still works for this visit.
    }
  }
}

/**
 * The search box and filters above the matches. They only choose which programs the page
 * shows: the check, the stamps and what the assistant reads stay the same.
 */
export class ProgramSearch {
  /**
   * The choices of the "When" filter, with the application states each one keeps.
   */
  static WHEN = [
    {id: "any", label: "Any time", states: null},
    {id: "open-soon", label: "Open or opening soon", states: ["open", "upcoming", "rolling"]},
  ];

  /**
   * Split text into plain words: lower case, without accents or punctuation.
   *
   * :param text: The text.
   * :return: The words.
   */
  static words(text) {
    return String(text || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  }

  /**
   * The words a search looks in: the program's name, provider, country and summary.
   *
   * :param record: The scholarship record.
   * :return: The words.
   */
  static haystack(record) {
    return ProgramSearch.words([record.name, record.provider, record.country, record.summary].join(" "));
  }

  /**
   * :param search: The {words, when, provider} from IskoPage.readSearch().
   * :return: True when the search leaves out any program.
   */
  static active(search) {
    return search.words.length > 0 || search.when !== "any" || search.provider !== "any";
  }

  /**
   * Whether a program passes the search. Each word typed must begin a word of the
   * program's name, provider, country or summary, so "dost" finds DOST-SEI and "jap"
   * finds Japan.
   *
   * :param record: The scholarship record.
   * :param search: The {words, when, provider}.
   * :param today: Today's date, such as "2026-12-07".
   * :param haystack: The record's words, from haystack().
   * :return: True when the page should show the program.
   */
  static matches(record, search, today, haystack = ProgramSearch.haystack(record)) {
    if (!search.words.every((word) => haystack.some((item) => item.startsWith(word)))) {
      return false;
    }
    const when = ProgramSearch.WHEN.find((choice) => choice.id === search.when);
    if (when && when.states && !when.states.includes(Plan.applicationState(record.application, today).state)) {
      return false;
    }
    const giver = Taxonomy.PROVIDER_GROUPS.find((choice) => choice.id === search.provider);
    return !giver || giver.types.includes(record.providerType);
  }

  /**
   * :param record: The scholarship record.
   * :param search: The {words, when, provider}.
   * :return: True when a word was typed and every word typed begins a word of the
   *   program's name.
   */
  static inName(record, search) {
    const name = ProgramSearch.words(record.name);
    return search.words.length > 0 && search.words.every((word) => name.some((item) => item.startsWith(word)));
  }
}

/**
 * A student's report of a mistake in one program's data. The page sends nothing: its
 * Continue on GitHub link opens a new issue on the site's public repository with the
 * report filled in, and the student sends it there. The site's owner checks each report
 * against its link before changing the data.
 */
export class MistakeReport {
  /**
   * The page that starts a new issue on the site's repository.
   */
  static ISSUES_URL = "https://github.com/mochatakahashi/iskomatch/issues/new";

  /**
   * What the student can say is wrong, in the form's order.
   */
  static PROBLEMS = [
    {id: "dates", label: "Dates or deadline"},
    {id: "who", label: "Who can apply"},
    {id: "benefits", label: "What you get"},
    {id: "documents", label: "Documents"},
    {id: "link", label: "The official link"},
    {id: "ended", label: "It ended or changed"},
    {id: "other", label: "Something else"},
  ];

  /**
   * The longest correction and link the form takes, so the issue's address stays short.
   */
  static MAX_CORRECTION = 600;

  static MAX_LINK = 500;

  /**
   * :return: A report with nothing filled in, closed.
   */
  static empty() {
    return {problem: MistakeReport.PROBLEMS[0].id, correction: "", link: "", open: false};
  }

  /**
   * :param id: A problem id.
   * :return: Its label, or "" when it is not one of PROBLEMS.
   */
  static label(id) {
    const problem = MistakeReport.PROBLEMS.find((item) => item.id === id);
    return problem ? problem.label : "";
  }

  /**
   * :param text: What the student pasted.
   * :return: True when it is an http or https address.
   */
  static isWebLink(text) {
    try {
      const url = new URL(text);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }

  /**
   * Check that a report can go to GitHub: a problem from the list, what it should say, and
   * the web address where the student saw it.
   *
   * :param report: The {problem, correction, link}.
   * :return: null when it is complete, or the first {reason, field} to fix.
   */
  static problem(report) {
    const correction = report.correction.trim();
    const link = report.link.trim();
    if (!MistakeReport.label(report.problem)) {
      return {reason: "Choose what's wrong.", field: "problem"};
    }
    if (!correction) {
      return {reason: "Write what it should say.", field: "correction"};
    }
    if (correction.length > MistakeReport.MAX_CORRECTION) {
      return {reason: `Keep it to ${MistakeReport.MAX_CORRECTION} characters or fewer.`, field: "correction"};
    }
    if (!link) {
      return {reason: "Paste the link where you saw it.", field: "link"};
    }
    if (link.length > MistakeReport.MAX_LINK || !MistakeReport.isWebLink(link)) {
      return {reason: "Paste a web address that starts with https://.", field: "link"};
    }
    return null;
  }

  /**
   * What IskoMatch shows now for the part of a program the report is about.
   *
   * :param record: The scholarship record.
   * :param problem: The problem id.
   * :param documentName: Gives a document's name from its id.
   * :return: The text.
   */
  static current(record, problem, documentName) {
    const documents = (record.documents || []).map(documentName).join(", ");
    return {
      dates: record.application.timing,
      ended: record.application.timing,
      who: record.summary,
      benefits: record.benefits,
      documents: documents || record.documentNotes || "No document list.",
      link: record.officialUrl,
    }[problem] || record.summary;
  }

  /**
   * The address of a new GitHub issue with the report filled in. It holds the program and
   * what the student wrote, never their answers.
   *
   * :param record: The scholarship record.
   * :param report: The {problem, correction, link}.
   * :param documentName: Gives a document's name from its id.
   * :return: The address.
   */
  static issueUrl(record, report, documentName) {
    const label = MistakeReport.label(report.problem) || MistakeReport.label("other");
    const title = `Mistake in ${record.name}: ${label.toLowerCase()}`;
    const body = [
      `**Program:** ${record.name} (\`${record.id}\`)`,
      `**What's wrong:** ${label}`,
      `**It should say:** ${report.correction.trim()}`,
      `**Seen at:** ${report.link.trim()}`,
      "",
      `**IskoMatch says now:** ${MistakeReport.current(record, report.problem, documentName)}`,
      `**Last checked:** ${Dates.text(record.lastChecked)}`,
      "",
      "Sent with Report a mistake on IskoMatch.",
    ].join("\n");
    return `${MistakeReport.ISSUES_URL}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }
}

/**
 * Holds the one page object, which site-actions.js and site.js import.
 */
export class App {
  static page = null;
}

/**
 * The page: its form, its results and its envelope.
 */
export class IskoPage {
  /**
   * The answers of "Try a sample student".
   */
  static SAMPLE = {
    yearLevel: "2nd",
    schoolType: "public",
    field: "it-computing",
    course: "BS Information Technology",
    gradeScale: "1to5",
    grade: 1.75,
    incomeAnnual: 250000,
    province: "Metro Manila",
    city: "Quezon City",
    studyIn: "philippines",
    citizenship: "filipino",
    age: 19,
    groups: [],
    strengths: ["academics"],
    hasScholarship: false,
  };

  /**
   * The answers the assistant may change. The student enters grade, family income, age,
   * city and groups in the form themselves.
   */
  static SEARCH_KEYS = [
    "yearLevel", "schoolType", "field", "course", "province", "studyIn", "citizenship",
    "strengths", "hasScholarship",
  ];

  /**
   * The form's controls that can show a message, by the profile key they hold.
   */
  static CONTROLS = {
    yearLevel: "year-level",
    field: "field",
    course: "course",
    gradeScale: "grade-scale",
    grade: "grade",
    incomeAnnual: "income",
    province: "province",
    city: "city",
    citizenship: "citizenship",
    age: "age",
  };

  static MAX_INCOME = 100000000;

  /**
   * The parts of the page the tab bar links to, by element id. Its Ask tab opens the
   * assistant's panel instead.
   */
  static SECTIONS = ["finder", "matches", "envelope"];

  /**
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.titleBeforePrint = "";
    this.records = SCHOLARSHIP_DATA.scholarships;
    this.catalog = new Map(this.records.map((record) => [record.id, record]));
    this.names = new Map(this.records.map((record) => [record.id, record.name]));
    this.haystacks = new Map(this.records.map((record) => [record.id, ProgramSearch.haystack(record)]));
    this.results = new Map();
    this.hidden = 0;
    this.checked = false;
    this.profile = null;
    this.changes = [];
    this.entryButtons = new Map();
    // Each program's Report a mistake form as typed so far, kept when the cards are drawn
    // again, and the form's elements on the page now.
    this.reports = new Map();
    this.reportForms = new Map();
    // The documents in the envelope, each once, for its ring.
    this.envelopeDocuments = [];
    // The envelope's tick boxes by document id: a paper that several programs need shows
    // under each of them. And each program's count line and document ids.
    this.documentBoxes = new Map();
    this.programParts = new Map();
    // The program whose papers are open: its id, null once the student closed it, or
    // undefined before they chose, when a lone program opens by itself.
    this.openProgram = undefined;
    const saved = Storage.read();
    this.envelope = (Array.isArray(saved.envelope) ? saved.envelope : []).filter((id) => this.catalog.has(id));
    this.ready = IskoPage.readTicks(saved.ready);
    // When the envelope got its first program, and when the student last changed it.
    // savedChange stays as it was when the page loaded, so a student back after months
    // keeps seeing the reminder for this whole visit.
    this.started = this.envelope.length && Dates.isDate(saved.started) ? saved.started : null;
    this.changed = Dates.isDate(saved.changed) ? saved.changed : null;
    this.savedChange = this.changed;
  }

  /**
   * Read the saved ticks.
   *
   * :param saved: {document id: date ticked}, or a list of ids from before tick dates
   *   were kept.
   * :return: Map of document id to the date it was ticked, or null when unknown.
   */
  static readTicks(saved) {
    const ticks = new Map();
    let entries = [];
    if (Array.isArray(saved)) {
      entries = saved.map((id) => [id, null]);
    } else if (saved && typeof saved === "object") {
      entries = Object.entries(saved);
    }
    for (const [id, date] of entries) {
      if (Object.hasOwn(DOCUMENT_GUIDE.documents, id)) {
        ticks.set(id, Dates.isDate(date) ? date : null);
      }
    }
    return ticks;
  }

  /**
   * Return a page element by id.
   *
   * :param id: The id.
   * :return: The element.
   */
  el(id) {
    return this.doc.getElementById(id);
  }

  /**
   * Fill the form's lists, connect the buttons and show the saved envelope.
   */
  start() {
    this.fillOptions();
    this.el("profile-form").addEventListener("submit", this.onSubmit.bind(this));
    this.el("profile-form").addEventListener("change", this.onChange.bind(this));
    this.el("sample-student").addEventListener("click", this.onSample.bind(this));
    // Browsers don't let a page pick the printer, so Save as PDF opens the same print
    // window, and the line under the buttons says to choose Save as PDF there.
    this.el("print-envelope").addEventListener("click", IskoPage.onPrint);
    this.el("save-envelope").addEventListener("click", IskoPage.onPrint);
    if (typeof globalThis.addEventListener === "function") {
      globalThis.addEventListener("beforeprint", this.onBeforePrint.bind(this));
      globalThis.addEventListener("afterprint", this.onAfterPrint.bind(this));
    }
    this.el("filter-text").addEventListener("input", this.onSearch.bind(this));
    this.el("filter-text").addEventListener("keydown", this.onSearchKey.bind(this));
    this.el("filter-when").addEventListener("change", this.onSearch.bind(this));
    this.el("filter-provider").addEventListener("change", this.onSearch.bind(this));
    this.el("filter-clear").addEventListener("click", this.onClearSearch.bind(this));
    this.el("tile-no").addEventListener("click", this.onTileNo.bind(this));
    this.el("catalog-count").textContent = String(this.records.length);
    this.el("data-updated").textContent = Dates.text(SCHOLARSHIP_DATA.updated);
    this.renderEnvelope();
    // A browser can bring back what was typed in the search box when the page reloads.
    this.renderSearch();
    this.watchSections();
    this.panel = new AssistantPanel(this.doc);
    this.panel.start();
  }

  /**
   * Light up the tab of the part of the page the student is reading. Only browsers can
   * tell, so elsewhere no tab lights up.
   */
  watchSections() {
    if (typeof globalThis.IntersectionObserver !== "function") {
      return;
    }
    const tabs = new Map(IskoPage.SECTIONS.map((id) => [id, this.el(`tab-${id}`)]));
    const observer = new globalThis.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          continue;
        }
        for (const [id, tab] of tabs) {
          if (id === entry.target.id) {
            tab.setAttribute("aria-current", "location");
          } else {
            tab.removeAttribute("aria-current");
          }
        }
      }
    }, {rootMargin: "-45% 0px -50% 0px"});
    for (const id of IskoPage.SECTIONS) {
      observer.observe(this.el(id));
    }
  }

  /**
   * Fill the drop-down lists from the shared lists in taxonomy.js.
   */
  fillOptions() {
    const fill = (id, placeholder, entries) => {
      const select = this.el(id);
      const options = [];
      if (placeholder) {
        options.push(new Option(placeholder, ""));
      }
      for (const [value, text] of entries) {
        options.push(new Option(text, value));
      }
      select.replaceChildren(...options);
    };
    const pairs = (list) => list.map((item) => [item.id, item.label]);
    fill("year-level", "Choose your year level", pairs(Taxonomy.YEAR_LEVELS));
    fill("field", "Choose your course's field", pairs(Taxonomy.FIELDS));
    fill("grade-scale", "Choose your school's scale", Object.entries(Grades.SCALES).map(([id, scale]) => [id, scale.label]));
    const provinces = Taxonomy.PROVINCES.map((item) => item.id).filter((id) => id !== "Metro Manila").sort();
    fill("province", "Choose your province", [["Metro Manila", "Metro Manila (NCR)"], ...provinces.map((id) => [id, id])]);
    fill("citizenship", "", pairs(Taxonomy.CITIZENSHIPS));
    fill("income-period", "", [["year", "a year"], ["month", "a month"]]);
    fill("filter-when", "", ProgramSearch.WHEN.map((choice) => [choice.id, choice.label]));
    const types = new Set(this.records.map((record) => record.providerType));
    const givers = Taxonomy.PROVIDER_GROUPS.filter((choice) => choice.types.some((type) => types.has(type)));
    fill("filter-provider", "", [["any", "Anyone"], ...givers.map((choice) => [choice.id, choice.label])]);
    this.el("citizenship").value = "filipino";
    this.el("income-period").value = "year";
    this.el("filter-when").value = "any";
    this.el("filter-provider").value = "any";
  }

  // ---------------------------------------------------------------------------------
  // Reading and writing the form

  /**
   * Read the student's answers from the form.
   *
   * :return: The profile the eligibility check takes. A number the student left empty
   *   is null; one that is not a number is NaN, which validateProfile() refuses.
   */
  readProfile() {
    const text = (id) => String(this.el(id).value || "").trim();
    const number = (id) => {
      const value = text(id).replace(/[,\s₱]/g, "").replace(/^php/i, "");
      return value === "" ? null : Number(value);
    };
    const picked = (prefix, list) => {
      for (const item of list) {
        if (this.el(`${prefix}-${item.id}`).checked) {
          return item.id;
        }
      }
      return "";
    };
    const ticked = (prefix, list) => list.filter((item) => this.el(`${prefix}-${item.id}`).checked).map((item) => item.id);
    let income = number("income");
    if (income !== null && text("income-period") === "month") {
      income *= 12;
    }
    return {
      yearLevel: text("year-level"),
      schoolType: picked("school", Taxonomy.SCHOOL_TYPES),
      field: text("field"),
      course: text("course"),
      gradeScale: text("grade-scale"),
      grade: number("grade"),
      incomeAnnual: income,
      province: text("province"),
      city: text("city"),
      studyIn: picked("study", Taxonomy.STUDY_PLACES),
      citizenship: text("citizenship"),
      age: number("age"),
      groups: ticked("group", Taxonomy.GROUPS),
      strengths: ticked("strength", Taxonomy.STRENGTHS),
      hasScholarship: Boolean(this.el("has-scholarship").checked),
    };
  }

  /**
   * Put answers in the form.
   *
   * :param profile: The answers.
   * :param keys: The profile keys to write.
   */
  writeProfile(profile, keys) {
    const pick = (prefix, list, value) => {
      for (const item of list) {
        this.el(`${prefix}-${item.id}`).checked = item.id === value;
      }
    };
    const tick = (prefix, list, values) => {
      for (const item of list) {
        this.el(`${prefix}-${item.id}`).checked = values.includes(item.id);
      }
    };
    const plain = (value) => (value === null || value === undefined ? "" : String(value));
    for (const key of keys) {
      const value = profile[key];
      switch (key) {
        case "schoolType":
          pick("school", Taxonomy.SCHOOL_TYPES, value);
          break;
        case "studyIn":
          pick("study", Taxonomy.STUDY_PLACES, value);
          break;
        case "groups":
          tick("group", Taxonomy.GROUPS, value);
          break;
        case "strengths":
          tick("strength", Taxonomy.STRENGTHS, value);
          break;
        case "hasScholarship":
          this.el("has-scholarship").checked = Boolean(value);
          break;
        case "incomeAnnual":
          this.el("income").value = plain(value);
          this.el("income-period").value = "year";
          break;
        default:
          this.el(IskoPage.CONTROLS[key]).value = plain(value);
      }
    }
  }

  /**
   * Check the answers' formats. Empty answers are fine: the check then says what to add.
   *
   * :param profile: The answers.
   * :return: null when they are fine, or {ok: false, reason, field} with the control id.
   */
  validateProfile(profile) {
    const refuse = (key, reason) => ({ok: false, reason: reason, field: IskoPage.CONTROLS[key]});
    if (profile.grade !== null) {
      if (Number.isNaN(profile.grade)) {
        return refuse("grade", "Enter your grade as a number, such as 1.75 or 88.");
      }
      if (!profile.gradeScale) {
        return refuse("gradeScale", "Choose your school's grading scale, so we can read your grade.");
      }
      const problem = Grades.validate(profile.gradeScale, profile.grade);
      if (problem) {
        return refuse("grade", problem);
      }
    }
    if (profile.incomeAnnual !== null) {
      if (Number.isNaN(profile.incomeAnnual) || profile.incomeAnnual < 0) {
        return refuse("incomeAnnual", "Enter your family's income as a number of pesos, such as 250000.");
      }
      if (profile.incomeAnnual > IskoPage.MAX_INCOME) {
        return refuse("incomeAnnual", "That income looks too high. Check the amount, and whether it is a month or a year.");
      }
    }
    if (profile.age !== null && !(Number.isInteger(profile.age) && profile.age >= 10 && profile.age <= 80)) {
      return refuse("age", "Enter your age in whole years, such as 19.");
    }
    if (profile.course.length > 120) {
      return refuse("course", "Keep your course to 120 characters.");
    }
    if (profile.city.length > 80) {
      return refuse("city", "Keep your city or municipality to 80 characters.");
    }
    return null;
  }

  /**
   * Find a province on the form's list from a name such as "cebu" or "NCR".
   *
   * :param name: The name.
   * :return: The province id, or null.
   */
  static findProvince(name) {
    const plain = Places.plain(name).replace(/^province of /, "").replace(/ province$/, "");
    if (["ncr", "metro manila", "national capital region", "manila"].includes(plain)) {
      return "Metro Manila";
    }
    const found = Taxonomy.PROVINCES.find((item) => Places.plain(item.id) === plain);
    return found ? found.id : null;
  }

  /**
   * Read the search box and filters above the matches.
   *
   * :return: {words, when, provider} for ProgramSearch.matches().
   */
  readSearch() {
    const choice = (id) => String(this.el(id).value || "any");
    return {
      words: ProgramSearch.words(this.el("filter-text").value),
      when: choice("filter-when"),
      provider: choice("filter-provider"),
    };
  }

  // ---------------------------------------------------------------------------------
  // Operations, shared by the page's own buttons and the assistant's actions

  /**
   * Today's date in the visitor's time zone.
   *
   * :return: A date such as "2026-12-07".
   */
  today() {
    return Dates.isoDay(Clock.now());
  }

  /**
   * Check the student against every program and show the results.
   *
   * :param profile: The answers, read from the form by default.
   * :return: {ok: true}, or {ok: false, reason, field} without changing anything.
   */
  check(profile = this.readProfile()) {
    const problem = this.validateProfile(profile);
    if (problem) {
      return problem;
    }
    this.clearFormMessages();
    const before = this.results;
    const run = Eligibility.matchAll(profile, this.records, this.today());
    this.changes = this.checked ? Eligibility.changes(before, run.results, this.names) : [];
    this.results = run.results;
    this.hidden = run.hidden;
    this.profile = profile;
    this.checked = true;
    this.render(before);
    return {ok: true};
  }

  /**
   * The results, in the order the page shows them: by group, then programs open now
   * first, then by name.
   *
   * :return: The results.
   */
  sortedResults() {
    const today = this.today();
    const groups = Taxonomy.ids(Taxonomy.RESULT_GROUPS);
    const state = (id) => Plan.STATE_ORDER.indexOf(Plan.applicationState(this.catalog.get(id).application, today).state);
    return [...this.results.values()].sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group)
      || state(a.id) - state(b.id)
      || this.names.get(a.id).localeCompare(this.names.get(b.id)));
  }

  /**
   * The page's results for the assistant, without the private answers.
   *
   * :return: The overview from AssistantView.matches().
   */
  getState() {
    return AssistantView.matches(this);
  }

  /**
   * One program's details and the student's result, for the assistant.
   *
   * :param id: The program id.
   * :return: The details, or {ok: false, reason, field}.
   */
  getScholarship(id) {
    if (!this.catalog.has(id)) {
      return {ok: false, reason: `There is no program "${id}" on this site.`, field: "id"};
    }
    return AssistantView.detail(this, id);
  }

  /**
   * Change some answers in the form and check again.
   *
   * :param args: Answers by profile key, only those in SEARCH_KEYS.
   * :return: The new overview with ok true and the changed keys, or {ok: false, reason,
   *   field} without changing anything.
   */
  updateSearch(args) {
    const keys = Object.keys(args || {}).filter((key) => args[key] !== undefined);
    if (!keys.length) {
      return {ok: false, reason: "Nothing to change: give at least one answer.", field: ""};
    }
    const next = this.readProfile();
    const lists = {
      yearLevel: Taxonomy.YEAR_LEVELS,
      schoolType: Taxonomy.SCHOOL_TYPES,
      field: Taxonomy.FIELDS,
      studyIn: Taxonomy.STUDY_PLACES,
      citizenship: Taxonomy.CITIZENSHIPS,
    };
    for (const key of keys) {
      const value = args[key];
      if (!IskoPage.SEARCH_KEYS.includes(key)) {
        return {ok: false, reason: `"${key}" can't be changed here. The student enters grade, family income, age, city and groups in the form.`, field: key};
      }
      if (lists[key]) {
        if (!Taxonomy.ids(lists[key]).includes(value)) {
          return {ok: false, reason: `"${value}" is not a choice for ${key}.`, field: key};
        }
        next[key] = value;
      } else if (key === "province") {
        const province = IskoPage.findProvince(String(value));
        if (!province) {
          return {ok: false, reason: `"${value}" isn't a province on the form's list. Use a province, such as Cebu, or Metro Manila.`, field: key};
        }
        next.province = province;
      } else if (key === "course") {
        next.course = String(value).trim();
      } else if (key === "strengths") {
        if (!Array.isArray(value) || value.some((item) => !Taxonomy.ids(Taxonomy.STRENGTHS).includes(item))) {
          return {ok: false, reason: "Strengths must come from the form's list.", field: key};
        }
        next.strengths = Taxonomy.ids(Taxonomy.STRENGTHS).filter((item) => value.includes(item));
      } else {
        next.hasScholarship = Boolean(value);
      }
    }
    const problem = this.validateProfile(next);
    if (problem) {
      return {...problem, reason: `First the student needs to fix an answer in the form: ${problem.reason}`};
    }
    this.writeProfile(next, keys);
    this.check(next);
    return {ok: true, changed: keys, ...this.getState()};
  }

  /**
   * Put programs in the envelope, or take them out.
   *
   * :param ids: The program ids.
   * :param remove: True to take them out.
   * :return: What changed and the envelope, or {ok: false, reason, field}.
   */
  updateEnvelope(ids, remove = false) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return {ok: false, reason: "Name at least one program.", field: "ids"};
    }
    const unknown = ids.filter((id) => !this.catalog.has(id));
    if (unknown.length) {
      return {ok: false, reason: `Not a program on this site: ${unknown.join(", ")}.`, field: "ids"};
    }
    const changed = [];
    const unchanged = [];
    const wasEmpty = this.envelope.length === 0;
    for (const id of new Set(ids)) {
      const inside = this.envelope.includes(id);
      if (remove === inside) {
        changed.push(this.names.get(id));
        this.envelope = remove ? this.envelope.filter((item) => item !== id) : [...this.envelope, id];
      } else {
        unchanged.push(this.names.get(id));
      }
    }
    if (!this.envelope.length) {
      this.started = null;
    } else if (wasEmpty) {
      this.started = this.today();
    }
    this.save();
    this.renderEnvelope();
    this.renderEntryButtons();
    return {
      ok: true,
      [remove ? "tookOut" : "putIn"]: changed,
      [remove ? "wasNotIn" : "alreadyIn"]: unchanged,
      envelope: this.envelope.map((id) => ({id: id, name: this.names.get(id)})),
    };
  }

  /**
   * Tick a document as ready, with today's date, or untick it.
   *
   * :param id: The document id.
   * :param ready: True when the student has it.
   */
  setReady(id, ready) {
    if (ready) {
      this.ready.set(id, this.today());
    } else {
      this.ready.delete(id);
    }
    this.save();
  }

  /**
   * The envelope's plan for the assistant.
   *
   * :return: The plan from AssistantView.plan().
   */
  getApplicationPlan() {
    return AssistantView.plan(this);
  }

  /**
   * Fill in the Report a mistake form on a program's card, for the student to check and
   * send on GitHub. When the search hides the card, search for the program's name so it
   * shows. Sends nothing, and moves no focus.
   *
   * :param args: {id, problem, correction, link}. The link may be missing: the student
   *   then pastes it in the form.
   * :return: What the site says now and what the student does next, or {ok: false,
   *   reason, field} without changing anything.
   */
  reportMistake(args) {
    const id = args ? args.id : undefined;
    const record = this.catalog.get(id);
    if (!record) {
      return {ok: false, reason: `There is no program "${id}" on this site.`, field: "id"};
    }
    if (this.checked && !this.results.has(id)) {
      return {ok: false, reason: "The student's study place hides this program, so its card isn't on the page. They can change where they want to study in the form, then report it.", field: "id"};
    }
    const report = {
      problem: String(args.problem || ""),
      correction: String(args.correction || "").trim(),
      link: String(args.link || "").trim(),
      open: true,
    };
    if (!MistakeReport.label(report.problem)) {
      return {ok: false, reason: `"${report.problem}" isn't one of the form's choices.`, field: "problem"};
    }
    if (!report.correction) {
      return {ok: false, reason: "Say what it should say.", field: "correction"};
    }
    if (report.correction.length > MistakeReport.MAX_CORRECTION) {
      return {ok: false, reason: `Keep what it should say to ${MistakeReport.MAX_CORRECTION} characters or fewer.`, field: "correction"};
    }
    if (report.link && (report.link.length > MistakeReport.MAX_LINK || !MistakeReport.isWebLink(report.link))) {
      return {ok: false, reason: "The link must be a web address that starts with https://.", field: "link"};
    }
    this.reports.set(id, report);
    const searched = !this.reportForms.has(id);
    if (searched) {
      this.el("filter-text").value = record.name;
      this.el("filter-when").value = "any";
      this.el("filter-provider").value = "any";
      this.renderSearch();
    } else {
      this.fillReport(id);
    }
    if (this.checked && this.results.get(id).group === "no") {
      this.el("group-no").open = true;
    }
    this.reportForms.get(id).report.scrollIntoView?.({block: "center"});
    const send = "The student checks it, then selects Continue on GitHub and sends it there, which needs a free GitHub account. The site's owner checks each report before changing the data.";
    return {
      ok: true,
      program: record.name,
      problem: MistakeReport.label(report.problem),
      siteSaysNow: MistakeReport.current(record, report.problem, (document) => this.documentName(document)),
      lastChecked: Dates.text(record.lastChecked),
      officialUrl: record.officialUrl,
      searchedForIt: searched,
      next: report.link
        ? `Nothing was sent. The form is filled in on the program's card, under its rules. ${send}`
        : `Nothing was sent. The form is filled in on the program's card, under its rules, but it still needs the link where the student saw this: they paste it there. ${send}`,
    };
  }

  /**
   * Build the envelope's plan.
   *
   * :return: The plan from Plan.build().
   */
  plan() {
    return Plan.build(this.envelope, this.catalog, this.results, DOCUMENT_GUIDE.documents, this.today(), this.ready);
  }

  /**
   * :return: Every program id, for the actions' schemas.
   */
  catalogIds() {
    return this.records.map((record) => record.id);
  }

  /**
   * :param id: A document id.
   * :return: The document's name.
   */
  documentName(id) {
    const entry = DOCUMENT_GUIDE.documents[id];
    return entry ? entry.name : id;
  }

  /**
   * Keep the envelope and the ticks in this browser, dated today.
   */
  save() {
    this.changed = this.today();
    Storage.write({
      envelope: this.envelope,
      ready: Object.fromEntries(this.ready),
      started: this.started,
      changed: this.changed,
    });
  }

  /**
   * The note for a student back after about six months away.
   *
   * :return: The note, or "" when the envelope is empty or was changed more recently.
   */
  reminder() {
    const last = this.savedChange;
    if (!this.envelope.length || !last || Dates.daysBetween(last, this.today()) < Plan.OLD_DAYS) {
      return "";
    }
    let when = `You last changed this envelope on ${Dates.text(last)}.`;
    if (this.started === last) {
      when = `You started this envelope on ${Dates.text(last)}.`;
    } else if (this.started) {
      when = `You started this envelope on ${Dates.text(this.started)}, and last changed it on ${Dates.text(last)}.`;
    }
    return `Welcome back. ${when} Answer the questions again, since your year level and grades may have changed. Papers that must be recent, like your enrollment, grades and income papers, may need new copies.`;
  }

  // ---------------------------------------------------------------------------------
  // The page's own handlers. Only these move focus.

  /**
   * Check when the student sends the form, then take them to the results.
   *
   * :param event: The submit event.
   */
  onSubmit(event) {
    event.preventDefault();
    const result = this.check();
    if (!result.ok) {
      this.showFormProblem(result, true);
      return;
    }
    this.showMatches();
  }

  /**
   * Move focus to the matches, with their heading at the top of the screen: on a phone
   * the whole form is above them.
   */
  showMatches() {
    const heading = this.el("matches-heading");
    heading.focus({preventScroll: true});
    heading.scrollIntoView?.({block: "start"});
  }

  /**
   * After the first check, check again whenever an answer changes.
   */
  onChange() {
    if (!this.checked) {
      return;
    }
    const result = this.check();
    if (!result.ok) {
      this.showFormProblem(result, false);
    }
  }

  /**
   * Fill in the sample student's answers and check them.
   */
  onSample() {
    const sample = IskoPage.SAMPLE;
    this.writeProfile(sample, Object.keys(sample));
    const result = this.check(this.readProfile());
    if (result.ok) {
      this.showMatches();
    }
  }

  static onPrint() {
    if (typeof globalThis.print === "function") {
      globalThis.print();
    }
  }

  /**
   * The page's title while it prints. A PDF saved from the print window takes the title
   * as its file name, so the student gets "IskoMatch checklist.pdf".
   */
  static PRINT_TITLE = "IskoMatch checklist";

  /**
   * Name the printout. Some browsers say they're about to print more than once, so the
   * page's own title is kept only the first time.
   */
  onBeforePrint() {
    if (this.doc.title !== IskoPage.PRINT_TITLE) {
      this.titleBeforePrint = this.doc.title;
      this.doc.title = IskoPage.PRINT_TITLE;
    }
  }

  /**
   * Give the page its own title back once printing is over.
   */
  onAfterPrint() {
    if (this.titleBeforePrint) {
      this.doc.title = this.titleBeforePrint;
      this.titleBeforePrint = "";
    }
  }

  /**
   * Show the programs that pass the search as the student types or picks a filter.
   */
  onSearch() {
    this.renderSearch();
  }

  /**
   * Enter, or the Search key on a phone's keyboard, takes the student to the first
   * program found. The list already changes as they type, but many press Enter to search,
   * and on a phone the keyboard would stay over the results. With nothing found, focus
   * stays in the box, and the line under the filters says so.
   *
   * :param event: The key event.
   */
  onSearchKey(event) {
    if (event.key !== "Enter" || event.isComposing) {
      return;
    }
    event.preventDefault();
    const found = this.firstFound();
    if (!found) {
      return;
    }
    if (found.group === "no") {
      this.el("group-no").open = true;
    }
    const heading = found.card.children[0];
    heading.setAttribute("tabindex", "-1");
    heading.focus({preventScroll: true});
    found.card.scrollIntoView?.({block: "start"});
  }

  /**
   * The first program card on the page, top to bottom: under the stamps after a check,
   * or in the plain list before one.
   *
   * :return: {card, group}, with group null before a check, or null when none shows.
   */
  firstFound() {
    const lists = this.checked
      ? [...this.byGroup().keys()].map((group) => [`results-${group}`, group])
      : [["browse-list", null]];
    for (const [id, group] of lists) {
      const card = [...this.el(id).children].find((item) => item.className.split(" ").includes("entry"));
      if (card) {
        return {card: card, group: group};
      }
    }
    return null;
  }

  /**
   * Empty the search box and reset the filters, then put focus back in the search box:
   * the button that had it disappears.
   */
  onClearSearch() {
    this.el("filter-text").value = "";
    this.el("filter-when").value = "any";
    this.el("filter-provider").value = "any";
    this.renderSearch();
    this.el("filter-text").focus();
  }

  /**
   * Open the programs that don't fit when the student picks their tile: they start closed.
   */
  onTileNo() {
    this.el("group-no").open = true;
  }

  /**
   * Keep what the student types in a program's report, and the issue's address with it.
   *
   * :param id: The program id.
   * :param key: "problem", "correction" or "link".
   * :param control: The control the student changed.
   */
  onReportInput(id, key, control) {
    this.reports.get(id)[key] = control.value;
    const form = this.reportForms.get(id);
    if (form.invalid === key) {
      this.clearReportProblem(id);
    }
    form.send.href = this.reportUrl(id);
  }

  /**
   * Remember whether a program's report is open, for when the cards are drawn again.
   *
   * :param id: The program id.
   * :param report: The report's details element.
   */
  onReportToggle(id, report) {
    this.reports.get(id).open = report.open;
  }

  /**
   * Check the report before GitHub opens. A report that isn't complete stays on the page,
   * with the reason next to the answer to fix.
   *
   * :param id: The program id.
   * :param event: The click on Continue on GitHub.
   */
  onReportSend(id, event) {
    const problem = MistakeReport.problem(this.reports.get(id));
    if (problem) {
      event.preventDefault();
      this.showReportProblem(id, problem);
      return;
    }
    this.clearReportProblem(id);
    this.reportForms.get(id).send.href = this.reportUrl(id);
  }

  /**
   * Show why a report can't go to GitHub yet, and move focus to the answer to fix.
   *
   * :param id: The program id.
   * :param problem: The {reason, field} from MistakeReport.problem().
   */
  showReportProblem(id, problem) {
    const form = this.reportForms.get(id);
    this.clearReportProblem(id);
    form.status.textContent = problem.reason;
    form.invalid = problem.field;
    const control = form[problem.field];
    control.setAttribute("aria-invalid", "true");
    control.setAttribute("aria-describedby", problem.field === "link" ? `${form.status.id} ${form.linkHint.id}` : form.status.id);
    control.focus();
  }

  /**
   * Remove the message of a report that was refused. Moves no focus.
   *
   * :param id: The program id.
   */
  clearReportProblem(id) {
    const form = this.reportForms.get(id);
    form.status.textContent = "";
    form.invalid = "";
    for (const key of ["problem", "correction", "link"]) {
      form[key].removeAttribute("aria-invalid");
      form[key].removeAttribute("aria-describedby");
    }
    form.link.setAttribute("aria-describedby", form.linkHint.id);
  }

  /**
   * Show why the form was refused, next to the answer to fix.
   *
   * :param refusal: The {reason, field} from the operation.
   * :param focus: True to move focus to that answer.
   */
  showFormProblem(refusal, focus) {
    const status = this.el("form-status");
    status.textContent = refusal.reason;
    if (refusal.field) {
      const control = this.el(refusal.field);
      control.setCustomValidity(refusal.reason);
      control.setAttribute("aria-invalid", "true");
      control.setAttribute("aria-describedby", "form-status");
      if (focus) {
        control.focus();
      }
    }
  }

  /**
   * Remove the messages of an earlier refusal. Moves no focus.
   */
  clearFormMessages() {
    this.el("form-status").textContent = "";
    for (const id of Object.values(IskoPage.CONTROLS)) {
      const control = this.el(id);
      control.setCustomValidity("");
      control.removeAttribute("aria-invalid");
      control.removeAttribute("aria-describedby");
    }
  }

  // ---------------------------------------------------------------------------------
  // Rendering

  /**
   * Show the results, the summary, what changed and the envelope.
   *
   * :param before: The results before this check.
   */
  render(before) {
    const byGroup = this.byGroup();
    const moved = [];
    for (const [group, results] of byGroup) {
      // Press the stamp of a group that gained or lost a program.
      const earlier = new Set([...before.values()].filter((result) => result.group === group).map((result) => result.id));
      const changed = results.length !== earlier.size || results.some((result) => !earlier.has(result.id));
      if (results.length && changed) {
        moved.push(group);
      }
    }
    this.el("browse").hidden = true;
    this.el("groups").hidden = false;
    this.renderSearch();
    this.renderSummary(byGroup);
    this.renderTiles(byGroup);
    this.renderChanges();
    this.renderEnvelope();
    this.thunk(moved);
  }

  /**
   * :return: Map of group id to its results, in the page's order.
   */
  byGroup() {
    const byGroup = new Map(Taxonomy.RESULT_GROUPS.map((group) => [group.id, []]));
    for (const result of this.sortedResults()) {
      byGroup.get(result.group).push(result);
    }
    return byGroup;
  }

  /**
   * :param count: A number of programs.
   * :return: "1 program" or "3 programs".
   */
  static programs(count) {
    return `${count} ${count === 1 ? "program" : "programs"}`;
  }

  /**
   * :param id: A program id.
   * :param search: The {words, when, provider} from readSearch().
   * :param today: Today's date.
   * :return: True when the program passes the search.
   */
  passes(id, search, today) {
    return ProgramSearch.matches(this.catalog.get(id), search, today, this.haystacks.get(id));
  }

  /**
   * Show the programs that pass the search: under their stamps after a check, or in a
   * plain list before one.
   */
  renderSearch() {
    const search = this.readSearch();
    const active = ProgramSearch.active(search);
    this.el("filter-clear").hidden = !active;
    if (this.checked) {
      this.renderGroups(search, active);
    } else {
      this.renderBrowse(search, active);
    }
  }

  /**
   * Show each group's programs that pass the search, and say how many that is.
   *
   * :param search: The {words, when, provider} from readSearch().
   * :param active: True when the search leaves out any program.
   */
  renderGroups(search, active) {
    const today = this.today();
    this.entryButtons = new Map();
    this.reportForms = new Map();
    let shown = 0;
    let total = 0;
    for (const [group, results] of this.byGroup()) {
      const kept = active ? results.filter((result) => this.passes(result.id, search, today)) : results;
      this.renderGroup(group, kept, results.length, active);
      shown += kept.length;
      total += results.length;
      // The program whose name the student typed may be one that doesn't fit them.
      if (group === "no" && search.words.length && kept.length) {
        this.el("group-no").open = true;
      }
    }
    let status = "";
    if (active) {
      status = shown ? `Showing ${shown} of ${IskoPage.programs(total)}.` : "No program matches your search.";
    }
    this.el("filter-status").textContent = status;
  }

  /**
   * Show one group's programs.
   *
   * :param group: The group id.
   * :param results: The results to show, in order.
   * :param total: How many programs the group has, shown or not.
   * :param active: True when the search leaves out any program.
   */
  renderGroup(group, results, total, active) {
    this.el(`count-${group}`).textContent = active && total
      ? `${results.length} of ${IskoPage.programs(total)}`
      : IskoPage.programs(total);
    const items = results.map((result) => this.renderEntry(result));
    if (!items.length) {
      let text = "None right now.";
      if (total) {
        text = "None match your search.";
      } else if (group === "qualify") {
        text = "None yet. Look at Kaya pa! and Silipin muna: one change or one check may be all you need.";
      }
      items.push(this.make("li", "entry-empty", text));
    }
    this.el(`results-${group}`).replaceChildren(...items);
  }

  /**
   * Before any check, list the programs that pass the search, without stamps: the
   * student can look a program up before answering.
   *
   * :param search: The {words, when, provider} from readSearch().
   * :param active: True when the search leaves out any program.
   */
  renderBrowse(search, active) {
    const today = this.today();
    this.entryButtons = new Map();
    this.reportForms = new Map();
    const found = active ? this.records.filter((record) => this.passes(record.id, search, today)) : [];
    // Programs with the words in their name first, then those open now, then by name.
    const named = new Set(found.filter((record) => ProgramSearch.inName(record, search)).map((record) => record.id));
    const state = (record) => Plan.STATE_ORDER.indexOf(Plan.applicationState(record.application, today).state);
    found.sort((a, b) => Number(named.has(b.id)) - Number(named.has(a.id))
      || state(a) - state(b)
      || a.name.localeCompare(b.name));
    this.el("browse-list").replaceChildren(...found.map((record) => this.renderBrowseEntry(record, today)));
    this.el("browse").hidden = found.length === 0;
    let status = "";
    if (active && found.length === 1) {
      status = "1 program matches. Answer the questions to see if it fits you.";
    } else if (active && found.length) {
      status = `${found.length} programs match. Answer the questions to see which ones fit you.`;
    } else if (active) {
      status = "No program matches your search.";
    }
    this.el("filter-status").textContent = status;
  }

  /**
   * Make a small element with text.
   *
   * :param tag: The tag name.
   * :param className: The class, or "".
   * :param text: The text.
   * :return: The element.
   */
  make(tag, className, text = "") {
    const element = this.doc.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text) {
      element.textContent = text;
    }
    return element;
  }

  /**
   * Show one program in its group.
   *
   * :param result: The program's result.
   * :return: The list item.
   */
  renderEntry(result) {
    const record = this.catalog.get(result.id);
    const item = this.make("li", `entry entry-${result.group}`);
    this.appendHead(item, record);
    const application = Plan.applicationState(record.application, this.today());
    item.append(
      this.make("p", "entry-why", result.headline.student),
      this.make("p", `entry-when when-${application.state}`, application.text),
    );
    for (const warning of result.warnings) {
      item.append(this.make("p", "entry-warning", warning.student));
    }
    item.append(this.renderDetails(record, result), this.entryButton(result.id));
    return item;
  }

  /**
   * Show one program found before any check: what it is, with no stamp.
   *
   * :param record: The scholarship record.
   * :param today: Today's date.
   * :return: The list item.
   */
  renderBrowseEntry(record, today) {
    const item = this.make("li", "entry entry-browse");
    this.appendHead(item, record);
    const application = Plan.applicationState(record.application, today);
    item.append(
      this.make("p", "entry-summary", record.summary),
      this.make("p", `entry-when when-${application.state}`, application.text),
      this.renderDetails(record, null),
      this.entryButton(record.id),
    );
    return item;
  }

  /**
   * Put a program's name, provider and source badges at the top of its card.
   *
   * :param item: The card.
   * :param record: The scholarship record.
   */
  appendHead(item, record) {
    item.append(
      this.make("h4", "entry-name", record.name),
      this.make("p", "entry-provider", `${record.provider}${record.studyIn === "abroad" ? `, for study in ${record.country}` : ""}`),
    );
    const badges = [];
    const badge = IskoPage.sourceBadge(record.verification);
    if (badge) {
      badges.push(this.make("span", `badge badge-${record.verification}`, badge));
    }
    if (Eligibility.isStale(record, this.today())) {
      badges.push(this.make("span", "badge badge-stale", "Checked over a year ago"));
    }
    if (badges.length) {
      const line = this.make("p", "badges");
      line.append(...badges);
      item.append(line);
    }
  }

  /**
   * The button that puts a program in the envelope or takes it out.
   *
   * :param id: The program id.
   * :return: The button.
   */
  entryButton(id) {
    const button = this.make("button", "entry-add");
    button.type = "button";
    button.addEventListener("click", this.onEnvelopeButton.bind(this, id));
    this.entryButtons.set(id, button);
    this.setEntryButton(id);
    return button;
  }

  /**
   * The words of the source badge.
   *
   * :param verification: The record's verification.
   * :return: The badge text, or "" for the provider's own page.
   */
  static sourceBadge(verification) {
    return {
      news: "From news reports",
      unofficial: "Unofficial source",
      outdated: "Old source",
    }[verification] || "";
  }

  /**
   * The rule-by-rule details, what the program gives and its official link.
   *
   * :param record: The scholarship record.
   * :param result: The student's result, or null before any check.
   * :return: The details element.
   */
  renderDetails(record, result) {
    const details = this.make("details", "entry-details");
    details.append(this.make("summary", "", result ? "See each rule and document" : "See its rules and documents"));
    if (result) {
      details.append(this.renderChecks(result));
    }
    const facts = this.make("dl", "entry-facts");
    if (!result) {
      facts.append(this.renderFact("Who can apply", this.renderRuleText(record)));
    }
    facts.append(
      this.renderFact("What you get", ...this.renderLines(record.benefits)),
      this.renderFact("Documents", ...this.renderCardDocuments(record)),
    );
    const others = record.otherRequirements || [];
    if (others.length) {
      const list = this.make("ul", "entry-list");
      for (const requirement of others) {
        list.append(this.make("li", "", requirement));
      }
      facts.append(this.renderFact("Also needed", list));
    }
    facts.append(this.renderFact("When to apply", ...this.renderLines(record.application.timing)));
    const source = this.make("p", "entry-source");
    const link = this.make("a", "", "Read the official page");
    link.href = record.officialUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.append(this.make("span", "visually-hidden", " (opens in a new tab)"));
    source.append(link, this.make("span", "", `We last checked its rules on ${Dates.text(record.lastChecked)}.`));
    details.append(facts, source, this.renderReport(record, details));
    return details;
  }

  /**
   * One row of a card's details: a label, and what the program says under it.
   *
   * :param label: The label, such as "What you get".
   * :param content: The nodes that go under it.
   * :return: The row, a <div> holding a <dt> and a <dd>.
   */
  renderFact(label, ...content) {
    const row = this.make("div", "entry-fact");
    const value = this.make("dd", "");
    value.append(...content);
    row.append(this.make("dt", "", label), value);
    return row;
  }

  /**
   * A paragraph from the data as one line per sentence, so a long one reads in steps.
   *
   * :param text: The paragraph.
   * :return: A <p> for each sentence.
   */
  renderLines(text) {
    return IskoPage.sentences(text || "").map((sentence) => this.make("p", "", sentence));
  }

  /**
   * Words before a period that end no sentence: titles, months, single letters as in
   * "U.S.", and "e.g." or "i.e.".
   */
  static NOT_AN_END = /(?:\b(?:Dr|St|Sto|Sta|No|Nos|Mr|Ms|Mrs|Jr|Sr|Inc|Co|Corp|vs|etc|approx|Gov|Rep|Sen|Brgy|Ave|Prof|Engr|Atty|Hon|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)|\b[A-Za-z]|\b[a-z]\.[a-z])\.$/;

  /**
   * Split a paragraph into its sentences. A sentence ends at a period, question mark or
   * exclamation mark followed by a space and a capital letter, a digit, a quote or a
   * bracket, unless the word before it is in NOT_AN_END. When unsure, it does not split.
   *
   * :param text: The paragraph.
   * :return: Its sentences in order, which join back into the paragraph.
   */
  static sentences(text) {
    const pieces = [];
    const ends = /[.!?](?=\s+["(]?[A-Z0-9])/g;
    let start = 0;
    for (let end = ends.exec(text); end; end = ends.exec(text)) {
      const piece = text.slice(start, end.index + 1);
      if (!IskoPage.NOT_AN_END.test(piece)) {
        pieces.push(piece.trim());
        start = end.index + 1;
      }
    }
    pieces.push(text.slice(start).trim());
    return pieces.filter(Boolean);
  }

  /**
   * The papers one program asks for, on its card: the papers its students give, then
   * those only some groups give, such as a PWD ID, then what its official list says. The
   * envelope shows the same papers again, program by program, with boxes to tick.
   *
   * A paper only some groups give gets its own short list, so a PWD ID never reads as if
   * the program were only for students with disabilities. It joins the main list only
   * when the whole program is for that group, as OWWA's proof of an OFW parent is. The
   * card shows the same papers whatever the student answered.
   *
   * :param record: The scholarship record.
   * :return: The nodes for the card's Documents row.
   */
  renderCardDocuments(record) {
    const nodes = [];
    const ids = IskoPage.documentOrder(record.documents || []);
    const programGroups = Array.isArray(record.rules.requiredGroups) ? record.rules.requiredGroups : [];
    const everyone = [];
    const some = [];
    for (const id of ids) {
      const group = IskoPage.onlyForGroup(id);
      if (group && !programGroups.includes(group.id)) {
        const name = this.documentName(id);
        some.push(name.toLowerCase().includes(group.short.toLowerCase()) ? name : `${name} (${group.short})`);
      } else {
        everyone.push(this.documentName(id));
      }
    }
    if (everyone.length) {
      nodes.push(this.renderList(everyone));
    }
    if (some.length) {
      nodes.push(this.make("p", "entry-sub", "Only if it applies to you:"), this.renderList(some));
    }
    if (!ids.length) {
      nodes.push(this.make("p", "entry-note", "We have no document list for this one: see its official page."));
    }
    if (record.documentNotes) {
      nodes.push(this.make("p", "entry-note", record.documentNotes));
    }
    return nodes;
  }

  /**
   * :param items: The words of each item.
   * :return: A bulleted list of them.
   */
  renderList(items) {
    const list = this.make("ul", "entry-list");
    list.append(...items.map((item) => this.make("li", "", item)));
    return list;
  }

  /**
   * Put document ids in the order the page lists them: papers every student needs first,
   * then those only some groups need, each in the document guide's order.
   *
   * :param ids: Document ids.
   * :return: A sorted copy.
   */
  static documentOrder(ids) {
    const rank = (id) => Taxonomy.DOCUMENTS.indexOf(id) + (IskoPage.onlyForGroup(id) ? Taxonomy.DOCUMENTS.length : 0);
    return [...ids].sort((a, b) => rank(a) - rank(b));
  }

  /**
   * :param id: A document id.
   * :return: The group from Taxonomy.GROUPS that the document is only for, or undefined
   *   when every student may need it.
   */
  static onlyForGroup(id) {
    const group = (DOCUMENT_GUIDE.documents[id] || {}).onlyFor;
    return group ? Taxonomy.GROUPS.find((item) => item.id === group) : undefined;
  }

  /**
   * The Report a mistake link under a program's rules, and the small form it opens. The
   * form keeps what the student typed when the cards are drawn again.
   *
   * :param record: The scholarship record.
   * :param details: The card's rules, which open too when the report is open.
   * :return: The report's details element.
   */
  renderReport(record, details) {
    const id = record.id;
    if (!this.reports.has(id)) {
      this.reports.set(id, MistakeReport.empty());
    }
    const draft = this.reports.get(id);
    const base = `report-${id}`;
    const report = this.make("details", "entry-report");
    const summary = this.make("summary", "", "Something wrong here? ");
    summary.append(this.make("span", "entry-report-link", "Report a mistake"));
    const title = this.make("p", "report-title", `Report a mistake in ${record.name}`);
    title.id = `${base}-title`;
    const problem = this.make("select", "");
    problem.id = `${base}-problem`;
    problem.replaceChildren(...MistakeReport.PROBLEMS.map((item) => new Option(item.label, item.id)));
    problem.value = draft.problem;
    const correction = this.make("textarea", "");
    correction.id = `${base}-correction`;
    correction.rows = 3;
    correction.maxLength = MistakeReport.MAX_CORRECTION;
    correction.placeholder = "The deadline is now March 15, 2027.";
    correction.value = draft.correction;
    const link = this.make("input", "");
    link.id = `${base}-link`;
    link.type = "url";
    link.maxLength = MistakeReport.MAX_LINK;
    link.autocomplete = "off";
    link.placeholder = "https://";
    link.value = draft.link;
    const linkHint = this.make("p", "hint", "Link the provider's official page or post.");
    linkHint.id = `${base}-link-hint`;
    link.setAttribute("aria-describedby", linkHint.id);
    const status = this.make("p", "form-status report-status");
    status.id = `${base}-status`;
    status.setAttribute("role", "alert");
    const send = this.make("a", "button report-send", "Continue on GitHub");
    send.append(this.make("span", "visually-hidden", " (opens in a new tab)"));
    send.target = "_blank";
    send.rel = "noopener noreferrer";
    send.href = MistakeReport.issueUrl(record, draft, (document) => this.documentName(document));
    const label = (control, text) => {
      const element = this.make("label", "", text);
      element.htmlFor = control.id;
      return element;
    };
    const form = this.make("div", "report-form");
    form.setAttribute("role", "group");
    form.setAttribute("aria-labelledby", title.id);
    form.append(
      title,
      label(problem, "What's wrong?"),
      problem,
      label(correction, "What should it say?"),
      correction,
      label(link, "Where did you see it?"),
      link,
      linkHint,
      this.make("p", "hint report-privacy", "Your report will be public on GitHub. Leave out your name, grades and contact details. Nothing from your answers is included."),
      status,
      send,
      this.make("p", "hint", "GitHub opens in a new tab with your report filled in. To send it, you need a free GitHub account."),
    );
    report.append(summary, form);
    report.open = draft.open;
    if (draft.open) {
      details.open = true;
    }
    problem.addEventListener("change", this.onReportInput.bind(this, id, "problem", problem));
    correction.addEventListener("input", this.onReportInput.bind(this, id, "correction", correction));
    link.addEventListener("input", this.onReportInput.bind(this, id, "link", link));
    report.addEventListener("toggle", this.onReportToggle.bind(this, id, report));
    send.addEventListener("click", this.onReportSend.bind(this, id));
    this.reportForms.set(id, {
      details: details,
      report: report,
      problem: problem,
      correction: correction,
      link: link,
      linkHint: linkHint,
      status: status,
      send: send,
      invalid: "",
    });
    return report;
  }

  /**
   * Put a report the assistant filled in into the program's form on the page, and open it.
   *
   * :param id: The program id.
   */
  fillReport(id) {
    const form = this.reportForms.get(id);
    const report = this.reports.get(id);
    form.problem.value = report.problem;
    form.correction.value = report.correction;
    form.link.value = report.link;
    form.details.open = true;
    form.report.open = true;
    this.clearReportProblem(id);
    form.send.href = this.reportUrl(id);
  }

  /**
   * :param id: The program id.
   * :return: The address of the GitHub issue with the program's report filled in.
   */
  reportUrl(id) {
    return MistakeReport.issueUrl(this.catalog.get(id), this.reports.get(id), (document) => this.documentName(document));
  }

  /**
   * Before any check: each rule as the program's page states it.
   *
   * :param record: The scholarship record.
   * :return: The list of rules.
   */
  renderRuleText(record) {
    const rules = this.make("ul", "entry-list");
    const wording = record.ruleText || {};
    const labels = {...Eligibility.LABELS, otherScholarship: "Other scholarships"};
    for (const rule of [...Eligibility.RULES, "otherScholarship"]) {
      if (wording[rule]) {
        const line = this.make("li", "");
        line.append(this.make("strong", "rule-label", `${labels[rule]}. `), wording[rule]);
        rules.append(line);
      }
    }
    if (!rules.children.length) {
      rules.append(this.make("li", "", "See the official page."));
    }
    return rules;
  }

  /**
   * The student's result, rule by rule.
   *
   * :param result: The student's result.
   * :return: The list of rules.
   */
  renderChecks(result) {
    const rules = this.make("ul", "rules");
    const marks = {
      pass: ["✓", "Meets:"],
      almost: ["≈", "Almost:"],
      fail: ["✕", "Doesn't meet:"],
      unknown: ["?", "To check:"],
      "needs-info": ["+", "Add an answer:"],
    };
    for (const check of result.checks) {
      const [mark, words] = marks[check.status];
      const line = this.make("li", `rule rule-${check.status}`);
      const icon = this.make("span", "rule-mark", mark);
      icon.setAttribute("aria-hidden", "true");
      const body = this.make("span", "rule-body");
      body.append(
        this.make("span", "visually-hidden", `${words} `),
        this.make("strong", "rule-label", `${check.label}. `),
        this.make("span", "", check.student),
      );
      if (check.note) {
        body.append(this.make("small", "rule-note", check.note));
      }
      line.append(icon, body);
      rules.append(line);
    }
    if (!result.checks.length) {
      rules.append(this.make("li", "rule", "This program lists no rules we can check here."));
    }
    return rules;
  }

  /**
   * Put a program in the envelope, or take it out, from its button.
   *
   * :param id: The program id.
   */
  onEnvelopeButton(id) {
    this.updateEnvelope([id], this.envelope.includes(id));
  }

  /**
   * Update every program's envelope button.
   */
  renderEntryButtons() {
    for (const id of this.entryButtons.keys()) {
      this.setEntryButton(id);
    }
  }

  /**
   * :param id: The program id whose button to update.
   */
  setEntryButton(id) {
    const button = this.entryButtons.get(id);
    const inside = this.envelope.includes(id);
    button.textContent = inside ? "In your envelope: take out" : "Add to my envelope";
    button.setAttribute("aria-pressed", inside ? "true" : "false");
  }

  /**
   * Say how many programs are in each group, and what the study place hides.
   *
   * :param byGroup: Map of group id to its results.
   */
  renderSummary(byGroup) {
    const count = (group) => byGroup.get(group).length;
    const programs = IskoPage.programs;
    const parts = [];
    if (count("qualify")) {
      parts.push(`qualify for ${programs(count("qualify"))}`);
    }
    if (count("almost")) {
      parts.push(`almost qualify for ${parts.length ? count("almost") : programs(count("almost"))}`);
    }
    if (count("check")) {
      parts.push(`should check ${parts.length ? count("check") : programs(count("check"))} on the official pages`);
    }
    let text = parts.length ? `You ${Taxonomy.listText(parts, "and")}.` : "No program fits you yet.";
    if (count("no")) {
      text += ` ${count("no")} ${count("no") === 1 ? "doesn't" : "don't"} fit you for now.`;
    }
    if (this.hidden) {
      text += ` ${programs(this.hidden)} ${this.profile.studyIn === "abroad" ? "in the Philippines are" : "abroad are"} not shown because of where you want to study.`;
    }
    const toAdd = this.answersToAdd();
    if (toAdd.length > 4) {
      text += ` For a clearer result, add more answers, starting with your ${Taxonomy.listText(toAdd.slice(0, 3), "and")}.`;
    } else if (toAdd.length) {
      text += ` Add your ${Taxonomy.listText(toAdd, "and")} for a clearer result.`;
    }
    this.el("results-summary").textContent = text;
  }

  /**
   * The answers the student left out that programs not ruled out yet are waiting on:
   * those most programs wait on first, then in the form's order. A program a rule already
   * rules out doesn't count, since no answer would change it.
   *
   * :return: Words such as "year level" or "family income".
   */
  answersToAdd() {
    const counts = new Map();
    for (const result of this.results.values()) {
      if (result.group === "no") {
        continue;
      }
      const words = new Set(result.checks
        .filter((check) => check.status === "needs-info")
        .map((check) => IskoPage.answerWords(check.rule, this.profile)));
      for (const word of words) {
        counts.set(word, (counts.get(word) || 0) + 1);
      }
    }
    const order = Object.values(IskoPage.ANSWER_WORDS);
    return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || order.indexOf(a) - order.indexOf(b));
  }

  /**
   * The words for each answer a rule can wait on, in the form's order.
   */
  static ANSWER_WORDS = {
    yearLevels: "year level",
    schoolTypes: "school type",
    fields: "course",
    grade: "grade",
    incomeMaxAnnual: "family income",
    province: "province",
    city: "city or municipality",
    citizenship: "citizenship",
    maxAge: "age",
  };

  /**
   * :param rule: The rule waiting on an answer.
   * :param profile: The answers.
   * :return: The answer's words. A place rule waits on the province first, then the city.
   */
  static answerWords(rule, profile) {
    if (rule === "residence") {
      return IskoPage.ANSWER_WORDS[profile.province ? "city" : "province"];
    }
    return IskoPage.ANSWER_WORDS[rule] || rule;
  }

  /**
   * Show how many programs got each stamp, on the tiles above the matches. The search
   * doesn't change these counts: each group's own count says how many it shows.
   *
   * :param byGroup: Map of group id to its results.
   */
  renderTiles(byGroup) {
    const titles = new Map(Taxonomy.RESULT_GROUPS.map((group) => [group.id, group.title]));
    for (const [group, results] of byGroup) {
      this.el(`tile-count-${group}`).textContent = String(results.length);
      this.el(`tile-${group}`).setAttribute("aria-label", `${titles.get(group)}: ${IskoPage.programs(results.length)}`);
    }
    this.el("stamp-tiles").hidden = false;
  }

  /**
   * Show which programs moved to another group since the last check.
   */
  renderChanges() {
    const titles = new Map(Taxonomy.RESULT_GROUPS.map((group) => [group.id, group.title]));
    const items = this.changes.map((change) => this.make("li", "",
      `${change.name} is now in ${titles.get(change.to)} (it was in ${titles.get(change.from)}). ${change.student}`));
    this.el("changes-list").replaceChildren(...items);
    this.el("changes").hidden = items.length === 0;
  }

  /**
   * Press the stamps of the groups whose programs changed, once.
   *
   * :param groups: The group ids.
   */
  thunk(groups) {
    const media = typeof globalThis.matchMedia === "function"
      ? globalThis.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    if (!media || media.matches) {
      return;
    }
    for (const group of groups) {
      const stamp = this.el(`stamp-${group}`);
      if (typeof stamp.animate === "function") {
        stamp.animate([
          {scale: "1.8", opacity: 0},
          {scale: "0.94", opacity: 1, offset: 0.65},
          {scale: "1", opacity: 1},
        ], {duration: 320, easing: "cubic-bezier(.2, .9, .3, 1.2)"});
      }
    }
  }

  /**
   * Show the envelope: each program with its own documents, then the dates and cautions.
   */
  renderEnvelope() {
    const count = this.envelope.length;
    this.el("envelope-count").textContent = IskoPage.programs(count);
    this.el("envelope-empty").hidden = count > 0;
    this.el("envelope-body").hidden = count === 0;
    // The tab bar's envelope shows how many programs are in it.
    const badge = this.el("tab-envelope-count");
    badge.textContent = String(count);
    badge.hidden = count === 0;
    if (count) {
      this.el("tab-envelope").setAttribute("aria-label", `Envelope, ${IskoPage.programs(count)}`);
    } else {
      this.el("tab-envelope").removeAttribute("aria-label");
    }
    this.documentBoxes = new Map();
    this.programParts = new Map();
    if (!count) {
      this.envelopeDocuments = [];
      // The next first program opens by itself again.
      this.openProgram = undefined;
      return;
    }
    const reminder = this.reminder();
    this.el("envelope-reminder").textContent = reminder;
    this.el("envelope-reminder").hidden = !reminder;
    const plan = this.plan();
    this.envelopeDocuments = plan.documents;
    if (this.openProgram && !this.envelope.includes(this.openProgram)) {
      this.openProgram = null;
    }
    const open = this.openProgram === undefined && count === 1 ? this.envelope[0] : this.openProgram;
    const titles = new Map(Taxonomy.RESULT_GROUPS.map((group) => [group.id, group.title]));
    this.el("envelope-programs").replaceChildren(...plan.programs.map((program) => this.renderProgram(program, plan.documents, titles, program.id === open)));
    this.renderReadiness();
    this.el("envelope-dates").replaceChildren(...this.renderDates(plan.dates));
    this.el("envelope-dates-block").hidden = plan.dates.length === 0;
    this.el("envelope-undated").replaceChildren(...plan.undated.map((entry) => this.make("li", "", `${entry.program}: ${entry.timing}`)));
    this.el("envelope-undated-block").hidden = plan.undated.length === 0;
    this.el("envelope-cautions").replaceChildren(...plan.cautions.map((caution) => this.make("li", "", caution.student)));
    this.el("envelope-cautions-block").hidden = plan.cautions.length === 0;
  }

  /**
   * One program in the envelope: a row that opens to the papers it asks for. Opening one
   * closes the others, so the envelope stays short.
   *
   * :param program: The program from the plan.
   * :param documents: The plan's documents, each once, in the order the page lists them.
   * :param titles: Map of result group id to its title.
   * :param open: Whether its papers start open.
   * :return: The list item.
   */
  renderProgram(program, documents, titles, open) {
    const item = this.make("li", "envelope-program");
    const papers = this.make("details", "program-papers");
    papers.open = open;
    const title = this.make("span", "program-title");
    title.append(
      this.make("strong", "program-name", program.name),
      this.make("span", `mini-stamp mini-${program.group || "none"}`, program.group ? titles.get(program.group) : "Not checked yet"),
    );
    const count = this.make("span", "program-count");
    const meta = this.make("span", "program-meta");
    meta.append(this.make("span", "envelope-when", program.application.text), count);
    const summary = this.make("summary", "program-head");
    summary.append(title, meta);
    const body = this.make("div", "program-body");
    const own = documents.filter((document) => program.documents.includes(document.id));
    if (own.length) {
      const list = this.make("ul", "checklist");
      list.append(...own.map((document) => this.renderDocument(document, program.name)));
      body.append(list);
    } else {
      body.append(this.make("p", "envelope-note", "We have no document list for this one: see its official page."));
    }
    if (program.documentNotes) {
      body.append(this.make("p", "envelope-note", program.documentNotes));
    }
    const remove = this.make("button", "envelope-remove", "Take out");
    remove.type = "button";
    remove.setAttribute("aria-label", `Take out ${program.name}`);
    remove.addEventListener("click", this.onEnvelopeRemove.bind(this, program.id));
    body.append(remove);
    papers.append(summary, body);
    papers.addEventListener("toggle", this.onProgramToggle.bind(this, program.id, papers));
    item.append(papers);
    this.programParts.set(program.id, {papers: papers, count: count, documents: program.documents});
    return item;
  }

  /**
   * Keep one program's papers open at a time, and remember which, so it stays open when
   * the envelope is drawn again.
   *
   * :param id: The program id.
   * :param papers: Its details element.
   */
  onProgramToggle(id, papers) {
    if (papers.open) {
      this.openProgram = id;
      for (const [other, parts] of this.programParts) {
        if (other !== id && parts.papers.open) {
          parts.papers.open = false;
        }
      }
    } else if (this.openProgram === id || this.openProgram === undefined) {
      this.openProgram = null;
    }
  }

  /**
   * Take a program out from its row in the envelope. The row goes away with the button,
   * so focus moves to the envelope's heading instead of falling to the page.
   *
   * :param id: The program id.
   */
  onEnvelopeRemove(id) {
    this.updateEnvelope([id], true);
    const heading = this.el("envelope-heading");
    heading.tabIndex = -1;
    heading.focus();
  }

  /**
   * Fill the ring with the share of the envelope's documents ready, and give each program
   * its own count. A document only some students need, such as a PWD ID, counts once it's
   * ticked or once the student's answers say they're in that group.
   */
  renderReadiness() {
    const groups = this.profile ? this.profile.groups : [];
    const count = (ids) => {
      const needed = ids.filter((id) => {
        const group = (DOCUMENT_GUIDE.documents[id] || {}).onlyFor;
        return !group || groups.includes(group) || this.ready.has(id);
      });
      return {needed: needed.length, ready: needed.filter((id) => this.ready.has(id)).length};
    };
    const all = count(this.envelopeDocuments.map((document) => document.id));
    const share = all.needed ? Math.round((100 * all.ready) / all.needed) : 0;
    this.el("ring-done").setAttribute("stroke-dasharray", `${share} 100`);
    this.el("ring-text").textContent = `${share}%`;
    this.el("ready-count").textContent = `${all.ready} of ${all.needed} ready`;
    for (const parts of this.programParts.values()) {
      if (parts.documents.length) {
        const own = count(parts.documents);
        parts.count.textContent = `${own.ready} of ${own.needed} ready`;
      } else {
        parts.count.textContent = "No document list";
      }
    }
  }

  /**
   * The envelope's dates as a calendar list, with a line where today falls: the dates that
   * passed above it, the ones to come below.
   *
   * :param dates: The plan's dates, in order.
   * :return: The list items.
   */
  renderDates(dates) {
    const today = this.make("li", "date-today", `Today, ${Dates.text(this.today())}`);
    const items = [];
    for (const date of dates) {
      if (date.when !== "passed" && !items.includes(today)) {
        items.push(today);
      }
      items.push(this.renderDate(date));
    }
    if (dates.length && !items.includes(today)) {
      items.push(today);
    }
    return items;
  }

  /**
   * One date: a calendar leaf with its month and day, then the date in words and what
   * happens on it.
   *
   * :param date: The date from the plan.
   * :return: The list item.
   */
  renderDate(date) {
    const item = this.make("li", `date when-${date.when}`);
    const leaf = this.make("span", "date-chip");
    leaf.setAttribute("aria-hidden", "true");
    leaf.append(
      this.make("span", "date-month", Dates.shortMonth(date.date)),
      this.make("span", "date-day", String(Number(date.date.slice(8)))),
    );
    const time = this.make("time", "date-full", date.text);
    time.setAttribute("datetime", date.date);
    const tagged = date.when === "passed" || date.when === "soon";
    const label = `${date.program} ${date.kind === "opens" ? "opens" : "deadline"}`;
    // The space keeps the tag a word of its own for screen readers.
    const what = this.make("span", "date-what", tagged ? `${label} ` : label);
    if (tagged) {
      what.append(this.make("span", "date-tag", date.when));
    }
    const body = this.make("span", "date-body");
    body.append(time, what);
    item.append(leaf, body);
    return item;
  }

  /**
   * One document in a program's checklist, with a box to tick when the student has it, and
   * the other programs in the envelope that need the same paper.
   *
   * :param document: The document from the plan.
   * :param program: The name of the program whose checklist this is.
   * :return: The list item.
   */
  renderDocument(document, program) {
    const item = this.make("li", "document");
    const label = this.make("label", "document-name");
    const box = this.make("input", "");
    box.type = "checkbox";
    box.checked = document.ready;
    const old = this.make("p", "document-old", document.old ? `You ticked this on ${Dates.text(document.tickedOn)}. Check it's still current.` : "");
    old.hidden = !document.old;
    box.addEventListener("change", this.onReady.bind(this, document.id, box));
    label.append(box, this.make("span", "", document.name));
    item.append(label, old);
    if (document.onlyFor) {
      // The plan's list is the same for every student, so the assistant can't tell groups
      // from it; the words here say what to do when the group isn't the student's.
      item.append(this.make("p", "document-only", `${document.onlyFor} Skip it if that's not you.`));
    }
    const others = document.neededBy.filter((name) => name !== program);
    if (others.length) {
      item.append(this.make("p", "document-for", `Also for ${Taxonomy.listText(others, "and")}`));
    }
    item.append(this.make("p", "document-where", `Where: ${document.where}`));
    if (document.tip) {
      item.append(this.make("p", "document-tip", `Tip: ${document.tip}`));
    }
    if (!this.documentBoxes.has(document.id)) {
      this.documentBoxes.set(document.id, []);
    }
    this.documentBoxes.get(document.id).push({box: box, old: old});
    return item;
  }

  /**
   * Remember a ticked or unticked document, and show it under every program that needs
   * it. Either way, a note about an old tick no longer applies.
   *
   * :param id: The document id.
   * :param box: The checkbox the student used.
   */
  onReady(id, box) {
    const ready = Boolean(box.checked);
    this.setReady(id, ready);
    for (const copy of this.documentBoxes.get(id) || []) {
      copy.box.checked = ready;
      copy.old.hidden = true;
    }
    this.renderReadiness();
  }
}

// One page object for the whole page: the actions and site.js import this same module.
if (typeof document !== "undefined") {
  App.page = new IskoPage(document);
  App.page.start();
}
