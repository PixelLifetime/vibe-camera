/** iPhone and iPad follow rules of their own, in each browser there. An iPad calls itself a Mac, but has touch. */
export const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Opened from the home screen rather than in a browser tab. */
export const INSTALLED = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
