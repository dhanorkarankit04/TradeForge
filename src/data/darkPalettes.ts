import { DarkPaletteId } from '../types/tradeforge';

export interface DarkPaletteMeta {
  id: DarkPaletteId;
  name: string;
  subtitle: string;
  swatches: string[];
  previewBg: string;
  previewSurface: string;
  previewPrimary: string;
  previewAccent: string;
}

export const DARK_PALETTES: DarkPaletteMeta[] = [
  {
    id: 'pastel-green',
    name: 'RAL 6019 Pastel Green',
    subtitle: 'Botanical charcoal with RAL 6019 monochromatic sage accents',
    swatches: ['#6A8D54', '#83A86C', '#9EBB8C', '#B9CEAC', '#D4E1CC', '#EFF4EC'],
    previewBg: '#121913',
    previewSurface: '#1A241B',
    previewPrimary: '#9EBB8C',
    previewAccent: '#83A86C',
  },
  {
    id: 'midnight-lavender',
    name: 'Midnight Lavender',
    subtitle: 'Classic TradeForge deep slate-navy with soft pastel lavender',
    swatches: ['#141B2D', '#202A3E', '#6C63B5', '#B7A9F4', '#8DD6BA', '#EDF0F7'],
    previewBg: '#141B2D',
    previewSurface: '#202A3E',
    previewPrimary: '#B7A9F4',
    previewAccent: '#8DD6BA',
  },
  {
    id: 'obsidian-amber',
    name: 'Obsidian Amber',
    subtitle: 'Warm espresso charcoal with muted gold & sage highlights',
    swatches: ['#161412', '#211E1B', '#B8914B', '#DFB977', '#90C8A0', '#F4EFE9'],
    previewBg: '#161412',
    previewSurface: '#211E1B',
    previewPrimary: '#DFB977',
    previewAccent: '#90C8A0',
  },
  {
    id: 'nordic-ocean',
    name: 'Nordic Ocean',
    subtitle: 'Deep fjord slate-teal with calm glacier sky highlights',
    swatches: ['#101A21', '#18252F', '#4E8FA3', '#82C4D4', '#86D1B8', '#EAF2F6'],
    previewBg: '#101A21',
    previewSurface: '#18252F',
    previewPrimary: '#82C4D4',
    previewAccent: '#86D1B8',
  },
  {
    id: 'graphite-rose',
    name: 'Graphite Rose',
    subtitle: 'Neutral carbon graphite with dusty rose & mint accents',
    swatches: ['#16161A', '#202026', '#A8677E', '#DF9EB4', '#8ED1B5', '#F1EFF5'],
    previewBg: '#16161A',
    previewSurface: '#202026',
    previewPrimary: '#DF9EB4',
    previewAccent: '#8ED1B5',
  },
];
