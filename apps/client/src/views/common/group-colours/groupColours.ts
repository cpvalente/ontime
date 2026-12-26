import { RGBColour } from 'ontime-types';
import { colourToHex, cssOrHexToColour, mixColours } from 'ontime-utils';
import type { CSSProperties } from 'react';

const white: RGBColour = { red: 255, green: 255, blue: 255, alpha: 1 };
export const defaultGroupColour = '#929292';

/** Perceived brightness, from 0 to 255 */
function getBrightness({ red, green, blue }: RGBColour): number {
  return (red * 299 + green * 587 + blue * 114) / 1000;
}

/** The colour for the line along the events of a group, lighter for groups which are too dark to see on the page */
export function getGroupLineColour(colour: string): string {
  const parsed = cssOrHexToColour(colour);
  if (!parsed) return defaultGroupColour;
  return getBrightness(parsed) < 60 ? colourToHex(mixColours(white, parsed, 0.35)) : colour;
}

/** Colours for the styles in _groupHeader.scss */
export function getGroupColours(colour: string): CSSProperties {
  return {
    '--group-color': colour || defaultGroupColour,
    '--group-line-color': getGroupLineColour(colour),
  } as CSSProperties;
}
