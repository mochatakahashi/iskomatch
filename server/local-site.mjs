// Writes the copies of IskoMatch and IskoMatch Events that npm run server and npm run
// events serve on this computer.
//
// Usage (from the repository root; npm run server and npm run events run it first):
//   node server/local-site.mjs [iskomatch] [events]
// With no name, it writes both copies.
//
// The committed sites name each other by their live addresses, and send their chats to
// the router in their manifests. The copies in .wrangler/ are the same sites with each
// live address swapped for the address on this computer, and with their chats sent to the
// free-chat server here, so both sites can be tried together. Git ignores .wrangler/, and
// Cloudflare publishes only site/ and events/site/.
import { cp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = new URL("../", import.meta.url);

/**
 * The copies of both sites for the free-chat server on this computer.
 */
export class LocalSite {
  static SITE = new URL("site/", ROOT);
  static COPY = new URL(".wrangler/local-site/", ROOT);
  static EVENTS = new URL("events/site/", ROOT);
  static EVENTS_COPY = new URL(".wrangler/local-events/", ROOT);
  static ROUTER = "http://127.0.0.1:8787/llm/v1";

  /**
   * Each site's live address in the committed files, and its address on this computer.
   * The two local addresses have different host names, so neither site sees a key a
   * visitor saved on the other, and neither is localhost, where a key saved for other
   * work would be seen.
   */
  static ADDRESSES = [
    ["https://iskomatch.rodmina-ibe.workers.dev", "http://127.0.0.1:8787"],
    ["https://iskomatch-events.rodmina-ibe.workers.dev", "http://[::1]:8081"],
  ];

  /**
   * The files whose text may name an address. Fonts and pictures are copied as they are.
   */
  static TEXT = /\.(html|js|mjs|json|hocon|css|txt)$|^_headers$/;

  /**
   * A site's manifest with its chats sent, paid for by the site, to the server on this
   * computer. Everything else stays as it is, the route for a visitor's own key included.
   *
   * :param text: The site's agent-manifest.json, as text.
   * :return: The changed manifest, as text.
   */
  static manifest(text) {
    const manifest = JSON.parse(text);
    manifest.llm_router = {
      ...manifest.llm_router,
      base_url: LocalSite.ROUTER,
      publisher_funded: true,
      mock: false,
    };
    return `${JSON.stringify(manifest, null, 2)}\n`;
  }

  /**
   * Swap each live address for its address on this computer. A longer host name that
   * starts the same, such as one ending in .workers.dev.example.org, stays as it is.
   *
   * :param text: A file's text.
   * :return: The text with the local addresses.
   */
  static localize(text) {
    let local = text;
    for (const [live, here] of LocalSite.ADDRESSES) {
      local = local.replace(new RegExp(`${live.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.-])`, "g"), here);
    }
    return local;
  }

  /**
   * :param folder: A site folder, as a file URL.
   * :return: The paths of its files whose text may name an address.
   */
  static async textFiles(folder) {
    const entries = await readdir(fileURLToPath(folder), { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && LocalSite.TEXT.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name));
  }

  /**
   * Replace one copy with a fresh one of its site, then change its addresses and its
   * manifest.
   *
   * :param from: The site folder.
   * :param to: The copy's folder.
   */
  static async writeCopy(from, to) {
    await rm(to, { recursive: true, force: true });
    await cp(from, to, { recursive: true });
    for (const path of await LocalSite.textFiles(to)) {
      const text = await readFile(path, "utf8");
      const local = LocalSite.localize(text);
      if (local !== text) {
        await writeFile(path, local);
      }
    }
    const manifest = new URL("agent-manifest.json", to);
    await writeFile(manifest, LocalSite.manifest(await readFile(manifest, "utf8")));
  }

  /**
   * Write the copies asked for. Each server writes only its own, so neither replaces the
   * files the other is serving.
   *
   * :param names: "iskomatch", "events", or both. None means both.
   */
  static async write(names) {
    const copies = {
      iskomatch: [LocalSite.SITE, LocalSite.COPY, ".wrangler/local-site/", "IskoMatch"],
      events: [LocalSite.EVENTS, LocalSite.EVENTS_COPY, ".wrangler/local-events/", "IskoMatch Events"],
    };
    for (const name of names.length ? names : Object.keys(copies)) {
      if (!copies[name]) {
        throw new Error(`No copy called "${name}". Use iskomatch, events, or nothing for both.`);
      }
      const [from, to, folder, title] = copies[name];
      await LocalSite.writeCopy(from, to);
      console.log(`Wrote ${folder}: ${title}, with the local addresses and its chats sent to ${LocalSite.ROUTER}.`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await LocalSite.write(process.argv.slice(2));
}
