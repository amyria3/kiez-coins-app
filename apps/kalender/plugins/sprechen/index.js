// Config Plugin „Sprechen“ (2026-12-29): legt den Einstieg für Siri, Aktionstaste und Kontrollzentrum
// (TerminPerSpracheIntent.swift) in das App-Ziel. Mehr Adressraum (extended-virtual-addressing) ist bewusst nicht
// gesetzt: Apples Schnittstelle kann die Fähigkeit nicht einschalten (2026-12-29), das 574-MB-Modell sollte ohne sie laufen (am Gerät prüfen).
// Nichts unter ios/ von Hand: Das Plugin schreibt beim Prebuild (Continuous Native Generation).
const fs = require('fs');
const path = require('path');
const { IOSConfig, withDangerousMod, withXcodeProject } = require('expo/config-plugins');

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

module.exports = function withSprechen(config) {
  return withIntentFile(config);
};
