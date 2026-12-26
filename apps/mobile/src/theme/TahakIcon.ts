import createIconSet from '@expo/vector-icons/createIconSet';

import glyphs from '../../assets/TahakIcons.json';

// Generated from scripts/tahak-icons.json with uv run scripts/build-icons.py.
export type TahakIconName = keyof typeof glyphs;
export const TahakIcon = createIconSet(glyphs, 'TahakIcons', require('../../assets/TahakIcons.ttf'));
