// Checks the copies of both sites that npm run server and npm run events serve
// (server/local-site.mjs): their pages send free chats to the server on this computer,
// the rest of their manifests are the sites', and every live address is swapped for the
// one on this computer. Also checks that the committed sites send free chats to IskoMatch's
// server, paid for by the site, and name no address on this computer, since a pushed site
// would send visitors' requests to their own computers.
// Run from the repository root: npm test
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sep } from "node:path";
import test from "node:test";
import { LocalSite } from "../local-site.mjs";

/**
 * The copies' manifests and addresses, next to the sites' own.
 */
class LocalSiteTests {
  /**
   * :param folder: The site folder.
   * :return: {site, copy}: the site's agent-manifest.json, and the copy's version of it.
   */
  static async manifests(folder) {
    const text = await readFile(new URL("agent-manifest.json", folder), "utf8");
    return { site: JSON.parse(text), copy: JSON.parse(LocalSite.manifest(text)) };
  }

  /**
   * :return: The paths of both sites' own text files, without the runtime the toolkit
   *     gives and the tests, which name local and made-up addresses of their own.
   */
  static async ownFiles() {
    const files = [...await LocalSite.textFiles(LocalSite.SITE), ...await LocalSite.textFiles(LocalSite.EVENTS)];
    return files.filter((path) => !path.includes(`${sep}runtime${sep}`) && !path.includes(`${sep}tests${sep}`));
  }

  static async testChatsGoToThisComputer() {
    for (const folder of [LocalSite.SITE, LocalSite.EVENTS]) {
      const { site, copy } = await LocalSiteTests.manifests(folder);
      assert.deepEqual(copy.llm_router, {
        ...site.llm_router,
        base_url: "http://127.0.0.1:8787/llm/v1",
        publisher_funded: true,
        mock: false,
      });
    }
  }

  static async testNothingElseChanges() {
    for (const folder of [LocalSite.SITE, LocalSite.EVENTS]) {
      const { site, copy } = await LocalSiteTests.manifests(folder);
      // A visitor's own key keeps its own route, never the server's.
      assert.equal(copy.llm_router.byok_router, site.llm_router.byok_router);
      assert.notEqual(copy.llm_router.byok_router, copy.llm_router.base_url);
      delete site.llm_router;
      delete copy.llm_router;
      assert.deepEqual(copy, site);
    }
  }

  static async testLiveChatsGoToTheServer() {
    for (const folder of [LocalSite.SITE, LocalSite.EVENTS]) {
      const { site } = await LocalSiteTests.manifests(folder);
      // Without publisher_funded, the runtime asks every visitor for a key of their own.
      assert.deepEqual(site.llm_router, {
        base_url: "https://iskomatch.rodmina-ibe.workers.dev/llm/v1",
        publisher_funded: true,
        mock: false,
        byok_router: "https://api.otari.ai/api/v1",
      });
    }
  }

  static testSwapsEachAddress() {
    const events = "https://iskomatch-events.rodmina-ibe.workers.dev";
    const site = "https://iskomatch.rodmina-ibe.workers.dev";
    const text = `<a href="${events}/">Events</a> "${events}/iskomatch_events" `
      + `["${events}"] <a href="${site}/">IskoMatch</a> ${site}.example.org/`;
    assert.equal(LocalSite.localize(text), '<a href="http://[::1]:8081/">Events</a> "http://[::1]:8081/iskomatch_events" '
      + `["http://[::1]:8081"] <a href="http://127.0.0.1:8787/">IskoMatch</a> ${site}.example.org/`);
  }

  /**
   * Every workers.dev address in the sites is one the copies swap, so no link in a copy
   * leads to the live sites, or nowhere when an address has a typo.
   */
  static async testKnowsEveryAddress() {
    const known = LocalSite.ADDRESSES.map(([live]) => live);
    let found = 0;
    for (const path of await LocalSiteTests.ownFiles()) {
      for (const [address] of (await readFile(path, "utf8")).matchAll(/https?:\/\/[\w-]+(\.[\w-]+)*\.workers\.dev(?![\w.-])/g)) {
        assert.ok(known.includes(address), `${path} names ${address}, which the local copies don't swap.`);
        found += 1;
      }
    }
    assert.ok(found > 0);
  }

  static async testSitesNameNoLocalAddress() {
    for (const path of await LocalSiteTests.ownFiles()) {
      const text = await readFile(path, "utf8");
      for (const local of ["127.0.0.1", "localhost", "[::1]"]) {
        assert.ok(!text.includes(local), `${path} names ${local}. Use the live address: the local copies swap it.`);
      }
    }
  }
}

test("the local copies' pages send their free chats to the server on this computer", LocalSiteTests.testChatsGoToThisComputer);
test("the local copies change nothing else in the manifests", LocalSiteTests.testNothingElseChanges);
test("the live sites send their free chats to IskoMatch's server, paid for by the site", LocalSiteTests.testLiveChatsGoToTheServer);
test("the local copies swap each live address for the one on this computer", LocalSiteTests.testSwapsEachAddress);
test("every workers.dev address in the sites is one the local copies swap", LocalSiteTests.testKnowsEveryAddress);
test("the committed sites name no address on this computer", LocalSiteTests.testSitesNameNoLocalAddress);
