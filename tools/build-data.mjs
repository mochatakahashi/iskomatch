// Checks the scholarship data and the document guide, then writes the module the page loads.
//
// Usage (from the repository root):
//   node tools/build-data.mjs          check the data and write site/js/scholarship-data.js
//   node tools/build-data.mjs --check  check the data and that the module is up to date
//
// The JSON files in site/data/ are the source of truth and are published as open data.
// The page imports the generated module instead of fetching the JSON, so it works the
// same in every browser and in the Node tests.
import { readFile, writeFile } from "node:fs/promises";
import { Taxonomy } from "../site/js/taxonomy.js";
import { Grades } from "../site/js/grades.js";

const ROOT = new URL("../", import.meta.url);
const SCHOLARSHIPS = new URL("site/data/scholarships.json", ROOT);
const DOCUMENTS = new URL("site/data/documents.json", ROOT);
const MODULE = new URL("site/js/scholarship-data.js", ROOT);

/**
 * Collects problems in the data, one line each.
 */
class DataChecker {
  static RULE_KEYS = [
    "yearLevels", "schoolTypes", "schools", "fields", "grade", "incomeMaxAnnual", "residence",
    "citizenship", "maxAge", "requiredGroups", "requiredStrengths", "otherScholarship",
  ];

  static VERIFICATION = ["official", "news", "unofficial", "outdated"];

  /**
   * :param documents: The document guide's documents object.
   */
  constructor(documents) {
    this.documents = documents;
    this.errors = [];
  }

  error(where, message) {
    this.errors.push(`${where}: ${message}`);
  }

