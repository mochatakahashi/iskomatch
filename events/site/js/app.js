// The IskoMatch Events page: the next event, the filters, the events by month, and the
// assistant's corner panel.
//
// The list and the rules for finding and describing events come from js/event-data.js
// and js/events.js. The assistant's reads (js/event-actions.js) use the same two files,
// so the page and the assistant always show the same events in the same words. Nothing
// here sends anything anywhere, and nothing is kept between visits.
import { AssistantPanel } from "./assistant-panel.js";
import { EVENT_DATA, PLACES, PROGRAMS } from "./event-data.js";
import { EventDates, Events } from "./events.js";

/**
 * The current time, in milliseconds. Tests replace Clock.now to pin today's date.
 */
export class Clock {
  static now() {
    return Date.now();
  }
}

/**
 * The page object. Its filters narrow what shows; the list itself never changes.
 */
export class EventsPage {
  static WEEKDAY = new Intl.DateTimeFormat("en-US", {weekday: "short", timeZone: "UTC"});

  static MONTH_SHORT = new Intl.DateTimeFormat("en-US", {month: "short", timeZone: "UTC"});

  static MONTH_YEAR = new Intl.DateTimeFormat("en-US", {month: "long", year: "numeric", timeZone: "UTC"});

  /**
   * An event this many days away or fewer has its date in sunflower yellow.
   */
  static SOON_DAYS = 7;

  /**
   * The value of the month filter, and the key of the group, for events whose date isn't
   * announced yet.
   */
  static UNDATED = "undated";

  /**
   * The note a card gets when its facts don't come from the organizer itself.
   */
  static VERIFICATION = {
    news: "From news reports",
    unofficial: "Check with the organizer",
  };

  /**
   * The ways to join the filter offers. "Online" also shows events that offer both.
   */
  static MODES = [
    {id: "", label: "Any way"},
    {id: "online", label: "Online"},
    {id: "in-person", label: "In person"},
  ];

  /**
   * :param doc: The page's document.
   */
  constructor(doc) {
    this.doc = doc;
    this.data = {events: EVENT_DATA.events, programs: PROGRAMS, places: PLACES};
    // This page's address, for each event's link, as the assistant's reads give it.
    this.home = new URL("../", import.meta.url).href;
    // The cards on show, by event id.
    this.cards = new Map();
    this.panel = null;
  }

