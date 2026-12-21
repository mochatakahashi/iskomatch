// Checks the no-AI parts of IskoMatch: grade scales, the eligibility check, place names
// and the envelope's plan. Run from the repository root:
//   node --test "site/tests/*.test.mjs"
import assert from "node:assert/strict";
import test from "node:test";
import { IskoPage, ProgramSearch } from "../js/app.js";
import { Eligibility, Places } from "../js/eligibility.js";
import { Grades } from "../js/grades.js";
import { Dates, Plan } from "../js/plan.js";
import { DOCUMENT_GUIDE, SCHOLARSHIP_DATA } from "../js/scholarship-data.js";
import { Taxonomy } from "../js/taxonomy.js";

const RECORDS = SCHOLARSHIP_DATA.scholarships;
const CATALOG = new Map(RECORDS.map((record) => [record.id, record]));

/**
 * Tests of the eligibility engine and the plan builder.
 */
class EngineTest {
  /**
   * A program with no rules, for building small test cases.
   *
   * :param rules: The rules to set.
   * :param extra: Other fields to set.
   * :return: The record.
   */
  static program(rules, extra = {}) {
    return {
      id: "test-program",
      name: "Test Program",
      verification: "official",
      application: {status: "unknown", opens: null, deadline: null, timing: "Not announced."},
      rules: rules,
      ruleText: {},
      documents: [],
      ...extra,
    };
  }

  /**
   * A profile with every answer given.
   *
   * :param changes: Answers to change.
   * :return: The profile.
   */
  static profile(changes = {}) {
    return {...IskoPage.SAMPLE, groups: [], strengths: [], ...changes};
  }

  static testSentences() {
    const amounts = "Priority 1 (per PhilScholar, AY 2025-2026): PHP 20,000 per year at SUCs/LUCs, PHP 27,000 per year at private HEIs. "
      + "Priority 2: PHP 10,000 per year. PWD add-on PHP 10,000 per year. "
      + "One-time PHP 8,000 licensure exam reimbursement (TES-3B). 2026-2027 amounts not confirmed.";
    assert.deepEqual(IskoPage.sentences(amounts), [
      "Priority 1 (per PhilScholar, AY 2025-2026): PHP 20,000 per year at SUCs/LUCs, PHP 27,000 per year at private HEIs.",
      "Priority 2: PHP 10,000 per year.",
      "PWD add-on PHP 10,000 per year.",
      "One-time PHP 8,000 licensure exam reimbursement (TES-3B).",
      "2026-2027 amounts not confirmed.",
    ]);
    assert.deepEqual(IskoPage.sentences("Ask Dr. Cruz at St. Jude. Costs in the U.S. are covered, e.g. Rent. Up to PHP 1.5 million!"), [
      "Ask Dr. Cruz at St. Jude.",
      "Costs in the U.S. are covered, e.g. Rent.",
      "Up to PHP 1.5 million!",
    ]);
    assert.deepEqual(IskoPage.sentences(""), []);
    // No words are lost or changed: every program's text joins back from its sentences.
    for (const record of RECORDS) {
      for (const text of [record.benefits, record.application.timing]) {
        assert.equal(IskoPage.sentences(text).join(" "), text.replace(/\s+/g, " ").trim(), record.id);
      }
    }
  }

  static testSameScaleGrades() {
    const rule = {scale: "1to5", max: 2.0};
    assert.deepEqual(Grades.compare("1to5", 1.75, rule), {status: "pass", converted: false});
    assert.deepEqual(Grades.compare("1to5", 2.0, rule), {status: "pass", converted: false});
    assert.deepEqual(Grades.compare("1to5", 2.25, rule), {status: "almost", converted: false});
    assert.deepEqual(Grades.compare("1to5", 2.5, rule), {status: "fail", converted: false});
    const percent = {scale: "percent", min: 85};
    assert.equal(Grades.compare("percent", 85, percent).status, "pass");
    assert.equal(Grades.compare("percent", 83, percent).status, "almost");
    assert.equal(Grades.compare("percent", 81, percent).status, "fail");
  }

