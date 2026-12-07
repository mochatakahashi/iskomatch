// The eligibility check: compares one student with one scholarship's published rules.
// It runs on the page, with no AI. Each rule gets a status and two explanations:
//   - "student": shown on the page to the student, and may include their own grade,
//     income, age and city;
//   - "assistant": for the AI assistant, and never includes those private values.
// The result group follows from the statuses:
//   qualify: every rule we can check passes;
//   almost:  exactly one rule is missed by a little (and nothing else fails);
//   check:   a rule isn't confirmed in our data, depends on the school, needs a detail
//            the student left out, or was last checked more than a year ago;
//   no:      a rule clearly leaves the student out, or two rules are missed.
import { Grades } from "./grades.js";
import { Dates } from "./plan.js";
import { Taxonomy } from "./taxonomy.js";

/**
 * Matches a student profile against scholarships.
 */
export class Eligibility {
  /**
   * The rules, in the order the page lists them.
   */
  static RULES = [
    "citizenship", "yearLevels", "schoolTypes", "schools", "fields", "grade",
    "incomeMaxAnnual", "residence", "maxAge", "requiredGroups", "requiredStrengths",
  ];

  static LABELS = {
    citizenship: "Citizenship",
    yearLevels: "Year level",
    schoolTypes: "School type",
    schools: "School",
    fields: "Course",
    grade: "Grade",
    incomeMaxAnnual: "Family income",
    residence: "Where you live",
    maxAge: "Age",
    requiredGroups: "Who it's for",
    requiredStrengths: "Strengths",
    source: "Source",
  };

  /**
   * Rules we only found on unofficial or old pages. Such a program can reach "check" at
   * best, never "qualify", until someone confirms its rules on the official page.
   */
  static SOURCE_TEXT = {
    unofficial: "These rules come from unofficial pages, so we can't confirm them yet. Check the official page.",
    outdated: "These rules are from an earlier round and may have changed. Check the official page for this year's rules.",
  };

  /**
   * Rules last checked more than this many days ago may have changed: such a program
   * reaches Silipin muna at best.
   */
  static STALE_DAYS = 365;

  /**
   * The day, as "MM-DD", by which a student has moved up a year: most colleges start
   * their school year in August.
   */
  static MOVE_UP = "08-01";

  /**
   * A family income up to this much over the limit counts as "almost".
   */
  static INCOME_NEAR_RATIO = 1.10;

  static PESO = new Intl.NumberFormat("en-PH", {style: "currency", currency: "PHP", maximumFractionDigits: 0});

  /**
   * Check one scholarship for one student.
   *
   * :param profile: The student's answers (see IskoPage.readProfile).
   * :param scholarship: One record from the scholarship data.
   * :param today: Today's date, such as "2026-12-07", or null to leave out what depends
   *   on it: rules last checked over a year ago, and rounds the student will likely miss.
   * :return: {id, group, checks, headline, warnings}.
   */
  static match(profile, scholarship, today = null) {
    const checks = [];
    const rules = scholarship.rules || {};
    for (const name of Eligibility.RULES) {
      const value = rules[name];
      if (value === undefined || value === "any" || value === "none") {
        continue;
      }
      const check = value === "unknown"
        ? Eligibility.unconfirmed(name)
        : Eligibility.checkRule(name, value, profile, scholarship);
      if (check) {
        checks.push(check);
      }
    }
    const source = Eligibility.checkSource(scholarship, today);
    if (source) {
      checks.push(source);
    }
    const group = Eligibility.groupOf(checks);
    return {
      id: scholarship.id,
      group: group,
      checks: checks,
      headline: Eligibility.headline(group, checks),
      warnings: Eligibility.warnings(profile, scholarship, today),
    };
  }

  /**
   * Check a list of scholarships, leaving out those outside the student's study place.
   *
   * :param profile: The student's answers.
   * :param scholarships: The scholarship records.
   * :param today: Today's date, or null; see match().
   * :return: {results: Map of id to result, hidden: how many were left out by place}.
   */
  static matchAll(profile, scholarships, today = null) {
    const results = new Map();
    let hidden = 0;
    for (const scholarship of scholarships) {
      if (!Eligibility.inStudyPlace(profile.studyIn, scholarship.studyIn)) {
        hidden += 1;
        continue;
      }
      results.set(scholarship.id, Eligibility.match(profile, scholarship, today));
    }
    return {results: results, hidden: hidden};
  }