  /**
   * :param id: An element id in index.html.
   * :return: The element.
   */
  el(id) {
    return this.doc.getElementById(id);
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
   * :return: The events, as of today in the Philippines.
   */
  events() {
    return new Events(this.data, EventDates.today(Clock.now()));
  }

  /**
   * Fill the filters, connect the controls and the corner panel, and show the list. A
   * page opened at an event's link shows that event.
   */
  start() {
    this.fillFilters();
    this.el("filter-program").addEventListener("input", this.render.bind(this));
    this.el("filter-program").addEventListener("keydown", this.onSearchKey.bind(this));
    for (const id of ["filter-kind", "filter-mode", "filter-region", "filter-month"]) {
      this.el(id).addEventListener("change", this.render.bind(this));
    }
    this.el("filter-clear").addEventListener("click", this.onClear.bind(this));
    this.el("next-up").addEventListener("click", this.onNextUp.bind(this));
    this.el("list-updated").textContent = EventDates.text(EVENT_DATA.updated);
    this.render();
    this.showLinked(globalThis.location ? globalThis.location.hash : "");
    // This page has no tab bar: on phones too, the corner button opens the panel.
    this.panel = new AssistantPanel(this.doc, {tab: null, otherTabs: []});
    this.panel.start();
  }

  /**
   * Fill the drop-down lists of kinds, ways to join and regions.
   */
  fillFilters() {
    const kind = this.el("filter-kind");
    kind.append(new Option("All kinds", ""));
    for (const item of Events.KINDS) {
      kind.append(new Option(item.label, item.id));
    }
    const mode = this.el("filter-mode");
    for (const item of EventsPage.MODES) {
      mode.append(new Option(item.label, item.id));
    }
    const region = this.el("filter-region");
    region.append(new Option("Anywhere", ""));
    for (const [id, label] of Object.entries(PLACES.regions)) {
      region.append(new Option(label, id));
    }
    this.fillMonths();
  }

  /**
   * Fill the month list with the months the upcoming events fall in.
   */
  fillMonths() {
    const month = this.el("filter-month");
    month.replaceChildren(new Option("Any month", ""));
    const events = this.events();
    const upcoming = events.list();
    const months = [...new Set(upcoming.map((event) => events.span(event)[0].slice(0, 7)))].sort();
    for (const key of months) {
      month.append(new Option(EventsPage.MONTH_YEAR.format(new Date(`${key}-01T00:00:00Z`)), key));
    }
    if (upcoming.some((event) => event.when.status === "expected")) {
      month.append(new Option("Date not announced yet", EventsPage.UNDATED));
    }
  }

  /**
   * :return: The filters as Events.fits() takes them, from the controls.
   */
  query() {
    const kind = this.el("filter-kind").value;
    const month = this.el("filter-month").value;
    const query = {
      program: this.el("filter-program").value.trim(),
      kinds: kind ? [kind] : [],
      mode: this.el("filter-mode").value,
      region: this.el("filter-region").value,
    };
    if (month && month !== EventsPage.UNDATED) {
      query.from = `${month}-01`;
      query.to = EventDates.monthEnd(query.from);
    }
    return query;
  }

  /**
   * :return: True when any filter is set.
   */
  filtering() {
    return ["filter-program", "filter-kind", "filter-mode", "filter-region", "filter-month"]
      .some((id) => this.el(id).value.trim() !== "");
  }

  /**
   * Show the next event, the count and the events that fit, by month.
   */
  render() {
    const events = this.events();
    const upcoming = events.list();
    let shown = events.list(this.query());
    if (this.el("filter-month").value === EventsPage.UNDATED) {
      shown = shown.filter((event) => event.when.status === "expected");
    }
    this.renderNextUp(events, upcoming[0]);
    const none = upcoming.length === 0;
    this.el("event-empty").hidden = !none;
    this.el("filters").hidden = none;
    this.el("filter-line").hidden = none;
    this.el("filter-clear").hidden = !this.filtering();
    this.el("filter-status").textContent = EventsPage.statusText(shown.length, upcoming.length, this.filtering());
    this.cards = new Map();
    this.el("event-list").replaceChildren(...this.groups(events, shown));
  }

  /**
   * :param shown: How many events show.
   * :param upcoming: How many upcoming events there are.
   * :param filtering: Whether a filter is set.
   * :return: The count, in words.
   */
  static statusText(shown, upcoming, filtering) {
    const events = (count) => `${count} ${count === 1 ? "event" : "events"}`;
    if (!filtering) {
      return `${events(upcoming)} coming up`;
    }
    if (shown === 0) {
      return "No events fit these filters.";
    }
    return `${shown} of ${events(upcoming)} fit`;
  }

  /**
   * The sunflower panel's calendar page: the first event on the list.
   *
   * :param events: The events, as of today.
   * :param event: The first upcoming event, or undefined when there is none.
   */
  renderNextUp(events, event) {
    const card = this.el("next-up");
    card.hidden = !event;
    if (!event) {
      return;
    }
    card.setAttribute("href", `#event-${event.id}`);
    card.dataset.event = event.id;
    if (event.when.status === "confirmed") {
      const start = new Date(`${event.when.start}T00:00:00Z`);
      this.el("next-up-top").textContent = EventsPage.WEEKDAY.format(start);
      this.el("next-up-big").textContent = String(start.getUTCDate());
      this.el("next-up-bottom").textContent = `${EventsPage.MONTH_SHORT.format(start)} ${start.getUTCFullYear()}`;
    } else {
      const first = new Date(`${events.nextLikely(event)}T00:00:00Z`);
      this.el("next-up-top").textContent = "Usually in";
      this.el("next-up-big").textContent = EventsPage.MONTH_SHORT.format(first);
      this.el("next-up-bottom").textContent = String(first.getUTCFullYear());
    }
    this.el("next-up-title").textContent = event.title;
  }

  /**
   * The events in groups: one per month, by the month each starts, then the events whose
   * date isn't announced yet.
   *
   * :param events: The events, as of today.
   * :param shown: The events to show, in order.
   * :return: The groups' elements.
   */
  groups(events, shown) {
    const groups = new Map();
    for (const event of shown) {
      const key = event.when.status === "confirmed" ? event.when.start.slice(0, 7) : EventsPage.UNDATED;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key).push(event);
    }
    const sections = [];
    for (const [key, members] of groups) {
      const section = this.make("section", "month");
      const heading = this.make("h3", "month-heading", key === EventsPage.UNDATED
        ? "Date not announced yet"
        : EventsPage.MONTH_YEAR.format(new Date(`${key}-01T00:00:00Z`)));
      heading.id = `month-${key}`;
      section.setAttribute("aria-labelledby", heading.id);
      const list = this.make("ol", "month-events");
      for (const event of members) {
        const item = this.make("li", "");
        item.append(this.card(events, event));
        list.append(item);
      }
      section.append(heading, list);
      sections.push(section);
    }
    return sections;
  }