  static testCrossScaleGrades() {
    const rule = {scale: "percent", min: 85};
    // 1.75 stands for 88 to 90; 2.25 for 82 to 84; 2.50 for 79 to 81.
    assert.deepEqual(Grades.compare("1to5", 1.75, rule), {status: "pass", converted: true});
    assert.deepEqual(Grades.compare("1to5", 2.25, rule), {status: "almost", converted: true});
    assert.deepEqual(Grades.compare("1to5", 2.5, rule), {status: "fail", converted: true});
    // 2.10 lies between 2.00 (85 to 87) and 2.25 (82 to 84): it may or may not count.
    assert.deepEqual(Grades.compare("1to5", 2.1, rule), {status: "uncertain", converted: true});
    assert.equal(Grades.validate("1to5", 0.9), "On the 1.0 to 5.0 (1.0 is highest) scale, a grade is between 1 and 5.");
    assert.equal(Grades.validate("percent", 88), "");
  }

  /**
   * The sample student's story: three programs pass, and a lower grade moves Cebuana to
   * "Kaya pa!" with the reason.
   */
  static testSampleStudentStory() {
    const qualify = (profile) => [...Eligibility.matchAll(profile, RECORDS).results.values()]
      .filter((result) => result.group === "qualify").map((result) => result.id).sort();
    assert.deepEqual(qualify(IskoPage.SAMPLE), [
      "cebuana-lhuillier-foundation-college-scholarship",
      "free-tuition-ra-10931",
      "unifast-tertiary-education-subsidy",
    ]);
    const before = Eligibility.matchAll(IskoPage.SAMPLE, RECORDS).results;
    const after = Eligibility.matchAll({...IskoPage.SAMPLE, grade: 2.25}, RECORDS).results;
    const cebuana = after.get("cebuana-lhuillier-foundation-college-scholarship");
    assert.equal(cebuana.group, "almost");
    const grade = cebuana.checks.find((check) => check.rule === "grade");
    assert.equal(grade.status, "almost");
    assert.equal(grade.student, "Needs a general average of 85% or higher. You have 2.25, just short.");
    assert.equal(grade.assistant, "Just below the requirement (a general average of 85% or higher).");
    assert.match(grade.note, /ask your registrar/);
    assert.equal(cebuana.headline.student, `Grade: ${grade.student}`);
    // A near miss leads the headline, but rules that still need checking stay in sight.
    const gbf = after.get("gbf-stem-college-scholarship");
    assert.equal(gbf.group, "almost");
    const open = gbf.checks.filter((check) => check.status === "unknown").length;
    assert.ok(open > 1);
    const gbfGrade = gbf.checks.find((check) => check.rule === "grade");
    assert.equal(gbf.headline.student, `Grade: ${gbfGrade.student} Also, ${open} other rules still need checking on the official page.`);
    assert.equal(gbf.headline.assistant, `Grade: ${gbfGrade.assistant} Also, ${open} other rules still need checking on the official page.`);
    const changes = Eligibility.changes(before, after, new Map(RECORDS.map((record) => [record.id, record.name])));
    const moved = changes.find((change) => change.id === cebuana.id);
    assert.equal(moved.from, "qualify");
    assert.equal(moved.to, "almost");
  }

  /**
   * Rules from unofficial or old pages never reach "Pasado ka!".
   */
  static testUnconfirmedSourcesStopAtCheck() {
    const open = {yearLevels: "any", grade: "none"};
    for (const verification of ["unofficial", "outdated"]) {
      const result = Eligibility.match(EngineTest.profile(), EngineTest.program(open, {verification: verification}));
      assert.equal(result.group, "check", verification);
      assert.match(result.headline.student, /^Source: /);
    }
    assert.equal(Eligibility.match(EngineTest.profile(), EngineTest.program(open, {verification: "news"})).group, "qualify");
    assert.equal(Eligibility.match(EngineTest.profile(), EngineTest.program(open)).group, "qualify");
    // A rule that fails still decides.
    const closed = EngineTest.program({yearLevels: ["4th"]}, {verification: "unofficial"});
    assert.equal(Eligibility.match(EngineTest.profile(), closed).group, "no");
  }

