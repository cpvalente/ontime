import * as esbuild from 'esbuild';

const isDocker = process.env.NODE_ENV === 'docker';

const sharedOptions = {
  logLevel: 'error',
  platform: 'node',
  target: ['node24'],
  format: 'cjs',
  tsconfig: 'tsconfig.app.json',
  bundle: true,
  minify: true,
  legalComments: 'external',
  dropLabels: ['DEV'],
};

await esbuild.build({
  ...sharedOptions,
  entryPoints: isDocker ? ['src/index.ts'] : ['src/app.ts'],
  outfile: isDocker ? 'dist/docker.cjs' : 'dist/index.cjs',
});

/** the desktop entry loads index.cjs at runtime instead of embedding a second copy of the server */
const useServerBundle = {
  name: 'use-server-bundle',
  setup(build) {
    build.onResolve({ filter: /^\.\/app\.js$/ }, () => ({ path: './index.cjs', external: true }));
  },
};

if (!isDocker) {
  await esbuild.build({
    ...sharedOptions,
    entryPoints: ['src/desktop.ts'],
    outfile: 'dist/desktop.cjs',
    plugins: [useServerBundle],
  });
}
