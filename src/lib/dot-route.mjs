/**
 * The host serves `/a/b` from `/a/b/index.html`, but takes a last segment with a dot
 * (`/docs/omega/releases/1.0.0`) for a file name and answers 404. Such a page must be
 * linked with its trailing slash. Any other URL is returned unchanged.
 */
export const dotRoute = (href) => (/\.[^/]*$/.test(href) ? `${href}/` : href);
