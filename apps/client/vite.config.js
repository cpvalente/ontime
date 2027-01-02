import path from 'path';

import { sentryVitePlugin } from '@sentry/vite-plugin';
import legacy from '@vitejs/plugin-legacy';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { compression } from 'vite-plugin-compression2';
import svgrPlugin from 'vite-plugin-svgr';

import { ONTIME_VERSION } from './src/ONTIME_VERSION.js';

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;

const compiler = {
  compilationMode: 'annotation',
};

export default defineConfig({
  base: './', // Ontime cloud: we use relative paths to allow them to reference a dynamic base set at runtime
  define: {
    // docker builds are flagged with IS_DOCKER, NODE_ENV must stay production so React and Sentry build for production
    'import.meta.env.IS_DOCKER': process.env.IS_DOCKER === 'true',
  },
  plugins: [
    legacy({
      targets: ['safari >= 14.1'],
    }),
    react({ compiler }),
    svgrPlugin(),
    sentryAuthToken &&
      sentryVitePlugin({
        org: 'get-ontime',
        project: 'ontime',
        include: './build',
        authToken: sentryAuthToken,
        release: ONTIME_VERSION,
        deploy: {
          env: 'production',
        },
        bundleSizeOptimizations: {
          excludeDebugStatements: true,
          excludeReplayIframe: true,
          excludeReplayShadowDom: true,
          excludeReplayWorker: true,
        },
      }),
    compression({
      algorithm: 'brotliCompress',
      exclude: /\.(html)$/, // Ontime cloud: Exclude HTML files from compression so we can change the base property at runtime
    }),
  ],
  server: {
    port: 3000,
    proxy: {
      '^/login*': {
        target: 'http://localhost:4001/',
        changeOrigin: true,
        configure: logProxyRequests,
      },
      '^/data*': {
        target: 'http://localhost:4001/',
        changeOrigin: true,
        configure: logProxyRequests,
      },
      '^/api*': {
        target: 'http://localhost:4001/',
        changeOrigin: true,
        configure: logProxyRequests,
      },
      '^/mcp': {
        target: 'http://localhost:4001/',
        changeOrigin: true,
        configure: logProxyRequests,
      },
      '^/ws*': {
        target: 'http://localhost:4001/',
        changeOrigin: true,
        configure: logProxyRequests,
        ws: true,
      },
      '^/external/': {
        target: 'http://localhost:4001/',
        changeOrigin: true,
        configure: logProxyRequests,
      },
      '^/user*': {
        target: 'http://localhost:4001/',
        changeOrigin: true,
        configure: logProxyRequests,
        ws: true,
      },
    },
  },
  test: {
    globals: true,
    dom: true,
    // test files share happy-dom globals and module state, suspect this first if tests become flaky
    isolate: false,
  },
  build: {
    outDir: './build',
    sourcemap: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: `
        @use '@/theme/themeTokens' as *;
        `,
      },
    },
  },
});

function logProxyRequests(proxy) {
  proxy.on('proxyReq', (_proxyReq, req, _res) => {
    console.log('Proxy:', req.method, req.url);
  });
}