  /**
   * The reason line of "Silipin muna" names an answer to add first, then a specific
   * question, then sums up the rules our data lacks.
   */
  static testCheckHeadlines() {
    const unknown = EngineTest.program({
      citizenship: "unknown", yearLevels: "unknown", fields: "unknown", grade: "unknown", maxAge: "unknown",
    });
    assert.equal(Eligibility.match(EngineTest.profile(), unknown).headline.student,
      "Our data doesn't confirm 5 of its rules yet, such as year level, course and grade. Check the official page.");
    const two = EngineTest.program({citizenship: "unknown", incomeMaxAnnual: "unknown"});
    assert.equal(Eligibility.match(EngineTest.profile(), two).headline.student,
      "Our data doesn't confirm 2 of its rules yet: family income and citizenship. Check the official page.");
    const schools = EngineTest.program({citizenship: "unknown", schools: {names: ["PLM"]}});
    assert.equal(Eligibility.match(EngineTest.profile(), schools).headline.student,
      "School: Only for students of PLM. Check that your school is one of them.");
    const noAge = Eligibility.match(EngineTest.profile({age: null}), EngineTest.program({maxAge: 25, grade: "unknown"}));
    assert.equal(noAge.headline.student, "Age: Add your age to check this.");
  }

  static testIncomeAndAge() {
    const limit = EngineTest.program({incomeMaxAnnual: 300000});
    assert.equal(Eligibility.match(EngineTest.profile({incomeAnnual: 300000}), limit).group, "qualify");
    const near = Eligibility.match(EngineTest.profile({incomeAnnual: 330000}), limit);
    assert.equal(near.group, "almost");
    assert.equal(near.checks[0].assistant, "Slightly above the limit (₱300,000 a year), by 10% or less.");
    assert.equal(Eligibility.match(EngineTest.profile({incomeAnnual: 330001}), limit).group, "no");
    const age = EngineTest.program({maxAge: 25});
    assert.equal(Eligibility.match(EngineTest.profile({age: 24}), age).group, "qualify");
    assert.equal(Eligibility.match(EngineTest.profile({age: 25}), age).group, "check");
    assert.equal(Eligibility.match(EngineTest.profile({age: 26}), age).group, "no");
  }

  /**
   * A city program asks for the city; a province name never matches a city of the same
   * name.
   */
  static testPlaces() {
    assert.deepEqual(Places.split(["Metro Manila", "Quezon City", "City of Manila", "Cebu"]), {
      provinces: ["Metro Manila", "Cebu"],
      cities: ["quezon", "manila"],
    });
    assert.equal(Places.cityKey("QC"), "quezon");
    const city = EngineTest.program({residence: {regions: ["VII"], places: ["Cebu City"]}});
    const inCebu = (changes) => Eligibility.match(EngineTest.profile({province: "Cebu", ...changes}), city);
    assert.equal(inCebu({city: ""}).checks[0].status, "needs-info");
    assert.equal(inCebu({city: "Cebu City"}).group, "qualify");
    assert.equal(inCebu({city: "cebu"}).group, "qualify");
    assert.equal(inCebu({city: "Mandaue City"}).group, "no");
    // A student elsewhere is outside, city or not.
    assert.equal(Eligibility.match(EngineTest.profile({province: "Iloilo", city: ""}), city).group, "no");
    const province = EngineTest.program({residence: {regions: [], places: ["Cebu"]}});
    assert.equal(Eligibility.match(EngineTest.profile({province: "Cebu", city: "Mandaue City"}), province).group, "qualify");
    assert.equal(IskoPage.findProvince("ncr"), "Metro Manila");
    assert.equal(IskoPage.findProvince("province of cebu"), "Cebu");
    assert.equal(IskoPage.findProvince("Atlantis"), null);
  }