  /**
   * Tell whether a scholarship is in the place the student wants to study.
   *
   * :param wanted: "philippines", "abroad" or "both".
   * :param offered: The scholarship's studyIn.
   * :return: True when it should be shown.
   */
  static inStudyPlace(wanted, offered) {
    return !wanted || wanted === "both" || wanted === offered;
  }

  /**
   * Work out the result group from the rule statuses.
   *
   * :param checks: The rule checks.
   * :return: "qualify", "almost", "check" or "no".
   */
  static groupOf(checks) {
    const count = (status) => checks.filter((check) => check.status === status).length;
    if (count("fail") > 0 || count("almost") > 1) {
      return "no";
    }
    if (count("almost") === 1) {
      return "almost";
    }
    if (count("unknown") > 0 || count("needs-info") > 0) {
      return "check";
    }
    return "qualify";
  }

  /**
   * Write the one-line reason for a result, for the student and for the assistant.
   *
   * :param group: The result group.
   * :param checks: The rule checks.
   * :return: {student, assistant}.
   */
  static headline(group, checks) {
    let key = null;
    if (group === "qualify") {
      const count = checks.length;
      const text = count === 0
        ? "This program has no rules we can check here."
        : `You meet all ${count} ${count === 1 ? "rule" : "rules"} we can check.`;
      return {student: text, assistant: text.replace("You meet", "The student meets")};
    }
    if (group === "almost") {
      key = checks.find((check) => check.status === "almost");
      // The near miss leads, but rules that still need checking must not drop out of sight:
      // the student could read "just short" as "in, once my grade is up".
      const open = checks.filter((check) => check.status === "unknown").length;
      if (open > 0) {
        const also = ` Also, ${open === 1 ? "1 other rule still needs" : `${open} other rules still need`} checking on the official page.`;
        return {
          student: `${key.label}: ${key.student}${also}`,
          assistant: `${key.label}: ${key.assistant}${also}`,
        };
      }
    } else if (group === "check") {
      // An answer to add comes first, then a specific question, such as the school list.
      key = checks.find((check) => check.status === "needs-info")
        || checks.find((check) => check.status === "unknown" && !check.unconfirmed);
      const open = checks.filter((check) => check.unconfirmed);
      if (!key && open.length === 1) {
        key = open[0];
      } else if (!key) {
        return Eligibility.unconfirmedHeadline(open);
      }
    } else {
      key = checks.find((check) => check.status === "fail");
      if (!key) {
        const misses = checks.filter((check) => check.status === "almost");
        const labels = misses.map((check) => check.label.toLowerCase());
        const text = `Two rules are just out of reach: ${Taxonomy.listText(labels, "and")}.`;
        return {student: text, assistant: text};
      }
    }
    return {
      student: `${key.label}: ${key.student}`,
      assistant: `${key.label}: ${key.assistant}`,
    };
  }

  /**
   * The rules our data is missing most often matter most to name first.
   */
  static UNCONFIRMED_ORDER = [
    "yearLevels", "fields", "grade", "incomeMaxAnnual", "schoolTypes", "residence", "maxAge",
    "requiredGroups", "citizenship",
  ];

  /**
   * Sum up several rules our data does not confirm, naming the main ones.
   *
   * :param open: The unconfirmed checks, more than one.
   * :return: {student, assistant}.
   */
  static unconfirmedHeadline(open) {
    const order = Eligibility.UNCONFIRMED_ORDER;
    const rank = (check) => (order.includes(check.rule) ? order.indexOf(check.rule) : order.length);
    const labels = [...open].sort((a, b) => rank(a) - rank(b)).map((check) => check.label.toLowerCase());
    const named = labels.length > 3
      ? `${labels.length} of its rules yet, such as ${Taxonomy.listText(labels.slice(0, 3), "and")}`
      : `${labels.length} of its rules yet: ${Taxonomy.listText(labels, "and")}`;
    const text = `Our data doesn't confirm ${named}. Check the official page.`;
    return {student: text, assistant: text};
  }

  /**
   * List what the student should know even when they qualify.
   *
   * :param profile: The student's answers.
   * :param scholarship: The scholarship record.
   * :param today: Today's date, or null to leave out the next round.
   * :return: Warnings as {student, assistant} pairs.
   */
  static warnings(profile, scholarship, today = null) {
    const warnings = [];
    const missed = Eligibility.missedRound(profile, scholarship, today);
    if (missed) {
      warnings.push(missed);
    }
    const rules = scholarship.rules || {};
    if (rules.otherScholarship === "not-allowed" && profile.hasScholarship) {
      const text = "doesn't allow holding another scholarship at the same time.";
      warnings.push({
        student: `You already have a scholarship, and this one ${text}`,
        assistant: `The student already has a scholarship, and this one ${text}`,
      });
    }
    return warnings;
  }

