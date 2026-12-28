/**
 * Stands in for the server desktop entry, FAKE_SERVER picks the behaviour under test
 */
const behaviour = process.env.FAKE_SERVER;

if (behaviour === 'crash') {
  process.exit(1);
}

if (behaviour === 'unrecoverable') {
  process.send({ type: 'error', message: 'broken project', unrecoverable: true });
  setTimeout(() => process.exit(1), 10);
} else {
  if (behaviour === 'requests') {
    process.send({ type: 'show-folder', path: '/projects/one' });
    process.send({ type: 'quit' });
  }
  process.send({ type: 'ready', port: Number(process.env.PORT ?? 4001), message: 'Ontime is running' });
}

process.on('message', (message) => {
  if (message.type === 'shutdown' && behaviour !== 'ignore-shutdown') {
    process.exit(message.code);
  }
});

// keeps the fake alive until told otherwise
setInterval(() => {}, 1000);