  static testApplicationState() {
    const sm = CATALOG.get("sm-foundation-college-scholarship").application;
    assert.deepEqual(Plan.applicationState(sm, "2026-12-07"), {state: "upcoming", text: "Opens Fri, Jan 1, 2027, closes Sun, Jan 31, 2027"});
    assert.deepEqual(Plan.applicationState(sm, "2027-01-01"), {state: "open", text: "Open now, until Sun, Jan 31, 2027"});
    assert.deepEqual(Plan.applicationState(sm, "2027-01-31"), {state: "open", text: "Open now, until Sun, Jan 31, 2027"});
    assert.deepEqual(Plan.applicationState(sm, "2027-02-01"), {state: "closed", text: "Last round closed Sun, Jan 31, 2027"});
    assert.equal(Plan.applicationState({status: "rolling", opens: null, deadline: null}, "2026-12-07").text, "Apply any time");
    // An opening date in the past, with no deadline, never promises that a round is open.
    const opened = {opens: "2026-11-02", deadline: null};
    assert.deepEqual(Plan.applicationState({...opened, status: "closed"}, "2026-12-07"), {state: "closed", text: "The last round has closed"});
    assert.deepEqual(Plan.applicationState({...opened, status: "unknown"}, "2026-12-07"), {state: "unknown", text: "Opened Mon, Nov 2, 2026, deadline not announced"});
    assert.deepEqual(Plan.applicationState({...opened, status: "open"}, "2026-12-07"), {state: "open", text: "Open now"});
    assert.equal(Dates.text("2026-12-07"), "Mon, Dec 7, 2026");
    assert.equal(Dates.isoDay(new Date(2027, 0, 9, 23, 59)), "2027-01-09");
  }

  /**
   * The plan lists each document once with every program that needs it, most needed
   * first, and the dates in order.
   */
  static testPlanMergesDocuments() {
    const ids = [
      "unifast-tertiary-education-subsidy",
      "sm-foundation-college-scholarship",
      "cebuana-lhuillier-foundation-college-scholarship",
      "dr-pio-valenzuela-scholarship",
    ];
    const results = Eligibility.matchAll(IskoPage.SAMPLE, RECORDS).results;
    // A tick from May is about seven months old; one from before tick dates were kept has
    // no date.
    const ticks = new Map([["psa-birth-certificate", "2026-05-01"], ["grades-report", "2026-11-30"], ["id-photo", null]]);
    const plan = Plan.build(ids, CATALOG, results, DOCUMENT_GUIDE.documents, "2026-12-07", ticks);
    // Worked out from the data: every document id once, with the programs that list it.
    const expected = new Map();
    for (const id of ids) {
      for (const document of CATALOG.get(id).documents) {
        expected.set(document, [...(expected.get(document) || []), CATALOG.get(id).name]);
      }
    }
    assert.equal(plan.documents.length, expected.size);
    for (const document of plan.documents) {
      assert.deepEqual(document.neededBy, expected.get(document.id));
      assert.equal(document.name, DOCUMENT_GUIDE.documents[document.id].name);
      assert.equal(document.ready, ticks.has(document.id));
      assert.equal(document.tickedOn, ticks.get(document.id) || null);
      assert.equal(document.old, document.id === "psa-birth-certificate", document.id);
    }
    assert.equal(plan.documents.filter((document) => document.ready).length, ticks.size);
    assert.equal(Dates.month("2027-09-17"), "September 2027");
    assert.equal(Dates.isDate("2026-12-07"), true);
    assert.equal(Dates.isDate("Dec 7"), false);
    assert.equal(Dates.isDate(20261207), false);
    // Documents for everyone come first, then those only some groups need.
    const forSome = plan.documents.map((document) => Boolean(document.onlyFor));
    assert.deepEqual(forSome, [...forSome].sort((a, b) => Number(a) - Number(b)));
    assert.equal(plan.documents.find((document) => document.id === "pwd-id").onlyFor, "Only for students with disabilities.");
    assert.equal(plan.documents.find((document) => document.id === "valid-id").onlyFor, "");
    for (let i = 1; i < plan.documents.length; i += 1) {
      const [before, after] = [plan.documents[i - 1], plan.documents[i]];
      if (forSome[i - 1] === forSome[i]) {
        assert.ok(before.neededBy.length >= after.neededBy.length);
      }
    }
    const dates = plan.dates.map((date) => date.date);
    assert.deepEqual(dates, [...dates].sort());
    assert.deepEqual(plan.dates.map((date) => date.when), ["passed", "passed", "soon", "later"]);
    assert.deepEqual(plan.undated.map((entry) => entry.program), [
      CATALOG.get("unifast-tertiary-education-subsidy").name,
      CATALOG.get("cebuana-lhuillier-foundation-college-scholarship").name,
    ]);
  }