  /**
   * When a program's last round has closed, guess that the next one closes a year after
   * it, and warn a student who will likely have moved past the year levels it takes by
   * then. Only a guess: providers move their dates.
   *
   * :param profile: The student's answers.
   * :param scholarship: The scholarship record.
   * :param today: Today's date, or null.
   * :return: The warning as {student, assistant}, or null.
   */
  static missedRound(profile, scholarship, today) {
    const levels = (scholarship.rules || {}).yearLevels;
    const deadline = (scholarship.application || {}).deadline;
    if (!today || !deadline || deadline >= today || !Array.isArray(levels) || !levels.includes(profile.yearLevel)) {
      return null;
    }
    let next = deadline;
    while (next < today) {
      next = Dates.addYears(next, 1);
    }
    let level = profile.yearLevel;
    let moves = 0;
    for (let year = Number(today.slice(0, 4)); year <= Number(next.slice(0, 4)); year += 1) {
      const moveUp = `${year}-${Eligibility.MOVE_UP}`;
      if (moveUp > today && moveUp <= next) {
        level = level ? Taxonomy.NEXT_YEAR[level] : null;
        moves += 1;
      }
    }
    if (level && levels.includes(level)) {
      return null;
    }
    const short = (id) => Taxonomy.label(Taxonomy.YEAR_LEVELS, id, "short");
    const takes = `The last one closed ${Dates.text(deadline)}, and it takes only ${Taxonomy.listText(levels.map(short), "and")}.`;
    const moved = moves === 1 ? "a year" : `${moves} years`;
    const then = `If the next one closes around ${Dates.month(next)},`;
    return {
      student: `You'll likely miss the next round. ${takes} ${then} you'll have moved up ${moved} by then.`,
      assistant: `The student will likely miss the next round. ${takes} ${then} the student will have moved up ${moved} by then.`,
    };
  }

  /**
   * Whether a program's rules were last checked more than a year ago.
   *
   * :param scholarship: The scholarship record.
   * :param today: Today's date, or null.
   * :return: True when they may have changed since.
   */
  static isStale(scholarship, today) {
    return Boolean(today && scholarship.lastChecked)
      && Dates.daysBetween(scholarship.lastChecked, today) > Eligibility.STALE_DAYS;
  }

  /**
   * A check that holds back a program whose rules we only found on unofficial or old
   * pages, or last checked more than a year ago.
   *
   * :param scholarship: The scholarship record.
   * :param today: Today's date, or null.
   * :return: The check, or null when the rules come from the provider or the news and
   *   were checked within the year.
   */
  static checkSource(scholarship, today = null) {
    const text = Eligibility.SOURCE_TEXT[scholarship.verification];
    if (text) {
      return Eligibility.check("source", "unknown", text, text);
    }
    if (Eligibility.isStale(scholarship, today)) {
      const old = `We last checked these rules on ${Dates.text(scholarship.lastChecked)}, more than a year ago, so they may have changed. Check the official page.`;
      return Eligibility.check("source", "unknown", old, old);
    }
    return null;
  }

  /**
   * A check for a rule our data could not confirm.
   *
   * :param name: The rule name.
   * :return: The check.
   */
  static unconfirmed(name) {
    const text = "Not confirmed in our data yet. Check the official page.";
    return {...Eligibility.check(name, "unknown", text, text), unconfirmed: true};
  }

  /**
   * Build one check.
   *
   * :param rule: The rule name.
   * :param status: "pass", "almost", "fail", "unknown" or "needs-info".
   * :param student: The explanation for the page.
   * :param assistant: The explanation for the assistant, with no private values.
   * :param note: An extra line for both, or "".
   * :return: The check.
   */
  static check(rule, status, student, assistant, note = "") {
    return {
      rule: rule,
      label: Eligibility.LABELS[rule],
      status: status,
      student: student,
      assistant: assistant,
      note: note,
    };
  }

