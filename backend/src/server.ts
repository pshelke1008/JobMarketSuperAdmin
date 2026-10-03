import app from './app';
import { env } from './config/env';
import { checkDatabaseConnection } from './config/database/pool';
import { connectRedis } from './config/redis';
import { logger } from './utils/logger';

const startServer = async () => {
  try {
    const port = env.PORT || 5010;
    app.listen(port, () => {
      console.log(`🛡️ SuperAdmin Backend running on port ${port}`);
      logger.info(`🛡️ SuperAdmin Backend running on port ${port}`);
    });

    checkDatabaseConnection().catch(() => null);
    connectRedis().catch(() => null);
  } catch (error) {
    logger.error('Failed to start SuperAdmin Backend:', error);
    process.exit(1);
  }
};

startServer();
