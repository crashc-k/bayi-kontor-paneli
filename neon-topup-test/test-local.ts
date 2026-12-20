// Yerel test koşucusu: setup + validate + recover-test, tek bellek (PGlite) DB'de, .env okumadan.
process.env.DB_MODE = 'local';

async function main() {
  const { setup } = await import('./setup');
  const { runValidationSuite } = await import('./validate');
  const { run } = await import('./recover-test');

  console.log('=== [1/3] setup ===');
  await setup();
  console.log('\n=== [2/3] validate ===');
  await runValidationSuite();
  console.log('\n=== [3/3] recover-test ===');
  await run();
  console.log('\nYEREL TEST: HEPSİ GEÇTİ');
  process.exit(0);
}

main().catch((err) => {
  console.error('\nYEREL TEST BAŞARISIZ:', err);
  process.exit(1);
});
