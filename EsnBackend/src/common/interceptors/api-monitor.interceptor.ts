import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { ApiMonitorService } from '../services/api-monitor.service';

@Injectable()
export class ApiMonitorInterceptor implements NestInterceptor {
  constructor(private readonly monitorService: ApiMonitorService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const url: string = req.originalUrl || req.url || '';

    // Avoid self-logging monitor polls and static favicon requests
    if (url.includes('/admin/api-monitor') || url === '/favicon.ico') {
      return next.handle();
    }

    const start = Date.now();
    const method: string = req.method || 'GET';
    const ip: string =
      (req.headers?.['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      '';

    return next.handle().pipe(
      tap(() => {
        this.monitorService.record({
          direction: 'INCOMING',
          provider: 'INTERNAL',
          method,
          url,
          statusCode: res?.statusCode || 200,
          durationMs: Date.now() - start,
          userEmail: req.user?.email || null,
          companyId: req.user?.companyId || null,
          ipAddress: ip,
        });
      }),
      catchError((err) => {
        const status = err?.status || err?.getStatus?.() || 500;
        const msg =
          typeof err?.response === 'string'
            ? err.response
            : err?.response?.message || err?.message || 'Internal Server Error';
        this.monitorService.record({
          direction: 'INCOMING',
          provider: 'INTERNAL',
          method,
          url,
          statusCode: Number(status),
          durationMs: Date.now() - start,
          userEmail: req.user?.email || null,
          companyId: req.user?.companyId || null,
          ipAddress: ip,
          errorMessage: Array.isArray(msg) ? msg.join('; ') : String(msg),
        });
        return throwError(() => err);
      }),
    );
  }
}
