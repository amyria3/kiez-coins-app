// Config Plugin „Sprechen“ (2026-12-29): legt den Einstieg für Siri, Aktionstaste und Kontrollzentrum
// (TerminPerSpracheIntent.swift) in das App-Ziel und setzt Mikrofon-Text und Speicher-Berechtigung für das Sprachmodell.
// Nichts unter ios/ von Hand: Das Plugin schreibt beim Prebuild (Continuous Native Generation).
const fs = require('fs');
const path = require('path');
const { IOSConfig, withDangerousMod, withEntitlementsPlist, withXcodeProject } = require('expo/config-plugins');

const FILE = 'TerminPerSpracheIntent.swift';

function withIntentFile(config) {
  config = withDangerousMod(config, [
    'ios',
    (c) => {
      const name = IOSConfig.XcodeUtils.getProjectName(c.modRequest.projectRoot);
      const dir = path.join(c.modRequest.platformProjectRoot, name);
      fs.copyFileSync(require.resolve(`./${FILE}`), path.join(dir, FILE));
      return c;
    },
  ]);
  return withXcodeProject(config, (c) => {
    const name = IOSConfig.XcodeUtils.getProjectName(c.modRequest.projectRoot);
    const project = c.modResults;
    if (!project.hasFile(`${name}/${FILE}`)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({ filepath: `${name}/${FILE}`, groupName: name, project });
    }
    return c;
  });
}

// Großes Modell (574 MB): Apple empfiehlt dafür mehr Adressraum, whisper.rn ebenso
function withMemory(config) {
  return withEntitlementsPlist(config, (c) => {
    c.modResults['com.apple.developer.kernel.extended-virtual-addressing'] = true;
    return c;
  });
}

module.exports = function withSprechen(config) {
  return withMemory(withIntentFile(config));
};