  /**
   * Run the check for one rule.
   *
   * :param name: The rule name.
   * :param value: The rule's value from the data.
   * :param profile: The student's answers.
   * :param scholarship: The whole record, for its rule wording.
   * :return: The check, or null when the rule has nothing to check.
   */
  static checkRule(name, value, profile, scholarship) {
    const wording = (scholarship.ruleText || {})[name] || "";
    switch (name) {
      case "citizenship":
        return Eligibility.checkCitizenship(value, profile);
      case "yearLevels":
        return Eligibility.checkYearLevel(value, profile);
      case "schoolTypes":
        return Eligibility.checkSchoolType(value, profile, wording);
      case "schools":
        return Eligibility.checkSchools(value);
      case "fields":
        return Eligibility.checkField(value, profile, wording);
      case "grade":
        return Eligibility.checkGrade(value, profile);
      case "incomeMaxAnnual":
        return Eligibility.checkIncome(value, profile);
      case "residence":
        return Eligibility.checkResidence(value, profile, wording);
      case "maxAge":
        return Eligibility.checkAge(value, profile);
      case "requiredGroups":
        return Eligibility.checkGroups(value, profile);
      case "requiredStrengths":
        return Eligibility.checkStrengths(value, profile);
      default:
        return null;
    }
  }

  /**
   * Ask the student for a detail they left out.
   *
   * :param rule: The rule name.
   * :param what: What to add, such as "your age".
   * :return: The check.
   */
  static needsInfo(rule, what) {
    return Eligibility.check(rule, "needs-info", `Add ${what} to check this.`, "Not given in the form, so this can't be checked yet.");
  }

  static checkCitizenship(allowed, profile) {
    if (!profile.citizenship) {
      return Eligibility.needsInfo("citizenship", "your citizenship");
    }
    const filipino = profile.citizenship === "filipino" || profile.citizenship === "dual";
    if (allowed.includes("filipino") && filipino) {
      return Eligibility.check("citizenship", "pass", "Open to Filipino citizens.", "Meets the rule (Filipino citizens).");
    }
    return Eligibility.check("citizenship", "fail", "Only for Filipino citizens.", "Only for Filipino citizens.");
  }

  static checkYearLevel(levels, profile) {
    if (!profile.yearLevel) {
      return Eligibility.needsInfo("yearLevels", "your year level");
    }
    const short = (id) => Taxonomy.label(Taxonomy.YEAR_LEVELS, id, "short");
    if (levels.includes(profile.yearLevel)) {
      const text = `Open to ${short(profile.yearLevel)}.`;
      return Eligibility.check("yearLevels", "pass", text, text);
    }
    const next = Taxonomy.NEXT_YEAR[profile.yearLevel];
    if (next && levels.includes(next)) {
      return Eligibility.check("yearLevels", "almost",
        `Open to ${short(next)}, so you can apply next school year.`,
        `Open to ${short(next)}, so the student can apply next school year.`);
    }
    const text = `Only for ${Taxonomy.listText(levels.map(short))}.`;
    return Eligibility.check("yearLevels", "fail", text, text);
  }

  static checkSchoolType(types, profile, wording) {
    if (!profile.schoolType) {
      return Eligibility.needsInfo("schoolTypes", "your school type");
    }
    const names = Taxonomy.listText(types.map((id) => id === "public" ? "public" : "private"));
    const note = wording ? `Their wording: ${wording}` : "";
    if (profile.schoolType === "undecided") {
      return Eligibility.check("schoolTypes", "pass",
        `Open if you enroll in a ${names} school.`,
        `Open if the student enrolls in a ${names} school (not enrolled yet).`, note);
    }
    if (types.includes(profile.schoolType)) {
      const text = `Open to students of ${names} schools.`;
      return Eligibility.check("schoolTypes", "pass", text, text, note);
    }
    const text = `Only for students of ${names} schools.`;
    return Eligibility.check("schoolTypes", "fail", text, text, note);
  }

  static checkSchools(value) {
    const names = Array.isArray(value.names) ? value.names : [];
    const text = names.length
      ? `Only for students of ${Taxonomy.listText(names)}. Check that your school is one of them.`
      : "Only for students of partner schools. Check the official list.";
    return Eligibility.check("schools", "unknown", text, text);
  }

  static checkField(fields, profile, wording) {
    if (!profile.field) {
      return Eligibility.needsInfo("fields", "your course");
    }
    const label = (id) => Taxonomy.label(Taxonomy.FIELDS, id).toLowerCase();
    const note = wording ? `Check that your exact course is on their list: ${wording}` : "";
    if (fields.includes(profile.field)) {
      const text = `Open to ${label(profile.field)} courses.`;
      return Eligibility.check("fields", "pass", text, text, note);
    }
    const text = `Only for ${Taxonomy.listText(fields.map(label))} courses.`;
    return Eligibility.check("fields", "fail", text, text, note);
  }

