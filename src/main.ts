#!/usr/bin/env node

/**
 * Traefik certificate extractor
 * Author: Martin Dagarin
 * License: MIT
 */

import Docker from 'dockerode';
import fs from 'fs';
import { watch } from 'fs/promises';
import { DateTime } from 'luxon';
import os from 'os';
import path from 'path';

import { getArguments } from './args.js';
import { parseTraefikAcmeFile } from './traefik.js';

function decodeBase64(value: string): string {
  return Buffer.from(value, 'base64').toString('utf-8');
}

function splitCertificateChain(value: string, startLabel: string = 'BEGIN CERTIFICATE', endLabel: string = 'END CERTIFICATE'): string[] {
  const certificates: string[] = [];

  // Configuration
  startLabel = `-----${startLabel}-----`;
  endLabel = `-----${endLabel}-----`;

  let index = 0, beginIndex, endIndex;
  do {
    beginIndex = value.indexOf(startLabel, index);
    if (beginIndex == - 1)
      break;

    endIndex = value.indexOf(endLabel, index);
    if (endIndex == - 1)
      break;
    if ((endIndex + endLabel.length) > value.length)
      break;
    
    certificates.push(value.substring(beginIndex, endIndex + endLabel.length));
    index = endIndex + endLabel.length;
  } while (index < value.length);

  return certificates;
}

