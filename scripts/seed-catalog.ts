import 'dotenv/config';
import { seedCatalogFromMock } from '../src/modules/agents/seed';
import { shutdown } from '../src/index';

async function main() {
  const result = await seedCatalogFromMock();
  console.log(JSON.stringify(result));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await shutdown();
  });
