// Checks the free-chat allowance (server/allowance.js): it counts each visitor's and the
// whole site's calls for the day, and a new day starts from nothing.
// Run from the repository root: npm test
// Durable Object storage is a stand-in with the same get, put and deleteAll.
import assert from "node:assert/strict";
import test from "node:test";
import { DailyAllowance } from "../allowance.js";

/**
 * Durable Object storage in memory.
 */
class StandInStorage {
  constructor() {
    this.data = new Map();
  }

  /**
   * :param keys: One key, or a list of keys.
   * :return: The value, or for a list a Map of the keys that have one.
   */
  async get(keys) {
    if (Array.isArray(keys)) {
      return new Map(keys.filter((key) => this.data.has(key)).map((key) => [key, this.data.get(key)]));
    }
    return this.data.get(keys);
  }

  /**
   * :param key: One key, or an object of keys and values.
   * :param value: The value for one key.
   */
  async put(key, value) {
    if (typeof key === "object") {
      for (const [name, entry] of Object.entries(key)) {
        this.data.set(name, entry);
      }
    } else {
      this.data.set(key, value);
    }
  }

  async deleteAll() {
    this.data.clear();
  }
}

class DailyAllowanceTest {
  /**
   * Each visitor gets their own count, and the site's count covers everyone. The site's
   * limit is checked first, so a visitor learns the whole site is used up.
   */
  static async testCountsVisitorsAndSite() {
    const allowance = new DailyAllowance(new StandInStorage());
    const limits = { visitor: 2, site: 3 };
    const take = (visitor) => allowance.take("2026-12-08", visitor, limits);
    assert.equal(await take("a"), "");
    assert.equal(await take("a"), "");
    assert.equal(await take("a"), "visitor");
    assert.equal(await take("b"), "");
    assert.equal(await take("c"), "site");
    assert.equal(await take("a"), "site");
  }

  /**
   * A new day starts from nothing, and deletes the last day's hashed addresses.
   */
  static async testNewDayStartsOver() {
    const storage = new StandInStorage();
    const allowance = new DailyAllowance(storage);
    const limits = { visitor: 1, site: 10 };
    assert.equal(await allowance.take("2026-12-08", "a", limits), "");
    assert.equal(await allowance.take("2026-12-08", "b", limits), "");
    assert.equal(await allowance.take("2026-12-08", "a", limits), "visitor");
    assert.equal(await allowance.take("2026-12-09", "a", limits), "");
    assert.deepEqual(Object.fromEntries(storage.data), { day: "2026-12-09", site: 1, "visitor:a": 1 });
  }
}

test("the allowance counts each visitor and the whole site", DailyAllowanceTest.testCountsVisitorsAndSite);
test("a new day starts over and forgets the last day's visitors", DailyAllowanceTest.testNewDayStartsOver);
