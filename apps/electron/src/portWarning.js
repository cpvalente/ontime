/**
 * The server falls back to a port from the OS when it cannot open the saved one,
 * and reports it as an error like "Port unavailable port=4001 fallback=53812"
 * @param {string} message - an error the server escalated
 * @returns {number | null} the port the server could not open, null for any other error
 */
function getUnavailablePort(message) {
  const match = /^Port unavailable\b.*\bport=(\d+)/.exec(message);
  return match ? Number(match[1]) : null;
}

module.exports = { getUnavailablePort };
