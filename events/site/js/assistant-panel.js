// The assistant's panel. A round button in the page's bottom-right corner opens it. On
// phones, it covers the page, and the tab bar's Ask opens it above the tab bar. On wider
// screens the page stays usable beside it, so the student sees what the assistant changes
// there.
//
// site.js mounts the assistant inside the panel whether it is open or not, so a chat
// keeps its place while the panel is closed. IskoMatch and IskoMatch Events share this
// file: tools/copy-shared.mjs copies it to events/site/js/.

/**
 * Opens and closes the assistant's panel, and moves focus with it.
 */
export class AssistantPanel {
  /**
   * The screens where the panel covers the page, as in each site's styles.css. There the
   * page behind it is inert while it is open, and the tab bar stays in use.
   */
  static COVERS_PAGE = "(max-width: 759px)";

  /**
   * The ids of IskoMatch's page. Another page passes its own where they differ.
   * tab: the tab bar's Ask, or null on a page without a tab bar.
   * links: other links that open the panel. Neither site has one: the corner button and,
   *   on IskoMatch's phone screens, the tab bar's Ask are the ways in.
   * otherTabs: the tab bar's other tabs, which close the panel on their way to their part
   *   of the page.
   * pageParts: the parts of the page the panel covers on phones.
   */
  static IDS = {
    panel: "assistant",
    heading: "assistant-heading",
    launcher: "assistant-launcher",
    close: "assistant-close",
    tab: "tab-assistant",
    links: [],
    otherTabs: ["tab-finder", "tab-matches", "tab-envelope"],
    pageParts: ["masthead", "main", "colophon"],
  };

  /**
   * :param doc: The page's document.
   * :param ids: The page's ids where they differ from IDS.
   */
  constructor(doc, ids = {}) {
    this.doc = doc;
    this.ids = {...AssistantPanel.IDS, ...ids};
    this.panel = doc.getElementById(this.ids.panel);
    this.heading = doc.getElementById(this.ids.heading);
    this.launcher = doc.getElementById(this.ids.launcher);
    this.tab = this.ids.tab ? doc.getElementById(this.ids.tab) : null;
    this.links = this.ids.links.map((id) => doc.getElementById(id));
    if (this.tab) {
      this.links.push(this.tab);
    }
    // Where focus goes back to when the panel closes.
    this.returnTo = null;
  }

  /**
   * Connect the launcher, the links to the assistant and the close button. A page opened
   * at #assistant opens the panel.
   */
  start() {
    this.launcher.addEventListener("click", this.onLauncher.bind(this));
    for (const link of this.links) {
      link.addEventListener("click", this.onLink.bind(this, link));
    }
    for (const id of this.ids.otherTabs) {
      this.doc.getElementById(id).addEventListener("click", this.onOtherTab.bind(this));
    }
    this.doc.getElementById(this.ids.close).addEventListener("click", this.close.bind(this));
    this.panel.addEventListener("keydown", this.onKeydown.bind(this));
    if (typeof globalThis.matchMedia === "function") {
      // A phone turned sideways can cross the width where the panel covers the page.
      globalThis.matchMedia(AssistantPanel.COVERS_PAGE).addEventListener("change", this.onResize.bind(this));
    }
    if (globalThis.location && globalThis.location.hash === `#${this.ids.panel}`) {
      this.open(null, false);
    }
  }

  /**
   * :return: True while the panel is open.
   */
  isOpen() {
    return this.panel.getAttribute("data-open") !== null;
  }

  /**
   * :return: True when the panel covers the page, on phones.
   */
  coversPage() {
    return typeof globalThis.matchMedia === "function" && globalThis.matchMedia(AssistantPanel.COVERS_PAGE).matches;
  }

  /**
   * Open the panel, or move focus into it when it is open already.
   *
   * :param trigger: The control that opened it, which gets focus back on closing, or null.
   * :param focus: Whether to move focus into the panel.
   */
  open(trigger, focus = true) {
    this.returnTo = trigger;
    if (!this.isOpen()) {
      this.panel.setAttribute("data-open", "");
      this.setExpanded(true);
      this.coverPage();
    }
    if (focus) {
      this.focusInside();
    }
  }

  /**
   * Close the panel. When focus was in it, focus goes back to what opened it.
   */
  close() {
    if (!this.isOpen()) {
      return;
    }
    const active = this.doc.activeElement;
    const focusWasInside = !active || active === this.doc.body || this.panel.contains(active);
    this.panel.removeAttribute("data-open");
    this.setExpanded(false);
    this.coverPage();
    if (focusWasInside) {
      (this.returnTo || (this.coversPage() && this.tab ? this.tab : this.launcher)).focus();
    }
  }

  /**
   * Focus the chat's input, ready to type. On phones the keyboard would cover half the
   * chat, and the input may still be off while the assistant loads, so focus goes to the
   * panel's heading instead.
   */
  focusInside() {
    const input = this.coversPage() ? null : this.doc.querySelector("#ns-input");
    if (input && !input.disabled) {
      input.focus();
    } else {
      this.heading.focus();
    }
  }

  /**
   * Say on every control that opens the panel whether it is open.
   *
   * :param open: Whether the panel is open.
   */
  setExpanded(open) {
    for (const control of [this.launcher, ...this.links]) {
      control.setAttribute("aria-expanded", String(open));
    }
  }

  /**
   * On phones, while the panel is open, make the page behind it inert and keep it from
   * scrolling. The tab bar and the corner button stay in use. Elsewhere, leave the page as
   * it is.
   */
  coverPage() {
    const cover = this.isOpen() && this.coversPage();
    for (const id of this.ids.pageParts) {
      this.doc.getElementById(id).inert = cover;
    }
    if (cover) {
      this.doc.body.setAttribute("data-assistant-covers", "");
    } else {
      this.doc.body.removeAttribute("data-assistant-covers");
    }
  }

  /**
   * The corner button opens the panel, or closes it when it is open.
   */
  onLauncher() {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open(this.launcher);
    }
  }

  /**
   * A link to the assistant opens the panel instead of jumping to it.
   *
   * :param link: The link.
   * :param event: The click.
   */
  onLink(link, event) {
    event.preventDefault();
    this.open(link);
  }

  /**
   * Another tab closes the panel, and the page then goes to that tab's part as usual.
   */
  onOtherTab() {
    this.returnTo = null;
    if (this.isOpen()) {
      this.panel.removeAttribute("data-open");
      this.setExpanded(false);
      this.coverPage();
    }
  }

  /**
   * Escape closes the panel.
   *
   * :param event: The key press.
   */
  onKeydown(event) {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      this.close();
    }
  }

  /**
   * Cover or uncover the page when the screen crosses the phone width.
   */
  onResize() {
    this.coverPage();
  }
}
