import type { DreamArtwork } from '@/types/finance';

/** Local placeholder artwork options available on the Dream Board. */
export const DREAM_ARTWORKS: DreamArtwork[] = [
  'headphones',
  'keyboard',
  'camera',
  'earbuds',
  'lamp',
  'sneakers',
  'generic',
];

export const DREAM_ARTWORK_LABELS: Record<DreamArtwork, string> = {
  headphones: 'Headphones',
  keyboard: 'Keyboard',
  camera: 'Instant camera',
  earbuds: 'Wireless earbuds',
  lamp: 'Desk lamp',
  sneakers: 'Sneakers',
  generic: 'Gift box',
};
