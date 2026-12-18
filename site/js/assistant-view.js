// What the AI assistant may see. Every read action returns data built here, so this file
// is the one place to check what leaves the page for the visitor's AI provider.
//
// The assistant never gets the student's grade, family income, age, city or groups. It
// gets each rule's status and the "assistant" wording of the check, which names the
// program's limit but not the student's value. A status can still hint at a range, such
// as "within the income limit", and the page says so.
import { Eligibility } from "./eligibility.js";
import { Plan, Dates } from "./plan.js";
import { DOCUMENT_GUIDE } from "./scholarship-data.js";
import { Taxonomy } from "./taxonomy.js";

/**
 * Builds the privacy-safe data the read actions return.
 */
export class AssistantView {
  /**
   * The private answers, by profile key, with the words used to say they are missing.
   */
  static PRIVATE = {
    grade: "grade",
    incomeAnnual: "family income",
    age: "age",
    city: "city or municipality",
  };

  static VERIFICATION = {
    official: "From the provider's own page.",
    news: "From news reports, not the provider's own page.",
    unofficial: "From unofficial pages only. Not confirmed.",
    outdated: "From an earlier round. May have changed.",
  };

  /**
   * Today's date in both forms the assistant needs.
   *
   * :param today: Today's date, such as "2026-12-07".
   * :return: {date, text}.
   */
  static today(today) {
    return {date: today, text: Dates.text(today)};
  }

  /**
   * The group's name for the assistant, such as "Pasado ka! (qualifies)".
   *
   * :param group: The group id.
   * :return: The name, or null for no group.
   */
  static groupName(group) {
    const entry = Taxonomy.RESULT_GROUPS.find((item) => item.id === group);
    return entry ? `${entry.title} (${entry.meaning.toLowerCase()})` : null;
  }

  /**
   * The answers the assistant may know, and which private answers are missing.
   *
   * :param profile: The checked profile.
   * :return: The safe answers.
   */
  static answers(profile) {
    const notGiven = [];
    for (const [key, words] of Object.entries(AssistantView.PRIVATE)) {
      const value = profile[key];
      if (value === null || value === undefined || value === "") {
        notGiven.push(words);
      }
    }
    if (!profile.gradeScale && !notGiven.includes("grade")) {
      notGiven.push("grading scale");
    }
    return {
      yearLevel: profile.yearLevel || null,
      schoolType: profile.schoolType || null,
      field: profile.field || null,
      course: profile.course ? profile.course.slice(0, 120) : null,
      province: profile.province || null,
      studyIn: profile.studyIn || null,
      citizenship: profile.citizenship || null,
      strengths: [...(profile.strengths || [])],
      hasScholarship: Boolean(profile.hasScholarship),
      notGiven: notGiven,
    };
  }

  /**
   * The overview the get_matches action returns.
   *
   * :param page: The page object.
   * :return: Today's date, the safe answers, counts, one line per program and the envelope.
   */
  static matches(page) {
    const today = page.today();
    const view = {
      today: AssistantView.today(today),
      checked: page.checked,
    };
    if (!page.checked) {
      view.note = "No check has run yet. The student can fill in the form on the page, or you can set answers they give you.";
      view.envelope = [...page.envelope];
      return view;
    }
    const counts = {qualify: 0, almost: 0, check: 0, no: 0};
    const results = [];
    for (const result of page.sortedResults()) {
      counts[result.group] += 1;
      const record = page.catalog.get(result.id);
      const line = {
        id: result.id,
        name: record.name,
        group: result.group,
        why: result.headline.assistant,
        application: Plan.applicationState(record.application, today).text,
      };
      if (result.warnings.length) {
        line.caution = result.warnings.map((warning) => warning.assistant).join(" ");
      }
      if (page.envelope.includes(result.id)) {
        line.inEnvelope = true;
      }
      results.push(line);
    }
    view.answers = AssistantView.answers(page.profile);
    view.counts = counts;
    if (page.hidden) {
      view.notShown = `${page.hidden} programs are not shown because they are ${page.profile.studyIn === "abroad" ? "in the Philippines" : "abroad"}, and the student chose to study ${page.profile.studyIn === "abroad" ? "abroad" : "in the Philippines"}.`;
    }
    view.results = results;
    view.envelope = [...page.envelope];
    if (page.changes.length) {
      view.lastChanges = page.changes.map((change) => ({
        name: change.name,
        from: AssistantView.groupName(change.from),
        to: AssistantView.groupName(change.to),
        why: change.assistant,
      }));
    }
    return view;
  }

