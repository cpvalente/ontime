export function canCopyToClipboard(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function';
}

/**
 * Copy text to clipboard. Returns false when unavailable; throws if permission is denied.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!canCopyToClipboard()) {
    return false;
  }
  await navigator.clipboard.writeText(text);
  return true;
}

/**
 * Copy to clipboard but safely ignore errors
 */
export async function safeCopyToClipboard(text: string): Promise<void> {
  try {
    await copyToClipboard(text);
  } catch {
    // Silently ignore errors
  }
}

/**
 * Copy text which is not yet available (eg: pending a network request) and safely ignore errors
 * Safari only allows clipboard writes started synchronously within a user gesture,
 * so this must be called from the event handler before any await
 * Resolves to whether the text reached the clipboard
 */
export async function safeCopyPendingToClipboard(text: Promise<string>): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      return await copyToClipboard(await text);
    }

    const item = new ClipboardItem({ 'text/plain': text.then((value) => new Blob([value], { type: 'text/plain' })) });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}
