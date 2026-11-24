import { utilities as nestWinstonModuleUtilities } from 'nest-winston';
import * as winston from 'winston';

// Ensure .env values are available at config-evaluation time
// (ConfigModule loads them later, but winstonConfig is a static import)
require('dotenv').config();

const { combine, timestamp, errors, json } = winston.format;

const isDev = process.env.NODE_ENV !== 'production';

// Winston level hierarchy (lower number = higher priority):
//   error(0) > warn(1) > info(2) > http(3) > verbose(4) > debug(5) > silly(6)
//
// NestJS → Winston level mapping:
//   logger.log()     → info    (2)
//   logger.warn()    → warn    (1)
//   logger.error()   → error   (0)
//   logger.debug()   → debug   (5)   ← needs level:'debug' or lower to appear
//   logger.verbose() → verbose (4)
//
// Setting level:'debug' shows everything from error(0) through debug(5).
export const winstonConfig: winston.LoggerOptions = {
    level: isDev ? 'debug' : 'info',
    format: combine(
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        errors({ stack: true }),
        isDev
            ? nestWinstonModuleUtilities.format.nestLike('ESN', {
                  prettyPrint: true,
                  colors: true,
              })
            : json(), // structured JSON in production for log aggregators
    ),
    transports: [
        // Console — debug in dev so all log levels are visible in terminal
        new winston.transports.Console({
            level: isDev ? 'debug' : 'info',
        }),

        // Error log file — errors only
        new winston.transports.File({
            filename: 'logs/error.log',
            level: 'error',
            maxsize: 10 * 1024 * 1024, // 10MB
            maxFiles: 5,
            tailable: true,
        }),

        // Combined log file — all levels including debug
        new winston.transports.File({
            filename: 'logs/combined.log',
            level: isDev ? 'debug' : 'info',
            maxsize: 20 * 1024 * 1024, // 20MB
            maxFiles: 10,
            tailable: true,
        }),
    ],
    // Don't crash on unhandled exceptions — already handled in main.ts
    exitOnError: false,
};
