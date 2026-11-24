import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import {
    HealthCheck,
    HealthCheckService,
    TypeOrmHealthIndicator,
    MemoryHealthIndicator,
    DiskHealthIndicator,
} from '@nestjs/terminus';

@ApiTags('Health & Monitoring')
@Controller('api/health')
export class HealthController {
    constructor(
        private readonly health: HealthCheckService,
        private readonly db: TypeOrmHealthIndicator,
        private readonly memory: MemoryHealthIndicator,
        private readonly disk: DiskHealthIndicator,
    ) {}

    @Get()
    @HealthCheck()
    @ApiOperation({
        summary: 'Full system health check',
        description: 'Checks database connectivity, heap memory (<512MB), RSS memory (<1GB), and disk usage (<90%). ' +
            'Returns HTTP 200 when all checks pass, HTTP 503 when any check fails. ' +
            'Use this endpoint with UptimeRobot or any uptime monitor.',
    })
    @ApiResponse({
        status: 200,
        description: 'All systems healthy',
        schema: {
            example: {
                status: 'ok',
                info: {
                    database: { status: 'up' },
                    memory_heap: { status: 'up' },
                    memory_rss: { status: 'up' },
                    disk: { status: 'up' },
                },
                error: {},
                details: {},
            },
        },
    })
    @ApiResponse({
        status: 503,
        description: 'One or more checks failed',
        schema: {
            example: {
                status: 'error',
                info: {},
                error: { database: { status: 'down', message: 'Connection refused' } },
                details: {},
            },
        },
    })
    check() {
        return this.health.check([
            () => this.db.pingCheck('database'),
            () => this.memory.checkHeap('memory_heap', 512 * 1024 * 1024),
            () => this.memory.checkRSS('memory_rss', 1024 * 1024 * 1024),
            () => this.disk.checkStorage('disk', { thresholdPercent: 0.9, path: '/' }),
        ]);
    }

    @Get('db')
    @HealthCheck()
    @ApiOperation({ summary: 'Database connectivity check only' })
    @ApiResponse({ status: 200, description: 'Database is reachable' })
    @ApiResponse({ status: 503, description: 'Database is unreachable' })
    checkDb() {
        return this.health.check([
            () => this.db.pingCheck('database'),
        ]);
    }

    @Get('memory')
    @HealthCheck()
    @ApiOperation({ summary: 'Memory usage check only' })
    @ApiResponse({ status: 200, description: 'Memory within acceptable limits' })
    @ApiResponse({ status: 503, description: 'Memory threshold exceeded' })
    checkMemory() {
        return this.health.check([
            () => this.memory.checkHeap('memory_heap', 512 * 1024 * 1024),
            () => this.memory.checkRSS('memory_rss', 1024 * 1024 * 1024),
        ]);
    }
}
