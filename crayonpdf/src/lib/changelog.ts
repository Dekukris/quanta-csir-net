export interface Release {
  version: string;
  date: string;
  items: string[];
}

/** Reads the simple layout CHANGELOG.md uses: "## 1.2.3 - 2026-01-31", then a list. */
export function parseChangelog(text: string): Release[] {
  const releases: Release[] = [];
  for (const line of text.split('\n')) {
    const heading = /^## (\S+) - (\d{4}-\d{2}-\d{2})$/.exec(line.trim());
    if (heading) releases.push({ version: heading[1]!, date: heading[2]!, items: [] });
    else if (line.startsWith('- ')) releases.at(-1)?.items.push(line.slice(2).trim());
  }
  return releases;
}
