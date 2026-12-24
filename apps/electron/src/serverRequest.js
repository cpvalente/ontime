/**
 * Sends a request to the Ontime server
 * @param {string} url
 * @param {RequestInit} [init]
 * @returns {Promise<Response>}
 * @throws with a message for the user, when the server refuses or does not answer
 */
async function requestFromServer(url, init) {
  const response = await fetch(url, init).catch(() => {
    throw new Error('Could not reach Ontime');
  });
  if (!response.ok) {
    const { message } = await response.json().catch(() => ({}));
    throw new Error(message || `The server answered ${response.status}`);
  }
  return response;
}

module.exports = { requestFromServer };
