import { initAssets, startIntegrations, startServer } from './app.js';
/* eslint-disable no-console */
import { consoleError, consoleHighlight } from './utils/console.js';

async function startOntime() {
  try {
    console.log('\n');
    consoleHighlight('Request: Initialise assets...');
    await initAssets();

    console.log('\n');
    consoleHighlight('Request: Start server...');
    await startServer();
  } catch (error) {
    consoleError(`Request failed: ${error}`);
    // a server which did not start must not look alive to the container, eg: a bad project in the import folder
    process.exit(1);
  }

  try {
    console.log('\n');
    consoleHighlight('Request: Start integrations...');
    await startIntegrations();
  } catch (error) {
    // the server is up and answering, so this does not stop it
    consoleError(`Request failed: ${error}`);
  }
}

startOntime();
