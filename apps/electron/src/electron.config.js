module.exports = {
  appIni: {
    shutdownCode: 99,
  },
  reactAppUrl: {
    development: (port = 3000) => `http://localhost:${port}`,
    production: (port = 4001) => `http://localhost:${port}`,
  },
  server: {
    pathToEntrypoint: '../../extraResources/server/desktop.cjs',
  },
  assets: {
    pathToAssets: './assets/',
  },
};