  static checkGrade(rule, profile) {
    if (profile.grade === null || profile.grade === undefined || !profile.gradeScale) {
      return Eligibility.needsInfo("grade", "your grade and your school's grading scale");
    }
    const need = Grades.describeRule(rule);
    const have = Grades.format(profile.gradeScale, profile.grade);
    const compared = Grades.compare(profile.gradeScale, profile.grade, rule);
    const note = compared.converted
      ? "We converted between grading scales with a common table. Your school's own conversion decides, so ask your registrar."
      : "";
    const Need = need.charAt(0).toUpperCase() + need.slice(1);
    switch (compared.status) {
      case "pass":
        return Eligibility.check("grade", "pass", `Needs ${need}. You have ${have}.`,
          `Meets the requirement (${need}).`, note);
      case "almost":
        return Eligibility.check("grade", "almost", `Needs ${need}. You have ${have}, just short.`,
          `Just below the requirement (${need}).`, note);
      case "fail":
        return Eligibility.check("grade", "fail", `Needs ${need}. You have ${have}.`,
          `Below the requirement (${need}).`, note);
      default:
        return Eligibility.check("grade", "unknown",
          `${Need}. Your ${have} may or may not count: it depends on how your school converts grades.`,
          `Too close to call: it depends on how the student's school converts grades (${need}).`, note);
    }
  }

  static checkIncome(limit, profile) {
    if (profile.incomeAnnual === null || profile.incomeAnnual === undefined) {
      return Eligibility.needsInfo("incomeMaxAnnual", "your family's yearly income");
    }
    const cap = `${Eligibility.PESO.format(limit)} a year`;
    const have = Eligibility.PESO.format(profile.incomeAnnual);
    if (profile.incomeAnnual <= limit) {
      return Eligibility.check("incomeMaxAnnual", "pass", `Up to ${cap}. Your family's is ${have}.`,
        `Within the limit (${cap}).`);
    }
    if (profile.incomeAnnual <= limit * Eligibility.INCOME_NEAR_RATIO) {
      const over = Math.round(((profile.incomeAnnual - limit) / limit) * 100);
      return Eligibility.check("incomeMaxAnnual", "almost",
        `Up to ${cap}. Your family's is ${have}, about ${Math.max(over, 1)}% over. Ask them whether they look at other factors.`,
        `Slightly above the limit (${cap}), by 10% or less.`);
    }
    return Eligibility.check("incomeMaxAnnual", "fail", `Up to ${cap}. Your family's is ${have}.`,
      `Above the limit (${cap}).`);
  }

  static checkResidence(rule, profile, wording) {
    const places = Array.isArray(rule.places) ? rule.places : [];
    const regions = Array.isArray(rule.regions) ? rule.regions : [];
    const note = wording ? `Also: ${wording}` : "";
    if (!profile.province) {
      return Eligibility.needsInfo("residence", "your province");
    }
    const area = places.length
      ? Taxonomy.listText(places)
      : Taxonomy.listText(regions.map((id) => Taxonomy.label(Taxonomy.REGIONS, id)));
    const inside = (student, assistant) => Eligibility.check("residence", "pass", student, assistant, note);
    const outside = () => Eligibility.check("residence", "fail", `Only for residents of ${area}.`,
      `Outside the program's area (${area}).`, note);
    const region = Taxonomy.regionOf(profile.province);
    if (places.length) {
      const split = Places.split(places);
      const cityMatch = profile.city && split.cities.includes(Places.cityKey(profile.city));
      const provinceMatch = split.provinces.includes(profile.province);
      if (cityMatch || provinceMatch) {
        return inside(`For residents of ${area}. That's where you live.`, `Within the program's area (${area}).`);
      }
      // A city program in the student's province or region: the city decides.
      const cityProgramNearby = split.cities.length > 0 && (regions.length === 0 || regions.includes(region));
      if (!profile.city && cityProgramNearby) {
        return Eligibility.needsInfo("residence", "your city or municipality");
      }
      return outside();
    }
    if (regions.length) {
      if (region === null) {
        return Eligibility.check("residence", "unknown",
          `For residents of ${area}. Check whether your province counts.`,
          `Can't tell whether the student's province is in the program's area (${area}).`, note);
      }
      if (regions.includes(region)) {
        return inside(`For residents of ${area}. That's where you live.`, `Within the program's area (${area}).`);
      }
      return outside();
    }
    return null;
  }

