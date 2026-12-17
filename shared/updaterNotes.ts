/**
 * electron-updater's GitHub provider reads release notes from the releases
 * Atom feed, whose <content> is HTML rendered by GitHub. The raw markdown body
 * is only available through the REST API, so the updater detects rendered
 * notes here and fetches the markdown version instead.
 */
export function isRenderedReleaseHtml(notes: string): boolean {
  return /<(?:h[1-6]|ul|ol|li)\b/i.test(notes);
}
