import type { App } from '../app';
import { ridePictures, type Variant } from '../game/ridePicture';
import { saveRide } from '../storage/db';
import { safeFilename } from '../storage/download';
import type { Ride } from '../workout/types';
import { button, el } from './dom';

export function downloadPicture(ride: Ride, variant: Variant): void {
  const url = ride.pictures?.[variant];
  if (!url) return;
  const a = el('a', { href: url, download: `${safeFilename(ride.name)}-${variant === 'square' ? '1080x1080' : '1200x630'}.png` });
  a.click();
}

/** Makes the ride's pictures if it has none yet (older rides) and keeps them with it. */
export function ensurePictures(app: App, ride: Ride): boolean {
  if (ride.pictures) return true;
  try {
    ride.pictures = ridePictures(ride);
  } catch {
    return false;
  }
  void saveRide(ride).catch(() => app.toast('The picture could not be saved with the ride'));
  return true;
}

export function ridePicturePanel(app: App, ride: Ride): HTMLElement | null {
  if (!ensurePictures(app, ride)) return null;
  return el(
    'div',
    { class: 'picture' },
    el('img', { src: ride.pictures!.square, alt: `Pixel art of ${ride.name}` }),
    el(
      'div',
      { class: 'row' },
      button('DOWNLOAD PICTURE', () => downloadPicture(ride, 'square'), 'primary'),
      button('WIDE VERSION', () => downloadPicture(ride, 'wide')),
    ),
  );
}
