// The event list's logic: which events to show, in what order, and how to describe them.
// It has no page code, so the page, the action bridge's hidden frame and the Node tests all
// use it. The data comes from js/event-data.js, which tools/build-events.mjs writes.

/**
 * Dates as the data writes them ("2027-01-16") and as people read them. Event dates are
 * Philippine calendar days, so they are never moved by a time zone.
 */
export class EventDates {
  static DAY = new Intl.DateTimeFormat("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });

  static MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  /**
   * :param value: Anything.
   * :return: True when it is a real date written like "2027-01-16".
   */
  static isDate(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  }

  /**
   * :param iso: A date such as "2027-01-16".
   * :return: The date with its weekday, such as "Sat, Jan 16, 2027".
   */
  static text(iso) {
    return EventDates.DAY.format(new Date(`${iso}T00:00:00Z`));
  }

  /**
   * :param iso: A date such as "2027-01-16".
   * :return: Its month, 1 to 12.
   */
  static month(iso) {
    return Number(iso.slice(5, 7));
  }

  /**
   * :param iso: The first day of a month, such as "2027-02-01".
   * :return: The last day of that month, such as "2027-02-28".
   */
  static monthEnd(iso) {
    const [year, month] = iso.split("-").map(Number);
    return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  }

  /**
   * Today in the Philippines (UTC+8, with no daylight saving time), where the events are.
   *
   * :param now: The current time, in milliseconds.
   * :return: The date, such as "2026-12-08".
   */
  static today(now) {
    return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}

/**
 * The upcoming events, filtered and described for the page and the assistant.
 */
export class Events {
  static KINDS = [
    {id: "info-session", label: "Info session"},
    {id: "application-workshop", label: "Application workshop"},
    {id: "exam-review", label: "Exam review"},
    {id: "exam-day", label: "Exam day"},
    {id: "interview-day", label: "Interview day"},
  ];

  static MODES = [
    {id: "online", label: "Online"},
    {id: "in-person", label: "In person"},
    {id: "hybrid", label: "Online or in person"},
  ];

  /**
   * The most events one answer to the assistant lists, so it stays short.
   */
  static MOST = 12;

  /**
   * Words too common to tell events apart, left out of what was asked.
   */
  static COMMON = ["the", "of", "for", "and", "in", "on", "at", "ng", "sa", "mga", "scholarship", "program", "programme"];

  /**
   * The numbers people also write for regions, as in "Region 7", both ways for 4-A and 4-B.
   */
  static REGION_NUMBERS = {
    "I": "1", "II": "2", "III": "3", "IV-A": "4-A 4A", "MIMAROPA": "4-B 4B", "V": "5", "VI": "6",
    "VII": "7", "VIII": "8", "IX": "9", "X": "10", "XI": "11", "XII": "12", "XIII": "13",
  };

  /**
   * :param data: {events, programs, places}, as js/event-data.js exports them.
   * :param today: Today's date, such as "2026-12-08".
   */
  constructor(data, today) {
    this.events = data.events;
    this.programs = data.programs;
    this.places = data.places;
    this.today = today;
  }

  /**
   * :param list: Events.KINDS or Events.MODES.
   * :param id: An id from that list.
   * :return: Its label.
   */
  static label(list, id) {
    return list.find((item) => item.id === id)?.label || id;
  }

  /**
   * Lower-case words with accents and punctuation taken out, for matching. A plural's
   * last "s" goes, so "scholarships" finds "Scholarship".
   *
   * :param text: Any text.
   * :return: The words.
   */
  static words(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .map((word) => (word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word));
  }

  /**
   * Whether every word asked for, apart from COMMON ones, starts a word of the text, so
   * "dost sei" finds "DOST-SEI Undergraduate Scholarship" and "sm" doesn't find "Cosmos".
   * A number must match a whole number, so "Region 1" doesn't find "Region 10".
   *
   * :param asked: The words to look for.
   * :param text: The text to look in.
   * :return: True when they all match.
   */
  static matchesWords(asked, text) {
    const words = Events.words(text);
    const matches = (word, candidate) => (/^\d+$/.test(word) ? candidate === word : candidate.startsWith(word));
    return Events.words(asked)
      .filter((word) => !Events.COMMON.includes(word))
      .every((word) => words.some((candidate) => matches(word, candidate)));
  }

  /**
   * The city's name in a place asked for as "<name> City" or "City of <name>", as people
   * write "Cagayan de Oro City" for the city of Cagayan de Oro.
   *
   * :param near: The place asked for.
   * :return: The name without "City", or "" when the place isn't written that way.
   */
  static cityAsked(near) {
    const words = Events.words(near);
    if (words.length > 1 && words.at(-1) === "city") {
      return words.slice(0, -1).join(" ");
    }
    if (words.length > 2 && words[0] === "city" && words[1] === "of") {
      return words.slice(2).join(" ");
    }
    return "";
  }

  /**
   * :param event: A confirmed event.
   * :return: Its last day.
   */
  static lastDay(event) {
    return event.when.end || event.when.start;
  }

  /**
   * Whether an event is over. Expected events never are: they come back each year.
   *
   * :param event: An event.
   * :return: True when its last day was before today.
   */
  isOver(event) {
    return event.when.status === "confirmed" && Events.lastDay(event) < this.today;
  }

  /**
   * When an expected event will next likely happen: its month, this year or next.
   *
   * :param event: An expected event.
   * :return: The first day of that month, such as "2027-11-01".
   */
  nextLikely(event) {
    const year = Number(this.today.slice(0, 4));
    const thisMonth = EventDates.month(this.today);
    const month = String(event.when.month).padStart(2, "0");
    return `${event.when.month >= thisMonth ? year : year + 1}-${month}-01`;
  }

  /**
   * The days an event may fall on: a confirmed event's own days, or an expected event's
   * whole month.
   *
   * :param event: An event.
   * :return: [first day, last day].
   */
  span(event) {
    if (event.when.status === "confirmed") {
      return [event.when.start, Events.lastDay(event)];
    }
    const first = this.nextLikely(event);
    return [first, EventDates.monthEnd(first)];
  }

  /**
   * :param event: An event.
   * :return: The region id of its place, or "" when it is online or held in every region.
   */
  region(event) {
    return event.place?.province ? this.places.provinces[event.place.province] || "" : "";
  }

  /**
   * :param event: An event.
   * :return: The names of the IskoMatch programs it is for.
   */
  programNames(event) {
    return event.scholarships.map((id) => this.programs[id]?.name || id);
  }

  /**
   * Whether an event fits what was asked. A filter left out lets every event through.
   * Online events, and exams held in every region, fit any place.
   *
   * :param event: An event.
   * :param query: {programs, program, kinds, mode, region, near, from, to, includeUndated}.
   * :return: True when it fits.
   */
  fits(event, query) {
    const {programs, program, kinds, mode, region, near, from, to, includeUndated = true} = query;
    if (event.when.status === "expected" && !includeUndated) {
      return false;
    }
    if (kinds?.length && !kinds.includes(event.kind)) {
      return false;
    }
    if ((mode === "online" && event.mode === "in-person") || (mode === "in-person" && event.mode === "online")) {
      return false;
    }
    if (programs?.length && !event.scholarships.some((id) => programs.includes(id))) {
      return false;
    }
    if (program && !Events.matchesWords(program, [event.title, event.organizer, ...event.scholarships, ...this.programNames(event)].join(" "))) {
      return false;
    }
    const anywhere = !event.place || event.place.nationwide;
    if (region && !anywhere && this.region(event) !== region) {
      return false;
    }
    if (near && !anywhere) {
      const regionId = this.region(event);
      const number = Events.REGION_NUMBERS[regionId];
      const placeText = [
        event.place.province, event.place.city, event.place.venue, regionId,
        this.places.regions[regionId], number ? `Region ${number}` : "",
      ].join(" ");
      // "Cagayan de Oro City" finds an event in the city of Cagayan de Oro. Only the city is
      // checked then, so "Quezon City" doesn't find one elsewhere in Quezon province.
      const city = Events.cityAsked(near);
      const inCity = Boolean(city && event.place.city && Events.matchesWords(city, event.place.city));
      if (!inCity && !Events.matchesWords(near, placeText)) {
        return false;
      }
    }
    const [first, last] = this.span(event);
    if ((from && last < from) || (to && first > to)) {
      return false;
    }
    return true;
  }

  /**
   * Every upcoming event that fits: dated events by date, then events whose date isn't
   * announced yet, by the month they usually happen.
   *
   * :param query: The filters, as for fits().
   * :return: The events.
   */
  list(query = {}) {
    const order = (event) => `${event.when.status === "confirmed" ? 0 : 1} ${this.span(event)[0]} ${event.title}`;
    return this.events
      .filter((event) => !this.isOver(event) && this.fits(event, query))
      .sort((a, b) => order(a).localeCompare(order(b)));
  }

  /**
   * The events that fit, short enough for the assistant.
   *
   * :param query: The filters, as for fits().
   * :param home: The events page's address, for each event's link.
   * :return: {today, total, events, more}.
   */
  find(query, home) {
    const found = this.list(query);
    return {
      today: this.today,
      total: found.length,
      events: found.slice(0, Events.MOST).map((event) => this.brief(event, home)),
      more: Math.max(0, found.length - Events.MOST),
    };
  }

  /**
   * :param id: An event id.
   * :return: The event, or null.
   */
  get(id) {
    return this.events.find((event) => event.id === id) || null;
  }

  /**
   * :param event: An event.
   * :return: Its date in words: "Sat, Jan 16, 2027", "Sat, Jan 16 to Sun, Jan 17, 2027",
   *     or "Usually in November" for one whose date isn't announced yet.
   */
  dateText(event) {
    if (event.when.status === "expected") {
      return `Usually in ${EventDates.MONTHS[event.when.month - 1]} (date not announced yet)`;
    }
    const start = EventDates.text(event.when.start);
    return event.when.end && event.when.end !== event.when.start ? `${start} to ${EventDates.text(event.when.end)}` : start;
  }

  /**
   * :param event: An event.
   * :return: Where it happens, in words.
   */
  placeText(event) {
    if (!event.place) {
      return "Online";
    }
    if (event.place.nationwide) {
      return event.place.venue || "In every region";
    }
    return [event.place.venue, event.place.city, event.place.province].filter(Boolean).join(", ");
  }

  /**
   * One event as the assistant reads it: readable dates and places, and its links.
   *
   * :param event: An event.
   * :param home: The events page's address.
   * :return: The short description.
   */
  brief(event, home) {
    return {
      id: event.id,
      title: event.title,
      kind: Events.label(Events.KINDS, event.kind),
      date: this.dateText(event),
      time: event.when.time,
      howToJoin: Events.label(Events.MODES, event.mode),
      place: this.placeText(event),
      cost: event.cost || "Not stated",
      organizer: event.organizer,
      forPrograms: this.programNames(event),
      officialUrl: event.officialUrl,
      registrationUrl: event.registration?.url || null,
      registrationCloses: event.registration?.closes || null,
      lastChecked: event.lastChecked,
      link: `${home}#event-${event.id}`,
    };
  }

  /**
   * One event in full, for the assistant.
   *
   * :param id: An event id.
   * :param home: The events page's address.
   * :return: The event with its readable fields, or {ok: false, reason} for an unknown id.
   */
  detail(id, home) {
    const event = this.get(id);
    if (!event) {
      return {ok: false, reason: `There is no event with the id ${JSON.stringify(id)}. Call find_events for the ids.`};
    }
    return {
      ...this.brief(event, home),
      over: this.isOver(event),
      summary: event.summary,
      usually: event.when.usually,
      registrationNote: event.registration?.note || null,
      sources: event.sources,
      verification: event.verification,
      notes: event.notes,
    };
  }
}