  /**
   * The envelope warns about programs that do not allow another scholarship, and about
   * programs the check says do not fit.
   */
  static testPlanCautions() {
    const exclusive = RECORDS.filter((record) => record.rules.otherScholarship === "not-allowed").slice(0, 2);
    assert.equal(exclusive.length, 2, "The data needs two programs that do not allow another scholarship.");
    const ids = exclusive.map((record) => record.id);
    const results = Eligibility.matchAll({...IskoPage.SAMPLE, hasScholarship: true}, RECORDS).results;
    const cautions = Plan.cautions(ids, CATALOG, results);
    const pair = cautions.find((caution) => caution.student.includes("each say you can't hold another scholarship"));
    assert.ok(pair, JSON.stringify(cautions));
    for (const caution of cautions) {
      assert.ok(!caution.assistant.includes("1.75"));
      assert.ok(!caution.assistant.includes("250,000"));
    }
  }

  /**
   * Rules last checked more than a year ago may have changed, so they stop at Silipin
   * muna and say when we checked. Without today's date nothing changes.
   */
  static testOldDataStopsAtCheck() {
    const program = EngineTest.program({}, {lastChecked: "2025-12-06"});
    assert.equal(Eligibility.match(IskoPage.SAMPLE, program).group, "qualify");
    assert.equal(Eligibility.match(IskoPage.SAMPLE, program, "2026-12-06").group, "qualify");
    const old = Eligibility.match(IskoPage.SAMPLE, program, "2026-12-07");
    assert.equal(old.group, "check");
    assert.equal(old.headline.student, "Source: We last checked these rules on Sat, Dec 6, 2025, more than a year ago, so they may have changed. Check the official page.");
    // An unofficial source says so once, not twice.
    const unofficial = Eligibility.match(IskoPage.SAMPLE, {...program, verification: "unofficial"}, "2026-12-07");
    assert.equal(unofficial.checks.filter((check) => check.rule === "source").length, 1);
    // Two years on, none of the sample student's programs is Pasado ka!
    const later = Eligibility.matchAll(IskoPage.SAMPLE, RECORDS, "2028-12-07").results;
    assert.equal([...later.values()].filter((result) => result.group === "qualify").length, 0);
  }

