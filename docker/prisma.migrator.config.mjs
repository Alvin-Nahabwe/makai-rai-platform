// Prisma's configuration inside the migrator image, where it is /app/prisma.config.mjs (scripts/migrator-image.mjs).
// The repository's own prisma.config.ts runs the seed from its source with tsx, and the image has neither. The compose file
// gives the container its variables, so no .env file is read.
const config = {
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.mjs',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
};

export default config;