  /**
   * A paper's name, saying who gives it when only some students do. A bare "PWD ID" in a
   * program's list would read as if every applicant needed one.
   *
   * :param page: The page object.
   * :param id: The document id.
   * :return: Such as "Valid ID" or "PWD ID (only for students with disabilities)".
   */
  static documentText(page, id) {
    const group = (DOCUMENT_GUIDE.documents[id] || {}).onlyFor;
    const name = page.documentName(id);
    return group ? `${name} (only for ${Taxonomy.label(Taxonomy.GROUPS, group, "short")})` : name;
  }

  /**
   * One program's published details and the student's result for it.
   *
   * :param page: The page object.
   * :param id: The program id.
   * :return: The details.
   */
  static detail(page, id) {
    const record = page.catalog.get(id);
    const today = page.today();
    const label = (list, value) => Taxonomy.label(list, value);
    const view = {
      today: AssistantView.today(today),
      id: record.id,
      name: record.name,
      provider: record.provider,
      providerType: label(Taxonomy.PROVIDER_TYPES, record.providerType),
      kinds: record.kinds.map((kind) => label(Taxonomy.KINDS, kind)),
      studyIn: record.studyIn,
      country: record.country,
      summary: record.summary,
      benefits: record.benefits,
      officialUrl: record.officialUrl,
      source: {
        trust: AssistantView.VERIFICATION[record.verification],
        lastChecked: Dates.text(record.lastChecked),
        notes: record.sourceNotes,
        links: [...record.sources],
      },
      application: {
        ...Plan.applicationState(record.application, today),
        timing: record.application.timing,
      },
      publishedRules: {...(record.ruleText || {})},
      otherRequirements: [...(record.otherRequirements || [])],
      putsFirst: (record.priorityGroups || []).map((group) => Taxonomy.label(Taxonomy.GROUPS, group, "short")),
      documents: (record.documents || []).map((document) => AssistantView.documentText(page, document)),
      documentNotes: record.documentNotes || "",
      notes: record.notes || "",
      inEnvelope: page.envelope.includes(id),
    };
    if (Eligibility.isStale(record, today)) {
      view.source.stale = "Last checked more than a year ago, so the rules may have changed.";
    }
    const result = page.results.get(id);
    if (!page.checked) {
      view.result = "No check has run yet.";
    } else if (!result) {
      view.result = "Not checked: the student's study place hides this program.";
    } else {
      view.result = {
        group: AssistantView.groupName(result.group),
        why: result.headline.assistant,
        rules: result.checks.map((check) => {
          const rule = {rule: check.label, status: check.status, text: check.assistant};
          if (check.note) {
            rule.note = check.note;
          }
          return rule;
        }),
        cautions: result.warnings.map((warning) => warning.assistant),
      };
    }
    return view;
  }

  /**
   * The envelope's plan, for the get_application_plan action.
   *
   * :param page: The page object.
   * :return: Today's date, the programs, documents, dates and cautions.
   */
  static plan(page) {
    const today = page.today();
    if (!page.envelope.length) {
      return {
        today: AssistantView.today(today),
        empty: true,
        note: "The envelope is empty. Programs go in only when the student asks.",
      };
    }
    const plan = page.plan();
    const view = {today: AssistantView.today(today)};
    if (page.started) {
      view.startedOn = Dates.text(page.started);
    }
    return Object.assign(view, {
      programs: plan.programs.map((program) => {
        const entry = {
          id: program.id,
          name: program.name,
          group: program.group ? AssistantView.groupName(program.group) : "Not checked yet",
          application: program.application.text,
          timing: program.timing,
          officialUrl: program.officialUrl,
        };
        if (program.documentNotes) {
          entry.documentNotes = program.documentNotes;
        }
        if (!program.hasDocumentList) {
          entry.documentList = "No document list in our data: see the official page.";
        }
        return entry;
      }),
      documents: plan.documents.map((document) => {
        const entry = {name: document.name};
        if (document.onlyFor) {
          entry.onlyFor = document.onlyFor;
        }
        Object.assign(entry, {
          where: document.where,
          tip: document.tip,
          neededBy: document.neededBy,
          ready: document.ready,
        });
        if (document.tickedOn) {
          entry.tickedOn = Dates.text(document.tickedOn);
        }
        if (document.old) {
          entry.checkStillCurrent = true;
        }
        return entry;
      }),
      dates: plan.dates.map((date) => ({
        date: date.date,
        text: date.text,
        what: `${date.program} ${date.kind === "opens" ? "opens" : "deadline"}`,
        when: date.when,
      })),
      undated: plan.undated,
      cautions: plan.cautions.map((caution) => caution.assistant),
    });
  }
}
