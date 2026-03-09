import app from './app';
import { config } from './config';
import { connectDB } from './config/db';

async function main() {
  await connectDB();

  app.listen(config.port, () => {
    console.log(`🚀 Pharma DT Platform running on port ${config.port}`);
    console.log(`   Environment: ${config.nodeEnv}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
