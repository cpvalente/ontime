const { networkInterfaces } = require('os');

/**
 * Where other devices on the network can open Ontime
 * Keep in step with the server's utils/network.ts, which lists the same addresses in the editor
 * @param {number} port
 * @returns {string[]}
 */
function getNetworkAddresses(port) {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net.family === 'IPv4' && !net.internal)
    .map((net) => `http://${net.address}:${port}`);
}

module.exports = { getNetworkAddresses };
