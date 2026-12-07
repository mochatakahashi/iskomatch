// Registers IskoMatch's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps an operation of the page object in js/app.js, which the page's own
// buttons use too. Operations return {ok: false, reason, field} when they refuse input,
// before changing anything. The reads return only what js/assistant-view.js lets the
// assistant see: never the student's grade, family income, age, city or groups.
// Import the page script by the URL index.html loads it from, so there is one page state.
import { App } from "./js/app.js";
import { Taxonomy } from "./js/taxonomy.js";

/**
 * Describes the page's operations as actions the agents can call.
 *
 * There is no irreversible action: IskoMatch sends nothing and applies for nothing.
 * The two writes change only this page, and the student can undo both on it.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getMatchesAction());
    actions.register(SiteActions.getScholarshipAction());
    actions.register(SiteActions.updateSearchAction());
    actions.register(SiteActions.updateEnvelopeAction());
    actions.register(SiteActions.getApplicationPlanAction());
  }

  static getMatchesAction() {
    return {
      name: "get_matches",
      description: "Read the student's results on this page: today's date, their answers (never grade, family income, age or city), each program's group and reason, and their envelope. Call it before answering about their matches, and again in each turn that needs it: the student can also change the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.getMatches,
    };
  }

  static getMatches() {
    return App.page.getState();
  }

  static getScholarshipAction() {
    return {
      name: "get_scholarship",
      description: "Read one program's published details: who can apply, what it gives, documents, dates, official link, how sure our source is, and the student's result rule by rule. Call it before answering about one program.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: {
            type: "string",
            enum: App.page.catalogIds(),
            description: "The program id.",
          },
        },
      },
      execute: SiteActions.getScholarship,
    };
  }

  static getScholarship(args) {
    return App.page.getScholarship(args.id);
  }

  static updateSearchAction() {
    return {
      name: "update_search",
      description: "Change answers in the page's form and check again. Call it only when the visitor asks for another search or tells you one of these answers, and give only what changes. It cannot set grade, family income, age, city or groups: the student enters those in the form. Returns the new results and what moved.",
      // Changes only the form and the results on this page; the student can change them back.
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          yearLevel: {
            type: "string",
            enum: Taxonomy.ids(Taxonomy.YEAR_LEVELS),
            description: "grade-12 is an incoming freshman.",
          },
          schoolType: {
            type: "string",
            enum: Taxonomy.ids(Taxonomy.SCHOOL_TYPES),
            description: "undecided: not enrolled yet.",
          },
          field: {
            type: "string",
            enum: Taxonomy.ids(Taxonomy.FIELDS),
          },
          course: {
            type: "string",
            maxLength: 120,
            description: "The exact course, such as BS Nursing.",
          },
          province: {
            type: "string",
            minLength: 2,
            maxLength: 40,
            description: "A province, or Metro Manila.",
          },
          studyIn: {
            type: "string",
            enum: Taxonomy.ids(Taxonomy.STUDY_PLACES),
          },
          citizenship: {
            type: "string",
            enum: Taxonomy.ids(Taxonomy.CITIZENSHIPS),
            description: "dual: Filipino and another.",
          },
          strengths: {
            type: "array",
            maxItems: 4,
            items: {
              type: "string",
              enum: Taxonomy.ids(Taxonomy.STRENGTHS),
            },
            description: "Replaces the ticked strengths.",
          },
          hasScholarship: {
            type: "boolean",
            description: "Whether the student already has a scholarship.",
          },
        },
      },
      execute: SiteActions.updateSearch,
    };
  }

  static updateSearch(args) {
    return App.page.updateSearch(args);
  }

  static updateEnvelopeAction() {
    return {
      name: "update_envelope",
      description: "Put programs in the student's envelope on this page, or take them out. Call it only when the visitor asks. Returns the envelope.",
      // Changes only this page's envelope; the student can take programs out again.
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["ids"],
        properties: {
          ids: {
            type: "array",
            minItems: 1,
            maxItems: 30,
            items: {
              type: "string",
              enum: App.page.catalogIds(),
            },
            description: "Program ids.",
          },
          remove: {
            type: "boolean",
            description: "true takes them out.",
          },
        },
      },
      execute: SiteActions.updateEnvelope,
    };
  }

  static updateEnvelope(args) {
    return App.page.updateEnvelope(args.ids, args.remove === true);
  }

  static getApplicationPlanAction() {
    return {
      name: "get_application_plan",
      description: "Read the plan for the programs in the envelope: today's date, each document once with where to get it, tips and the programs that need it, the dates in order, and cautions. Call it before answering about documents, dates or how to prepare.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.getApplicationPlan,
    };
  }

  static getApplicationPlan() {
    return App.page.getApplicationPlan();
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
