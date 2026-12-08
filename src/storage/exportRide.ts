import type { Ride } from '../workout/types';
import { download, safeFilename } from './download';
import { encodeFit } from './fit';

export function downloadFit(ride: Ride): void {
  const day = new Date(ride.startTime).toISOString().slice(0, 16).replace(/[:T]/g, '-');
  download(`${day}-${safeFilename(ride.name)}.fit`, encodeFit(ride), 'application/octet-stream');
}
