import * as z from 'zod';

const AcmeCertificateSchena = z.object({
  domain: z.object({
    main: z.string().trim(),
    sans: z.array(z.string().trim()).optional(),
  }),
  certificate: z.string().trim(),
  key: z.string().trim(),
  Store: z.string().trim(),
});

const AcmeProviderSchema = z.object({
  Account: z.object({
    Email: z.email(),
    Registration: z.object({
      body: z.object({
        status: z.string(),
      }),
      uri: z.string(),
    }),
    PrivateKey: z.string(),
  }),
  Certificates: z.array(AcmeCertificateSchena).default([]),
});

const AcmeFileSchema = z.record(z.string(), AcmeProviderSchema);

export function parseTraefikAcmeFile(data: string) {
  return AcmeFileSchema.parse(JSON.parse(data));
}
