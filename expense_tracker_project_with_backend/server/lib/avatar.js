// Photos of people (financial users). The browser crops and shrinks each photo to a
// small square before upload, and the server keeps it as a data URL on the person's
// record. Every API request loads the whole data document, so photos stay small and
// only raster formats are accepted.
const AVATAR_PATTERN = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const AVATAR_MAX_LENGTH = 100000; // characters, about 73 KB of image data

/**
 * Checks a photo sent by the browser.
 * Returns the data URL to store, null to remove the photo, or undefined when the value is not an accepted image.
 */
function cleanAvatar(value) {
  if (value === null || value === '') return null;
  if (typeof value === 'string' && value.length <= AVATAR_MAX_LENGTH && AVATAR_PATTERN.test(value)) return value;
  return undefined;
}

const AVATAR_ERROR = 'The photo must be a JPG, PNG or WebP image under 70 KB.';

module.exports = { cleanAvatar, AVATAR_ERROR };