  static checkAge(limit, profile) {
    if (profile.age === null || profile.age === undefined) {
      return Eligibility.needsInfo("maxAge", "your age");
    }
    if (profile.age < limit) {
      return Eligibility.check("maxAge", "pass", `Age limit ${limit}. You're ${profile.age}.`, "Within the age limit.");
    }
    if (profile.age === limit) {
      return Eligibility.check("maxAge", "unknown",
        `Age limit ${limit}. You're right at the limit, so the exact birth-date cutoff decides.`,
        "Right at the age limit: the exact birth-date cutoff decides.");
    }
    return Eligibility.check("maxAge", "fail", `Age limit ${limit}. You're ${profile.age}.`, `Over the age limit (${limit}).`);
  }

  static checkGroups(groups, profile) {
    const names = Taxonomy.listText(groups.map((id) => Taxonomy.label(Taxonomy.GROUPS, id, "short")));
    const mine = profile.groups || [];
    if (groups.some((id) => mine.includes(id))) {
      return Eligibility.check("requiredGroups", "pass", `For ${names}. That includes you.`, `Meets the program's group rule (for ${names}).`);
    }
    return Eligibility.check("requiredGroups", "fail", `Only for ${names}.`, `Only for ${names}.`);
  }

  static checkStrengths(strengths, profile) {
    const names = Taxonomy.listText(strengths.map((id) => Taxonomy.label(Taxonomy.STRENGTHS, id).toLowerCase()));
    const mine = profile.strengths || [];
    if (strengths.some((id) => mine.includes(id))) {
      return Eligibility.check("requiredStrengths", "pass", `For students strong in ${names}. That's you.`, `Meets the rule (strong in ${names}).`);
    }
    return Eligibility.check("requiredStrengths", "fail", `Only for students strong in ${names}.`, `Only for students strong in ${names}.`);
  }

  /**
   * Compare two runs and list the scholarships whose group changed.
   *
   * :param before: The earlier results (Map of id to result).
   * :param after: The new results.
   * :param names: Map of id to scholarship name.
   * :return: Changes as {id, name, from, to, student, assistant}.
   */
  static changes(before, after, names) {
    const changes = [];
    for (const [id, result] of after) {
      const earlier = before.get(id);
      if (!earlier || earlier.group === result.group) {
        continue;
      }
      // Name the first rule whose status moved.
      const moved = result.checks.find((check) => {
        const old = earlier.checks.find((item) => item.rule === check.rule);
        return !old || old.status !== check.status;
      });
      changes.push({
        id: id,
        name: names.get(id) || id,
        from: earlier.group,
        to: result.group,
        student: moved ? `${moved.label}: ${moved.student}` : result.headline.student,
        assistant: moved ? `${moved.label}: ${moved.assistant}` : result.headline.assistant,
      });
    }
    return changes;
  }
}

/**
 * Matching place names: provinces against the province list, cities by a simple key.
 */
export class Places {
  static ALIASES = {"qc": "quezon"};

  /**
   * Lowercase a name and drop accents and punctuation.
   *
   * :param name: A place name.
   * :return: The plain form, such as "las pinas city".
   */
  static plain(name) {
    return String(name)
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[-–]/g, " ")
      .replace(/[.,'()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Turn a city or municipality name into a key, so "City of Manila", "Manila" and
   * "Manila City" match. Province names never go through this.
   *
   * :param name: A city or municipality name.
   * :return: The key.
   */
  static cityKey(name) {
    const key = Places.plain(name)
      .replace(/^(city|municipality) of /, "")
      .replace(/ city$/, "")
      .trim();
    return Places.ALIASES[key] || key;
  }

  /**
   * Find the province a name stands for, if it is a province.
   *
   * :param name: A place name from the data.
   * :return: The province id, or null for a city or municipality.
   */
  static province(name) {
    const plain = Places.plain(name);
    if (/\bcity\b/.test(plain)) {
      return null;
    }
    const bare = plain.replace(/^province of /, "").replace(/ province$/, "");
    const found = Taxonomy.PROVINCES.find((entry) => Places.plain(entry.id) === bare);
    return found ? found.id : null;
  }

  /**
   * Split a rule's places into provinces and city keys.
   *
   * :param places: Place names from the data.
   * :return: {provinces, cities}.
   */
  static split(places) {
    const provinces = [];
    const cities = [];
    for (const place of places) {
      const province = Places.province(place);
      if (province) {
        provinces.push(province);
      } else {
        cities.push(Places.cityKey(place));
      }
    }
    return {provinces: provinces, cities: cities};
  }
}
