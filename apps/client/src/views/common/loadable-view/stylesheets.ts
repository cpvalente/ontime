/** Vite requests the stylesheets of a view once: after a failure, the next import resolves without them */
const failedStylesheets = new Set<HTMLLinkElement>();

// errors of elements do not bubble, but can be captured
window.addEventListener(
  'error',
  ({ target }) => {
    if (target instanceof HTMLLinkElement && target.rel === 'stylesheet') failedStylesheets.add(target);
  },
  true,
);

/** Requests the stylesheets which failed again, in the same place to keep the order of the styles */
export function restoreStylesheets() {
  const requests = Array.from(failedStylesheets, (failed) => {
    failedStylesheets.delete(failed);
    const link = failed.cloneNode() as HTMLLinkElement;
    failed.replaceWith(link);
    return new Promise((resolve, reject) => {
      link.addEventListener('load', resolve);
      link.addEventListener('error', () => reject(new Error(`Could not load the styles from ${link.href}`)));
    });
  });
  return Promise.all(requests);
}
