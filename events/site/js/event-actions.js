// The event list's two reads for an assistant: find_events and get_event.
// They are written once, here, and registered twice: by site-actions.js for this page's own
// assistant, and by bridge/bridge-actions.js for other sites' assistants, which reach them
// through the action bridge. Neither touches the page, so the bridge's hidden frame, which
// has no page, can load this module.
import { EVENT_DATA, PLACES, PROGRAMS } from "./event-data.js";
import { EventDates, Events } from "./events.js";

/**
 * Describes the event list's reads as actions the agents can call.
 */
export class EventActions {
  /**
   * The list, as tools/build-events.mjs wrote it.
   */
  static DATA = {events: EVENT_DATA.events, programs: PROGRAMS, places: PLACES, updated: EVENT_DATA.updated};

  /**
   * The ways to join that find_events takes. "any" lets every event through.
   */
  static MODES = ["online", "in-person", "any"];

  /**
   * What find_events leaves out, step by step, when no event fits what was asked: first the
   * kind and the way to join, then the program and the place, then the dates.
   */
  static LOOSER = [
    ["kinds", "mode"],
    ["kinds", "mode", "program", "near"],
    ["kinds", "mode", "program", "near", "from", "to", "includeUndated"],
  ];

  /**
   * :param home: The events page's address, for each event's link.
   * :param clock: Returns the time in milliseconds. Each call works out today's date, so a
   *   page left open past midnight stays right.
   * :param data: The list, with programs, places and the date it was updated. Tests pass
   *   their own.
   * :return: The two action definitions, as the runtime's register() takes them.
   */
  static definitions(home, clock = Date.now, data = EventActions.DATA) {
    const events = () => new Events(data, EventDates.today(clock()));
    return [
      EventActions.findEventsAction(events, home, data.updated),
      EventActions.getEventAction(events, home),
    ];
  }

  /**
   * :param events: Returns the Events for today.
   * :param home: The events page's address.
   * :param updated: The date the list was last updated.
   * :return: The find_events definition.
   */
  static findEventsAction(events, home, updated) {
    return {
      name: "find_events",
      description: `Find upcoming events that help students get a scholarship: info sessions, application workshops, exam reviews, and exam and interview days. Returns today's date, the date the list was updated, at most ${Events.MOST} events (dated ones by date, then ones whose date isn't announced yet, by the month they usually happen), how many more fit, and each event's links. When nothing fits, it also returns the closest events, with the filters they were found without in leftOut, so there's no need to search again. Call it before answering about events.`,
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          program: {
            type: "string",
            maxLength: 80,
            description: "A scholarship or the agency, school or foundation behind it, such as DOST-SEI or SM Foundation.",
          },
          kinds: {
            type: "array",
            maxItems: Events.KINDS.length,
            items: {
              type: "string",
              enum: Events.KINDS.map((kind) => kind.id),
            },
            description: "Leave out for every kind.",
          },
          mode: {
            type: "string",
            enum: EventActions.MODES,
            description: "online and in-person both include events that offer both.",
          },
          near: {
            type: "string",
            maxLength: 60,
            description: "A province, city or region. Online events and ones held in every region always match.",
          },
          from: {
            type: "string",
            format: "date",
            description: "The first date, such as 2027-01-01.",
          },
          to: {
            type: "string",
            format: "date",
            description: "The last date.",
          },
          includeUndated: {
            type: "boolean",
            description: "false leaves out events whose date isn't announced yet.",
          },
        },
      },
      execute: (args) => EventActions.findEvents(events(), home, updated, args),
    };
  }

  /**
   * Find the events that fit. When none does, also find the closest ones, with the first
   * LOOSER step that finds any, so the assistant can answer without searching again.
   *
   * :param events: The Events for today.
   * :param home: The events page's address.
   * :param updated: The date the list was last updated.
   * :param args: find_events' arguments, which the runtime has checked against its
   *   inputSchema, dates included.
   * :return: {today, listUpdated, total, events, more}, and when nothing fits,
   *   closest: {leftOut, total, events, more}, where leftOut names the filters asked for
   *   that the closest events were found without.
   */
  static findEvents(events, home, updated, args) {
    const query = {
      program: args.program,
      kinds: args.kinds,
      mode: args.mode === "any" ? undefined : args.mode,
      near: args.near,
      from: args.from,
      to: args.to,
      includeUndated: args.includeUndated !== false,
    };
    const found = events.find(query, home);
    const result = {today: found.today, listUpdated: updated, total: found.total, events: found.events, more: found.more};
    if (found.total > 0) {
      return result;
    }
    const asked = (name) => (name === "includeUndated" ? !query.includeUndated : [query[name]].flat().some(Boolean));
    let tried = 0;
    for (const step of EventActions.LOOSER) {
      const leftOut = step.filter(asked);
      // A step that leaves out nothing more would search the same way again.
      if (leftOut.length === tried) {
        continue;
      }
      tried = leftOut.length;
      const looser = {...query};
      for (const name of leftOut) {
        looser[name] = name === "includeUndated" ? true : undefined;
      }
      const closest = events.find(looser, home);
      if (closest.total > 0) {
        result.closest = {leftOut, total: closest.total, events: closest.events, more: closest.more};
        break;
      }
    }
    return result;
  }

  /**
   * :param events: Returns the Events for today.
   * :param home: The events page's address.
   * :return: The get_event definition.
   */
  static getEventAction(events, home) {
    return {
      name: "get_event",
      description: "Read one event in full: what happens, how to register, where its facts come from and how sure they are. Call it before answering about one event.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: {
          id: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "The event's id, from find_events.",
          },
        },
      },
      execute: (args) => events().detail(args.id, home),
    };
  }
}
