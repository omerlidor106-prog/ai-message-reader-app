// This app's page: the reading engine (js/reading.js, shared with the visual learner)
// over the whole page, plus the offline worker.

import { initReading } from './reading.js';

initReading();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
