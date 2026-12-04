import arms from '../assets/photos/arms.webp';
import armsThumb from '../assets/photos/arms-thumb.webp';
import chest from '../assets/photos/chest.webp';
import chestThumb from '../assets/photos/chest-thumb.webp';
import dumbbells from '../assets/photos/dumbbells.webp';
import dumbbellsThumb from '../assets/photos/dumbbells-thumb.webp';
import legs from '../assets/photos/legs.webp';
import legsThumb from '../assets/photos/legs-thumb.webp';
import shoulders from '../assets/photos/shoulders.webp';
import shouldersThumb from '../assets/photos/shoulders-thumb.webp';

export interface Photo { src: string; thumb: string; alt: string }

const PHOTOS = {
  chest: { src: chest, thumb: chestThumb, alt: 'Dumbbell chest press' },
  shoulders: { src: shoulders, thumb: shouldersThumb, alt: 'Dumbbell shoulder press' },
  legs: { src: legs, thumb: legsThumb, alt: 'Dumbbell lunge' },
  arms: { src: arms, thumb: armsThumb, alt: 'Dumbbell curl' },
  dumbbells: { src: dumbbells, thumb: dumbbellsThumb, alt: 'Pair of dumbbells' },
} satisfies Record<string, Photo>;

/** Picks a header photo from the workout title. Credits: src/assets/photos/CREDITS.md */
export function photoFor(title: string): Photo {
  const t = title.toLowerCase();
  if (t.includes('chest')) return PHOTOS.chest;
  if (t.includes('back')) return PHOTOS.dumbbells;
  if (t.includes('shoulder')) return PHOTOS.shoulders;
  if (/leg|quad|ham|glute|calf|calves/.test(t)) return PHOTOS.legs;
  if (/arm|bicep|tricep/.test(t)) return PHOTOS.arms;
  return PHOTOS.dumbbells;
}
