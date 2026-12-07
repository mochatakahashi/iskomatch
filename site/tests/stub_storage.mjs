/**
 * A small stand-in for window.localStorage, so page code that keeps data between visits
 * can be tested under Node. Set it as globalThis.localStorage before the page reads it,
 * and delete it afterwards.
 */
export class StubStorage {
  /**
   * :param items: The saved items, by key, as strings.
   */
  constructor(items = {}) {
    this.items = new Map(Object.entries(items));
  }

  /**
   * :param key: The key.
   * :return: The saved string, or null.
   */
  getItem(key) {
    return this.items.has(key) ? this.items.get(key) : null;
  }

  /**
   * :param key: The key.
   * :param value: The value, saved as a string, as a browser does.
   */
  setItem(key, value) {
    this.items.set(key, String(value));
  }

  /**
   * :param key: The key to forget.
   */
  removeItem(key) {
    this.items.delete(key);
  }
}
