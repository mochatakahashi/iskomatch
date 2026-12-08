// Copies the files IskoMatch Events shares with IskoMatch, from site/ to events/site/.
//
// Usage (from the repository root):
//   node tools/copy-shared.mjs          copy them
//   node tools/copy-shared.mjs --check  check that every copy is the same as its original
//
// The two sites share the agent runtime, the fonts, base.css (colors, buttons, stamps,
// the search box and the assistant's panel) and the panel's script. Edit them in site/
// only, then run this. Each site is deployed from its own folder, so the copies are
// committed too, and npm run check fails when one differs.
import { cp, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/**
 * The shared files and their copies.
 */
export class SharedFiles {
  static FROM = path.join(ROOT, "site");

  static TO = path.join(ROOT, "events", "site");

  /**
   * The shared folders and files, as paths in each site's folder.
   */
  static SHARED = ["runtime", "fonts", "base.css", "js/assistant-panel.js"];

  /**
   * :param entry: A folder or file under a site's folder, such as "runtime".
   * :param root: The site's folder.
   * :return: The files it holds, as paths under the site's folder with forward slashes,
   *   or [] when it isn't there.
   */
  static async files(entry, root) {
    let found = [];
    try {
      found = await readdir(path.join(root, entry), {recursive: true, withFileTypes: true});
    } catch (error) {
      if (error.code === "ENOTDIR") {
        return [entry];
      }
      if (error.code === "ENOENT") {
        return [];
      }
      throw error;
    }
    return found
      .filter((item) => item.isFile())
      .map((item) => path.relative(root, path.join(item.parentPath, item.name)).split(path.sep).join("/"))
      .sort();
  }

  /**
   * :return: Each copy that is missing, differs from its original, or has no original.
   */
  static async differences() {
    const problems = [];
    for (const entry of SharedFiles.SHARED) {
      const originals = await SharedFiles.files(entry, SharedFiles.FROM);
      const copies = new Set(await SharedFiles.files(entry, SharedFiles.TO));
      for (const file of originals) {
        if (!copies.has(file)) {
          problems.push(`events/site/${file} is missing`);
          continue;
        }
        copies.delete(file);
        const [original, copy] = await Promise.all([
          readFile(path.join(SharedFiles.FROM, file)),
          readFile(path.join(SharedFiles.TO, file)),
        ]);
        if (!original.equals(copy)) {
          problems.push(`events/site/${file} differs from site/${file}`);
        }
      }
      for (const file of copies) {
        problems.push(`events/site/${file} is not in site/`);
      }
    }
    return problems;
  }

  /**
   * Replace every copy with its original, so a file removed from site/ goes too.
   */
  static async copy() {
    for (const entry of SharedFiles.SHARED) {
      const target = path.join(SharedFiles.TO, entry);
      await rm(target, {recursive: true, force: true});
      await cp(path.join(SharedFiles.FROM, entry), target, {recursive: true});
    }
  }

  static async run(argv) {
    if (!argv.includes("--check")) {
      await SharedFiles.copy();
    }
    const problems = await SharedFiles.differences();
    if (problems.length) {
      for (const line of problems) {
        console.error(`ERROR: ${line}. Run: node tools/copy-shared.mjs`);
      }
      process.exitCode = 1;
      return;
    }
    console.log(`OK: events/site has the same ${SharedFiles.SHARED.join(", ")} as site/.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await SharedFiles.run(process.argv.slice(2));
}