  /**
   * When a round has closed, the next one is guessed a year later. A student who will
   * likely have moved past the year levels it takes by then is told so.
   */
  static testMissedRounds() {
    const today = "2026-12-07";
    const grade12 = {...IskoPage.SAMPLE, yearLevel: "grade-12"};
    const dost = CATALOG.get("dost-sei-undergraduate-merit-ra7687");
    const missed = Eligibility.match(grade12, dost, today).warnings;
    assert.deepEqual(missed.map((warning) => warning.student), [
      "You'll likely miss the next round. The last one closed Thu, Sep 17, 2026, and it takes only incoming freshmen. If the next one closes around September 2027, you'll have moved up a year by then.",
    ]);
    assert.equal(missed[0].assistant, "The student will likely miss the next round. The last one closed Thu, Sep 17, 2026, and it takes only incoming freshmen. If the next one closes around September 2027, the student will have moved up a year by then.");
    // Without today's date there is no guess.
    assert.deepEqual(Eligibility.match(grade12, dost).warnings, []);
    // CHED Merit closed Jul 31: its next round would close before the student moves up.
    assert.deepEqual(Eligibility.match(grade12, CATALOG.get("ched-merit-scholarship-cmsp"), today).warnings, []);
    assert.deepEqual(Eligibility.match({...IskoPage.SAMPLE, yearLevel: "2nd"}, CATALOG.get("dost-sei-jlss"), today).warnings, []);
    // A student the year level already leaves out gets no second warning about it.
    assert.deepEqual(Eligibility.match({...IskoPage.SAMPLE, yearLevel: "1st"}, dost, today).warnings, []);
    // Years after the last round, the guess is its next anniversary.
    const fourth = {...IskoPage.SAMPLE, yearLevel: "4th"};
    const autumn = EngineTest.program({yearLevels: ["4th"]}, {application: {status: "closed", opens: null, deadline: "2023-10-01", timing: ""}});
    const late = Eligibility.match(fourth, autumn, today).warnings;
    assert.equal(late.length, 1);
    assert.match(late[0].student, /takes only 4th-year students\. If the next one closes around October 2027, you'll have moved up a year by then\.$/);
    const spring = {...autumn, application: {...autumn.application, deadline: "2023-03-01"}};
    assert.deepEqual(Eligibility.match(fourth, spring, today).warnings, []);
    // The envelope lists it under Watch out, with the program's name.
    const cautions = Plan.cautions([dost.id], CATALOG, Eligibility.matchAll(grade12, RECORDS, today).results);
    assert.ok(cautions.some((caution) => caution.student === `${dost.name}: ${missed[0].student}`), JSON.stringify(cautions));
    assert.equal(Dates.addYears("2024-02-29", 1), "2025-02-28");
    assert.equal(Dates.addYears("2026-09-17", 1), "2027-09-17");
  }

  /**
   * The search ignores case and accents, and each word typed must begin a word of the
   * program. The filters keep programs by their dates and by who gives them, and every
   * provider type is under exactly one "Who gives it" choice.
   */
  static testSearch() {
    assert.deepEqual(ProgramSearch.words(" Türkiye, DOST-SEI (RA 7687) Niño "), ["turkiye", "dost", "sei", "ra", "7687", "nino"]);
    const any = {words: [], when: "any", provider: "any"};
    const find = (text) => ({...any, words: ProgramSearch.words(text)});
    const today = "2026-12-07";
    const mext = CATALOG.get("mext-undergraduate-japan");
    assert.equal(ProgramSearch.active(any), false);
    assert.equal(ProgramSearch.active(find("jap")), true);
    assert.equal(ProgramSearch.matches(mext, find("JAP"), today), true);
    assert.equal(ProgramSearch.matches(mext, find("apan"), today), false);
    assert.equal(ProgramSearch.matches(mext, find("japan mext"), today), true);
    assert.equal(ProgramSearch.matches(mext, find("japan dost"), today), false);
    assert.equal(ProgramSearch.matches(mext, {...any, provider: "foreign"}, today), true);
    assert.equal(ProgramSearch.matches(mext, {...any, provider: "national"}, today), false);
    assert.equal(ProgramSearch.inName(mext, find("mext")), true);
    assert.equal(ProgramSearch.inName(mext, find("embassy")), false);
    // SM opens Jan 1, 2027 and closes Jan 31.
    const sm = CATALOG.get("sm-foundation-college-scholarship");
    const soon = {...any, when: "open-soon"};
    assert.equal(ProgramSearch.matches(sm, soon, today), true);
    assert.equal(ProgramSearch.matches(sm, soon, "2027-01-15"), true);
    assert.equal(ProgramSearch.matches(sm, soon, "2027-02-01"), false);
    for (const type of Taxonomy.ids(Taxonomy.PROVIDER_TYPES)) {
      assert.equal(Taxonomy.PROVIDER_GROUPS.filter((choice) => choice.types.includes(type)).length, 1, type);
    }
  }
}

test("long paragraphs split into sentences, never after an abbreviation", EngineTest.testSentences);
test("grades on the same scale compare exactly", EngineTest.testSameScaleGrades);
test("grades on different scales convert, and close cases stay uncertain", EngineTest.testCrossScaleGrades);
test("the sample student qualifies for three programs, and a lower grade moves one", EngineTest.testSampleStudentStory);
test("rules from unofficial or old pages never reach Pasado ka!", EngineTest.testUnconfirmedSourcesStopAtCheck);
test("Silipin muna names the most useful reason", EngineTest.testCheckHeadlines);
test("income and age limits have clear edges", EngineTest.testIncomeAndAge);
test("cities and provinces match by their own names", EngineTest.testPlaces);
test("application dates decide over the status word", EngineTest.testApplicationState);
test("the plan lists each document once, with the programs that need it", EngineTest.testPlanMergesDocuments);
test("the envelope warns about programs that exclude another scholarship", EngineTest.testPlanCautions);
test("the search matches word starts, and the filters keep programs by date and provider", EngineTest.testSearch);
test("rules last checked more than a year ago stop at Silipin muna", EngineTest.testOldDataStopsAtCheck);
test("a student who will likely miss the next round is told so", EngineTest.testMissedRounds);
