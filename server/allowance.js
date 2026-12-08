// Today's free model calls on IskoMatch, for the whole site and for each visitor.

/**
 * Counts today's free calls in Durable Object storage. One Durable Object holds every
 * count, and it handles one call at a time, so each call counts once even when two
 * arrive together.
 */
export class DailyAllowance {
  /**
   * :param storage: The Durable Object's storage (ctx.storage), or a stand-in in tests.
   *     It needs get (one key, or a list of keys for a Map), put (a key and value, or an
   *     object of them) and deleteAll.
   */
  constructor(storage) {
    this.storage = storage;
  }

  /**
   * Take one call from today's allowance. A new day starts from nothing: the last day's
   * counts are deleted, and the visitors' hashed addresses with them.
   *
   * :param day: Today's date, as "YYYY-MM-DD".
   * :param visitor: The visitor's hashed address.
   * :param limits: Today's calls allowed: {visitor, site}.
   * :return: "" when the call may go ahead, otherwise the allowance that is used up:
   *     "site" or "visitor".
   */
  async take(day, visitor, limits) {
    if ((await this.storage.get("day")) !== day) {
      await this.storage.deleteAll();
      await this.storage.put("day", day);
    }
    const key = `visitor:${visitor}`;
    const counts = await this.storage.get(["site", key]);
    const site = counts.get("site") || 0;
    const mine = counts.get(key) || 0;
    if (site >= limits.site) {
      return "site";
    }
    if (mine >= limits.visitor) {
      return "visitor";
    }
    await this.storage.put({ site: site + 1, [key]: mine + 1 });
    return "";
  }
}
