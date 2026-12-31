import yargs from 'yargs';
import * as z from 'zod';

const ArgumentSchema = z.object({
  directory: z.string().trim(),
  exclude: z.array(z.string().trim()),
  file: z.string().trim(),
  include: z.array(z.string().trim()),
  'docker-restart': z.boolean().default(false),
  'exclude-provider': z.array(z.string().trim()),
  'include-provider': z.array(z.string().trim()),
  verbose: z.boolean().default(false),
  watch: z.boolean().default(false),
  'crt-ext': z.string().trim(),
  'key-ext': z.string().trim(),
  'cert-name': z.string().trim(),
  'chain-name': z.string().trim(),
  'fullchain-name': z.string().trim(),
  'key-name': z.string().trim(),
  'key2-name': z.string().trim(),
  docker: z.url().trim().optional(),
});

const args = yargs().options({
  directory: {
    alias: 'o',
    demandOption: true,
    description: 'Output directory, creates if it doesn\'t exist',
    type: 'string',
    ...((process.env.TCE_OUTPUT_DIR) ? { default: process.env.TCE_OUTPUT_DIR } : {}),
  },
  exclude: {
    alias: 'e',
    default: [],
    description: 'Exclude domain',
    type: 'array',
  },
  file: {
    alias: 'f',
    demandOption: true,
    description: 'acme.json file',
    type: 'string',
    ...((process.env.TCE_FILE) ? { default: process.env.TCE_FILE } : {}),
  },
  include: {
    alias: 'i',
    default: [],
    description: 'Include domain',
    type: 'array',
  },
  'exclude-provider': {
    alias: 'x',
    default: [],
    description: 'Exclude listed providers',
    type: 'array',
  },
  'include-provider': {
    alias: 'y',
    default: [],
    description: 'Only process listed providers',
    type: 'array',
  },
  verbose: {
    alias: 'v',
    default: false,
    description: 'Verbose',
    type: 'boolean',
  },
  watch: {
    alias: 'w',
    default: false,
    description: 'Watch file',
    type: 'boolean',
  },
  'crt-ext': {
    default: '.pem',
    describe: 'Certificate file extension',
    type: 'string',
  },
  'key-ext': {
    default: '.pem',
    describe: 'Key file extension',
    type: 'string',
  },
  'cert-name': {
    default: 'cert',
    describe: 'Certificate filename',
    type: 'string',
  },
  'chain-name': {
    default: 'chain',
    describe: 'Certificate chain filename',
    type: 'string',
  },
  'fullchain-name': {
    default: 'fullchain',
    describe: 'Full chain filename',
    type: 'string',
  },
  'key-name': {
    default: 'privkey',
    describe: 'Key filename (RSA PRIVATE KEY)',
    type: 'string',
  },
  'key2-name': {
    default: 'privkey2',
    describe: 'Key filename (PRIVATE KEY)',
    type: 'string',
  },
  docker: {
    example: 'unix:///var/run/docker.sock',
    describe: 'Connect to Docker to restart containers',
    type: 'string',
  }
});

export function getArguments() {
  const data = ArgumentSchema.parse(args.parseSync(process.argv));
  return data;
}
