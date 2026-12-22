/* Radar Galactique — le simulateur tourne ici, hors de la page, pour ne jamais la figer. */
/* global RadarCalc */
self.onmessage = (e) => {
  const { calcUrl, opts } = e.data;
  try {
    if (!self.RadarCalc) importScripts(calcUrl);
    opts.onProgress = (p) => self.postMessage({ progress: p });
    const t0 = Date.now();
    const r = opts.attackers ? RadarCalc.simulateMulti(opts) : RadarCalc.simulate(opts);
    r.ms = Date.now() - t0;
    self.postMessage({ result: r });
  } catch (err) {
    self.postMessage({ error: String(err && err.message || err) });
  }
};