async function main() {
  // Get CLI arguments
  const argv = getArguments();

  // Check if certificate file exists
  if (!fs.existsSync(argv.file) || !fs.statSync(argv.file).isFile()) {
    throw new Error(`File ${argv.file} doesn't exist`);
  }

  // Create destination directory if it doesn't exists
  if (!fs.existsSync(argv.directory)) {
    if (!fs.statSync(argv.directory).isDirectory()) {
      throw new Error(`${argv.directory} is not a directory`);
    }
    fs.mkdirSync(argv.directory, { recursive: true });
  }

  // Read ACME file
  const file = fs.readFileSync(argv.file, 'utf8');
  const data = parseTraefikAcmeFile(file);

  const domainsWithChanges: string[] = [];

  const providers = Object.keys(data); // Get providers
  for (const provider of providers) {
    if (argv['exclude-provider'].includes(provider)) // Provider excluded from processing
      continue;
    if (argv['include-provider'].length > 0 && !argv['include-provider'].includes(provider)) // Provider not included
      continue;
    
    if (!(provider in data) || !data[provider] || !data[provider].Certificates || data[provider].Certificates.length <= 0) {
      if (argv.verbose)
        console.info(`${DateTime.now().toISO()} Provider ${provider} has no certificates`);
      continue;
    } else {
      if (argv.verbose)
        console.info(`${DateTime.now().toISO()} Provider ${provider} has ${data[provider].Certificates.length} certificates`);
    }

    // Make sure that provider directory exists
    const providerDirectoryPath: string = path.join(argv.directory, provider);
    if (!fs.existsSync(providerDirectoryPath)) {
      fs.mkdirSync(providerDirectoryPath, { recursive: true });
    } else if (!fs.statSync(providerDirectoryPath).isDirectory()) {
      throw new Error(`${providerDirectoryPath} is not a directory`);
    }

    // Process each certificate of provider
    for (const certficate of data[provider].Certificates) {
      const records: { name: string, filename: string, value: string }[] = [];
      let value: string;

      // Private key
      value = decodeBase64(certficate.key);
      records.push({
        name: 'key',
        filename: `${argv['key-name']}.${argv['key-ext']}`,
        value: value,
      });
      value = value.replace(/RSA PRIVATE KEY-----/g,'PRIVATE KEY-----');
      records.push({
        name: 'key2',
        filename: `${argv['key2-name']}.${argv['key-ext']}`,
        value: value,
      });

      // Certificate with chain
      value = decodeBase64(certficate.certificate);
      records.push({
        name: 'fullchain',
        filename: `${argv['fullchain-name']}.${argv['crt-ext']}`,
        value: value,
      });

      const certificates: string[] = splitCertificateChain(value);
      if (certificates.length > 0) {
        records.push({
          name: 'cert',
          filename: `${argv['cert-name']}.${argv['crt-ext']}`,
          value: certificates[0]! + os.EOL,
        });
      }
      if (certificates.length > 1) {
        records.push({
          name: 'chain',
          filename: `${argv['chain-name']}.${argv['crt-ext']}`,
          value: certificates.slice(1).join(os.EOL + os.EOL) + os.EOL,
        });
      }
      
      // Build list of domains for certicate
      const domains = [];
      if (certficate.domain.main && !certficate.domain.main.startsWith('*'))
        domains.push(certficate.domain.main);
      if (certficate.domain.sans)
        for (const domain of certficate.domain.sans)
          if (!domain.startsWith('*') && !domains.includes(domain))
            domains.push(domain);

      // Save certificates for each domain
      for (const domain of domains) {
        if (argv.exclude.includes(domain)) // Exluded domains
          continue;
        if (argv.include.length > 0 && !argv.include.includes(domain)) // Not included domains
          continue;

        // Check if certificate already changed for certain domain
        if (domainsWithChanges.includes(domain)) {
          if (argv.verbose)
            console.info(`Domain ${domain} already updated`);
          continue;
        }
        
        // Make sure that provider directory exists
        const domainDirectoryPath: string = path.join(providerDirectoryPath, domain);
        if (!fs.existsSync(domainDirectoryPath)) {
          fs.mkdirSync(domainDirectoryPath, { recursive: true });
        } else if (!fs.statSync(domainDirectoryPath).isDirectory()) {
          throw new Error(`${domainDirectoryPath} is not a directory`);
        }

        let oldValue: string | null = null;
        let changes: boolean = false;
        for (const record of records) {
          // Certificate file
          const filePath = path.join(domainDirectoryPath, record.filename);
          if (fs.existsSync(filePath))
            oldValue = fs.readFileSync(filePath, { encoding: 'utf8' });
          else
            oldValue = null;
          if (record.value != oldValue) {
            fs.writeFileSync(filePath, record.value, { encoding: 'utf8' });
            if (argv.verbose && !changes) {
              console.info(`Domain ${domain} has changes`);
              changes = true;
              domainsWithChanges.push(domain);
            }
          }
        }

        if (argv.verbose)
          console.info(`${DateTime.now().toISO()} Extracted certificates for ${domain}`);
      }
    }
  }

  // Restart docker containers
  if (argv.docker) {
    const url = new URL(argv.docker);
    let docker;
    if (url.protocol == 'unix:') {
      docker = new Docker({
        socketPath: url.pathname,
      });
    } else {
      docker = new Docker({
        host: (url.protocol + '//').replace('tcp://', '') + url.host,
        port: url.port ?? (url.protocol == 'http:' ? 80 : (url.protocol == 'https:' ? 443 : 2375)),
        ...(() => {
          const files = ['ca', 'cert', 'key'];
          const params: { [key: string]: string } = {};
          url.searchParams.forEach((value, key) => {
            if (files.includes(key) && fs.existsSync(value)) {
              params[key] = fs.readFileSync(value, { encoding: 'utf8' });
            } else {
              params[key] = value;
            }
          });
          return params;
        })(),
      });
    }

    const containers = await docker.listContainers({
      filters: {
        label: [
          'tce.restart=true',
        ],
        status: ['running'],
      }
    });
    for (const container of containers) {
      try {
        // Only restart containers that don't have domain specified or that domain changed
        const domains: string[] = (('tce.domains' in container.Labels) && container.Labels['tce.domains']) ? container.Labels['tce.domains'].split(',').map(v => v.trim()) : [];
        if (domains.length == 0 || domains.some(value => domainsWithChanges.includes(value))) {
          await docker.getContainer(container.Id).restart();
          if (argv.verbose)
            console.info(`${DateTime.now().toISO()} Container ${container.Names.join(',')} restarted`);
        }
      } catch (e) {
        console.error(e);
      }
    }
  }

  return argv;
}

main().then(argv => {
  if (argv.verbose)
    console.info(`${DateTime.now().toISO()} Done`);
  return argv;
}).catch(error => {
  console.error(error);
  process.exit(1);
}).then(async (argv) => {
  if (!argv.watch)
    return;

  if (argv.verbose)
    console.info(`${DateTime.now().toISO()} Started watching ${argv.file}`);

  const ac = new AbortController();
  const watcher = watch(argv.file, { signal: ac.signal });

  process.once('SIGINT', () => ac.abort());
  process.once('SIGTERM', () => ac.abort());

  for await (const _event of watcher) {
    if (argv.verbose)
      console.info(`${DateTime.now().toISO()} Detected changes of ${argv.file}`);
    try {
      await main();
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError'))
        console.error(`${DateTime.now().toISO()} ${error}`);
      process.exit(1);
    }
  }
});
