const { requestFromServer } = require('./serverRequest.js');

/**
 * Creates the handler which exports the loaded project
 * A download the server refuses ends without telling why, so the server is asked first and only then the download starts
 * @param {(url: string) => void} download - downloads a url
 * @param {(message: string) => void} showError - tells the user why there is no file
 */
function createExportProject(download, showError) {
  return async function exportProject(url) {
    try {
      const response = await requestFromServer(url);
      // only the answer matters, the download asks for the file again
      await response.body?.cancel();
      download(url);
    } catch (error) {
      showError(error.message);
    }
  };
}

module.exports = { createExportProject };
