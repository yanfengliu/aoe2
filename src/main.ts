import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import './styles.css';
import './hudGameMenu.css';
import './setup.css';
import './replay.css';
import './replayTimeline.css';
import './hudChrome.css';
import './hudResult.css';
import './hudIcons.css';
import './hudCommandPanel.css';
import './hudCounters.css';
import './hudAtelier.css';
import './hudProduction.css';
import './hudMaterials.css';

import { renderFatalStartupError } from './app/bootstrap/renderFatalStartupError';
import { mountSetupScreen, shouldShowSetupScreen } from './app/bootstrap/setupScreen';

// A bare visit gets the match setup screen (spec §4.6); Start writes the
// choices into the URL this app already reads and reloads into the match.
// Any visit WITH params — every test, harness, and shared link — boots
// straight into the game exactly as before.
if (shouldShowSetupScreen(window.location.href)) {
  mountSetupScreen(document.body);
} else {
  void import('./app/bootstrap/createApp').then(({ createApp }) => createApp()).catch((error: unknown) => {
    console.error('[aoe2] startup failed', error);
    renderFatalStartupError(error);
  });
}
