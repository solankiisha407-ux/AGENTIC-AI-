/**
 * Loads a page from scratch instead of navigating inside the app.
 *
 * Used when the signed-in person changes: saved chats and settings are read once per
 * page load, keyed by who is signed in, so a full load is what switches them over.
 */
export function reloadTo(path: string): void {
  window.location.assign(path);
}
