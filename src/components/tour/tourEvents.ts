export const TOUR_START_EVENT = 'finanzas360:tour:start';

export type TourTarget = 'pdf' | 'reconciliation';

export type TourStartDetail = {
  target: TourTarget;
};

export function dispatchTourStart(target: TourTarget) {
  window.dispatchEvent(new CustomEvent<TourStartDetail>(TOUR_START_EVENT, { detail: { target } }));
}

