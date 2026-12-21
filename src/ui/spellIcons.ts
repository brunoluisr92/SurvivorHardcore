/**
 * Serves AI-generated 48x48 crisp pixel-art RPG icons from `/assets/icons/<id>.png`.
 */
export function getActionIconUrl(actionId: string): string {
  return `/assets/icons/${actionId}.png`;
}
