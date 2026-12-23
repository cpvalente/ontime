/**
 * Creates the handler which exports the loaded project
 * A download the server refuses ends without telling why, so the server is asked first and only then the download starts
 * @param {(url: string) => Promise<Response>} fetchUrl - requests with the session of the window, as the download does
 * @param {(url: string) => void} download - downloads a url
 * @param {(message: string) => void} showError - tells the user why there is no file
 */
function createExportProject(fetchUrl, download, showError) {
  return async function exportProject(url) {
    try {
      const response = await fetchUrl(url).catch(() => {
        throw new Error('Could not reach Ontime');
      });
      if (!response.ok) {
        // a refused login is not JSON
        const { message } = await response.json().catch(() => ({}));
        throw new Error(message || `The server answered ${response.status}`);
      }
      // only the answer matters, the download asks for the file again
      await response.body?.cancel();
      download(url);
    } catch (error) {
      showError(error.message);
    }
  };
}

module.exports = { createExportProject };
