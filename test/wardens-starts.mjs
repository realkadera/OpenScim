// Test shortcuts into states the full fight reaches, for the starts setup
// no longer offers. "enrage" is the last row start with the whole platform
// back and normal lightning and phantoms; "wave1" to "wave4" are phase three
// just before that siphon wave.
export function startAt(f, start, options = {}) {
  if (start === "enrage") {
    f.configureRunStart({ ...options, wardenStart: "lastRow", lastLightning: "normal", lastPhantoms: "normal" });
    f.lastRow = false;
    f.edge = 45; // CACHE northern row
    return f;
  }
  const wave = /^wave([1-4])$/.exec(start);
  if (wave) {
    f.configureRunStart({ ...options, wardenStart: "final" });
    f.waves = Number(wave[1]) - 1;
    return f;
  }
  f.configureRunStart({ ...options, wardenStart: start });
  return f;
}