  isDate(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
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

  oneOf(where, key, value, allowed) {
    if (!allowed.includes(value)) {
      this.error(where, `${key} is ${JSON.stringify(value)}; use one of ${allowed.join(", ")}`);
    }
  }

  /**
   * Check a rule that is a word ("any", "unknown"...) or a list of ids.
   */
  listRule(where, key, value, words, ids) {
    if (typeof value === "string") {
      this.oneOf(where, `rules.${key}`, value, words);
      return;
    }
    if (!Array.isArray(value) || value.length === 0) {
      this.error(where, `rules.${key} must be ${words.join(" or ")}, or a non-empty list`);
      return;
    }
    for (const item of value) {
      this.oneOf(where, `rules.${key}`, item, ids);
    }
  }

  checkRules(where, rules) {
    if (!rules || typeof rules !== "object") {
      this.error(where, "rules is missing");
      return;
    }
    for (const key of Object.keys(rules)) {
      if (!DataChecker.RULE_KEYS.includes(key)) {
        this.error(where, `rules.${key} is not a known rule`);
      }
    }
    // The engine skips a rule that is not there, as if it had no limit. So every record
    // states each rule, and a forgotten one can't turn into a false "Pasado ka!".
    for (const key of DataChecker.RULE_KEYS) {
      if (key !== "schools" && rules[key] === undefined) {
        this.error(where, `rules.${key} is missing. Give its value, or "unknown" if the provider doesn't say.`);
      }
    }
    const has = (key) => rules[key] !== undefined;
    if (has("yearLevels")) {
      this.listRule(where, "yearLevels", rules.yearLevels, ["any", "unknown"], Taxonomy.ids(Taxonomy.YEAR_LEVELS));
    }
    if (has("schoolTypes")) {
      this.listRule(where, "schoolTypes", rules.schoolTypes, ["any", "unknown"], ["public", "private"]);
    }
    if (has("schools") && rules.schools !== "any") {
      const names = rules.schools && rules.schools.names;
      if (!Array.isArray(names) || names.length === 0 || names.some((name) => typeof name !== "string")) {
        this.error(where, "rules.schools must be \"any\" or {names: [school names]}");
      }
    }
    if (has("fields")) {
      this.listRule(where, "fields", rules.fields, ["any", "unknown"], Taxonomy.ids(Taxonomy.FIELDS));
    }
    if (has("grade")) {
      this.checkGrade(where, rules.grade);
    }
    if (has("incomeMaxAnnual") && typeof rules.incomeMaxAnnual !== "string") {
      if (!(Number.isFinite(rules.incomeMaxAnnual) && rules.incomeMaxAnnual > 0)) {
        this.error(where, "rules.incomeMaxAnnual must be a positive number of pesos a year");
      }
    } else if (has("incomeMaxAnnual")) {
      this.oneOf(where, "rules.incomeMaxAnnual", rules.incomeMaxAnnual, ["none", "unknown"]);
    }
    if (has("residence")) {
      this.checkResidence(where, rules.residence);
    }
    if (has("citizenship")) {
      this.listRule(where, "citizenship", rules.citizenship, ["any", "unknown"], ["filipino"]);
    }
    if (has("maxAge") && typeof rules.maxAge !== "string") {
      if (!(Number.isInteger(rules.maxAge) && rules.maxAge >= 10 && rules.maxAge <= 70)) {
        this.error(where, "rules.maxAge must be a whole number of years");
      }
    } else if (has("maxAge")) {
      this.oneOf(where, "rules.maxAge", rules.maxAge, ["none", "unknown"]);
    }
    if (has("requiredGroups")) {
      this.listRule(where, "requiredGroups", rules.requiredGroups, ["none", "unknown"], Taxonomy.ids(Taxonomy.GROUPS));
    }
    if (has("requiredStrengths")) {
      this.listRule(where, "requiredStrengths", rules.requiredStrengths, ["none"], Taxonomy.ids(Taxonomy.STRENGTHS));
    }
    if (has("otherScholarship")) {
      this.oneOf(where, "rules.otherScholarship", rules.otherScholarship, ["not-allowed", "allowed", "unknown"]);
    }
  }

  checkGrade(where, grade) {
    if (typeof grade === "string") {
      this.oneOf(where, "rules.grade", grade, ["none", "unknown"]);
      return;
    }
    if (!grade || !Taxonomy.GRADE_SCALES.includes(grade.scale)) {
      this.error(where, `rules.grade needs a scale: ${Taxonomy.GRADE_SCALES.join(", ")}`);
      return;
    }
    const value = grade.scale === "1to5" ? grade.max : grade.min;
    const key = grade.scale === "1to5" ? "max" : "min";
    const problem = Grades.validate(grade.scale, value);
    if (problem) {
      this.error(where, `rules.grade.${key}: ${problem}`);
    }
  }

  checkResidence(where, residence) {
    if (typeof residence === "string") {
      this.oneOf(where, "rules.residence", residence, ["none", "unknown"]);
      return;
    }
    const regions = residence && residence.regions;
    const places = residence && residence.places;
    if (!Array.isArray(regions) || !Array.isArray(places) || regions.length + places.length === 0) {
      this.error(where, "rules.residence must be \"none\", \"unknown\" or {regions: [...], places: [...]} with at least one entry");
      return;
    }
    for (const region of regions) {
      this.oneOf(where, "rules.residence.regions", region, Taxonomy.ids(Taxonomy.REGIONS));
    }
  }

  checkRecord(record, index, seen) {
    const where = `scholarships[${index}] ${record.id || "(no id)"}`;
    if (typeof record.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(record.id)) {
      this.error(where, "id must be kebab-case, such as \"ched-merit-scholarship\"");
    } else if (seen.has(record.id)) {
      this.error(where, "id is used twice");
    }
    seen.add(record.id);
    for (const key of ["name", "provider", "summary", "benefits", "sourceNotes"]) {
      this.text(where, record, key);
    }
    this.oneOf(where, "providerType", record.providerType, Taxonomy.ids(Taxonomy.PROVIDER_TYPES));
    this.oneOf(where, "studyIn", record.studyIn, ["philippines", "abroad"]);
    this.oneOf(where, "verification", record.verification, DataChecker.VERIFICATION);
    if (!Array.isArray(record.kinds) || record.kinds.length === 0) {
      this.error(where, "kinds must be a non-empty list");
    } else {
      for (const kind of record.kinds) {
        this.oneOf(where, "kinds", kind, Taxonomy.ids(Taxonomy.KINDS));
      }
    }
    if (!this.isUrl(record.officialUrl)) {
      this.error(where, "officialUrl must be a web address");
    }
    if (!Array.isArray(record.sources) || record.sources.length === 0 || !record.sources.every((url) => this.isUrl(url))) {
      this.error(where, "sources must list at least one web address");
    }
    if (!this.isDate(record.lastChecked)) {
      this.error(where, "lastChecked must be a date like 2026-12-07");
    }
    const application = record.application || {};
    this.oneOf(where, "application.status", application.status, Taxonomy.APPLICATION_STATUSES);
    for (const key of ["opens", "deadline"]) {
      if (application[key] !== null && !this.isDate(application[key])) {
        this.error(where, `application.${key} must be null or a date like 2027-01-31`);
      }
    }
    this.text(`${where} application`, application, "timing");
    this.checkRules(where, record.rules);
    // The page lists this wording under each rule's name, so a misspelled key would hide it.
    for (const [key, value] of Object.entries(record.ruleText || {})) {
      if (!DataChecker.RULE_KEYS.includes(key)) {
        this.error(where, `ruleText.${key} is not a known rule`);
      } else if (typeof value !== "string" || !value.trim()) {
        this.error(where, `ruleText.${key} must be a sentence`);
      }
    }
    for (const group of record.priorityGroups || []) {
      this.oneOf(where, "priorityGroups", group, Taxonomy.ids(Taxonomy.GROUPS));
    }
    for (const document of record.documents || []) {
      if (!Object.hasOwn(this.documents, document)) {
        this.error(where, `documents: "${document}" is not in data/documents.json`);
      }
    }
    if (record.otherRequirements !== undefined && !Array.isArray(record.otherRequirements)) {
      this.error(where, "otherRequirements must be a list of sentences");
    }
  }

  checkDocuments() {
    for (const id of Taxonomy.DOCUMENTS) {
      const entry = this.documents[id];
      if (!entry || !entry.name || !entry.where) {
        this.error(`documents ${id}`, "needs a name and a where");
      }
      if (entry && entry.onlyFor !== undefined) {
        this.oneOf(`documents ${id}`, "onlyFor", entry.onlyFor, Taxonomy.ids(Taxonomy.GROUPS));
      }
    }
    for (const id of Object.keys(this.documents)) {
      if (!Taxonomy.DOCUMENTS.includes(id)) {
        this.error(`documents ${id}`, "add this id to Taxonomy.DOCUMENTS in site/js/taxonomy.js, which sets the checklist order");
      }
    }
  }
}

/**
 * Read, check and write the data module.
 */
class DataBuild {
  static async run(argv) {
    const checkOnly = argv.includes("--check");
    const scholarships = JSON.parse(await readFile(SCHOLARSHIPS, "utf8"));
    const documents = JSON.parse(await readFile(DOCUMENTS, "utf8"));
    const checker = new DataChecker(documents.documents || {});
    checker.checkDocuments();
    const seen = new Set();
    (scholarships.scholarships || []).forEach((record, index) => checker.checkRecord(record, index, seen));
    if (checker.errors.length) {
      for (const line of checker.errors) {
        console.error(`ERROR: ${line}`);
      }
      process.exitCode = 1;
      return;
    }
    const module = DataBuild.moduleText(scholarships, documents);
    let current = "";
    try {
      current = await readFile(MODULE, "utf8");
    } catch {
      current = "";
    }
    const count = scholarships.scholarships.length;
    if (checkOnly) {
      if (current !== module) {
        console.error("ERROR: site/js/scholarship-data.js is out of date. Run: node tools/build-data.mjs");
        process.exitCode = 1;
        return;
      }
      console.log(`OK: ${count} scholarships and ${Object.keys(documents.documents).length} documents check out, and site/js/scholarship-data.js is up to date.`);
      return;
    }
    if (current !== module) {
      await writeFile(MODULE, module);
    }
    console.log(`OK: ${count} scholarships checked. Wrote site/js/scholarship-data.js.`);
  }

  static moduleText(scholarships, documents) {
    return "// Generated by tools/build-data.mjs from site/data/scholarships.json and\n"
      + "// site/data/documents.json. Do not edit: change the JSON and run the build.\n"
      + `export const SCHOLARSHIP_DATA = ${JSON.stringify(scholarships, null, 2)};\n\n`
      + `export const DOCUMENT_GUIDE = ${JSON.stringify(documents, null, 2)};\n`;
  }
}

await DataBuild.run(process.argv.slice(2));