  /**
   * One event's card: its date, then what it is, the facts and its links.
   *
   * :param events: The events, as of today.
   * :param event: The event.
   * :return: The card.
   */
  card(events, event) {
    const brief = events.brief(event, this.home);
    const card = this.make("article", `event event-${event.kind}`);
    card.id = `event-${event.id}`;
    // A link to the event moves focus to its card.
    card.tabIndex = -1;
    card.setAttribute("aria-labelledby", `${card.id}-title`);
    const body = this.make("div", "event-body");
    const kind = this.make("p", "event-kind");
    kind.append(this.make("span", "mini-stamp", brief.kind));
    const note = EventsPage.VERIFICATION[event.verification];
    if (note) {
      kind.append(" ", this.make("span", `badge badge-${event.verification}`, note));
    }
    const title = this.make("h4", "event-title", event.title);
    title.id = `${card.id}-title`;
    body.append(kind, title, this.facts(event, brief), this.make("p", "event-summary", event.summary));
    // The small print goes together under the summary, so the buttons come last.
    const asides = [];
    if (event.when.usually) {
      asides.push(this.make("p", "event-usually", event.when.usually));
    }
    if (event.registration && (event.registration.closes || event.registration.note)) {
      const closes = event.registration.closes ? `Sign-up closes ${EventDates.text(event.registration.closes)}.` : "";
      asides.push(this.make("p", "event-register", [closes, event.registration.note || ""].filter(Boolean).join(" ")));
    }
    if (event.notes) {
      asides.push(this.make("p", "event-notes", event.notes));
    }
    if (asides.length) {
      const box = this.make("div", "event-asides");
      box.append(...asides);
      body.append(box);
    }
    body.append(this.links(event), this.make("p", "event-checked", `Checked ${EventDates.text(event.lastChecked)}.`));
    card.append(this.chip(events, event), body);
    this.cards.set(event.id, card);
    return card;
  }

  /**
   * The card's calendar page. Screen readers skip it: the facts give the whole date.
   *
   * :param events: The events, as of today.
   * :param event: The event.
   * :return: The chip.
   */
  chip(events, event) {
    const chip = this.make("div", "event-date");
    chip.setAttribute("aria-hidden", "true");
    if (event.when.status === "confirmed") {
      const start = new Date(`${event.when.start}T00:00:00Z`);
      chip.append(
        this.make("span", "event-date-top", EventsPage.WEEKDAY.format(start)),
        this.make("span", "event-date-big", String(start.getUTCDate())),
        this.make("span", "event-date-bottom", EventsPage.MONTH_SHORT.format(start)),
      );
      const days = (Date.parse(event.when.start) - Date.parse(events.today)) / 86400000;
      if (days <= EventsPage.SOON_DAYS) {
        chip.className = "event-date event-date-soon";
      }
      return chip;
    }
    const first = new Date(`${events.nextLikely(event)}T00:00:00Z`);
    chip.className = "event-date event-date-usual";
    chip.append(
      this.make("span", "event-date-top", "Usually"),
      this.make("span", "event-date-big", EventsPage.MONTH_SHORT.format(first)),
      this.make("span", "event-date-bottom", String(first.getUTCFullYear())),
    );
    return chip;
  }

