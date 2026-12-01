import { readdirSync } from 'node:fs';

// Import tests in this process, including in environments that block child processes.
const directory = new URL('./', import.meta.url);
for (const name of readdirSync(directory).filter(name => name.endsWith('.test.mjs')).sort()) {
  await import(new URL(name, directory));
}