  /**
   * The card's facts: when, how to join or where, the cost, who runs it and which
   * scholarships it is for.
   *
   * :param event: The event.
   * :param brief: The event's readable fields, from Events.brief().
   * :return: The list of facts.
   */
  facts(event, brief) {
    const list = this.make("dl", "event-facts");
    const add = (label, value) => {
      const row = this.make("div", "");
      row.append(this.make("dt", "", label), this.make("dd", "", value));
      list.append(row);
    };
    add("When", event.when.time ? `${brief.date}, ${event.when.time}` : brief.date);
    if (event.mode === "online") {
      add("Join", "Online");
    } else {
      add("Where", event.mode === "hybrid" ? `${brief.place}, or online` : brief.place);
    }
    add("Cost", brief.cost);
    add("By", event.organizer);
    add("For", brief.forPrograms.join("; "));
    return list;
  }

  /**
   * The card's links, in new tabs: Register when the event has a sign-up page, and the
   * official page.
   *
   * :param event: The event.
   * :return: The paragraph of links.
   */
  links(event) {
    const links = this.make("p", "event-links");
    const link = (className, text, href) => {
      const anchor = this.make("a", className, text);
      anchor.href = href;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      return anchor;
    };
    if (event.registration) {
      links.append(link("button", "Register", event.registration.url), " ");
    }
    links.append(link(event.registration ? "button button-quiet" : "button", "Official page", event.officialUrl));
    return links;
  }

  /**
   * Show the event a link points to, such as one the assistant gave. An event that has
   * ended, or isn't listed, gets a note instead.
   *
   * :param hash: The address's #fragment, such as "#event-dost-sei-exam-2027".
   */
  showLinked(hash) {
    const note = this.el("event-note");
    note.hidden = true;
    if (!hash || !hash.startsWith("#event-")) {
      return;
    }
    const card = this.cards.get(hash.slice("#event-".length));
    if (!card) {
      note.textContent = "That event has ended, or it's no longer on the list.";
      note.hidden = false;
      return;
    }
    if (typeof card.scrollIntoView === "function") {
      card.scrollIntoView();
    }
    card.focus();
  }

  /**
   * Clear every filter and show the whole list.
   */
  clearFilters() {
    for (const id of ["filter-program", "filter-kind", "filter-mode", "filter-region", "filter-month"]) {
      this.el(id).value = "";
    }
    this.render();
  }

  /**
   * Enter, or the Search key on a phone's keyboard, takes the student to the first event
   * shown. The list already changes as they type, but many press Enter to search, and on
   * a phone the keyboard would stay over the list. With nothing shown, focus stays put.
   *
   * :param event: The key event.
   */
  onSearchKey(event) {
    if (event.key !== "Enter" || event.isComposing) {
      return;
    }
    event.preventDefault();
    const first = this.cards.values().next().value;
    if (first) {
      first.focus({preventScroll: true});
      first.scrollIntoView?.({block: "start"});
    }
  }

  /**
   * Clear filters, then put focus in the search box, since the button disappears.
   */
  onClear() {
    this.clearFilters();
    this.el("filter-program").focus();
  }

  /**
   * The calendar page links to the next event. When the filters hide it, clear them
   * first, so the link has a card to go to.
   */
  onNextUp() {
    if (!this.cards.has(this.el("next-up").dataset.event)) {
      this.clearFilters();
    }
  }
}

/**
 * The page, once started. Tests read App.page.
 */
export const App = {page: null};

if (typeof document !== "undefined") {
  App.page = new EventsPage(document);
  App.page.start();
}
