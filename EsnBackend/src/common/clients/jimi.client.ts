import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import * as crypto from 'crypto';
import { firstValueFrom } from 'rxjs';

export type RelayControlMode = 'SAFE_STOP' | 'ACC_OFF' | 'PROGRESSIVE' | 'IMMEDIATE';

export interface RelayInstructionSpec {
    mode: RelayControlMode;
    instId: string;
    instTemplate: string;
    params: string[];
    commandText: string;
}

const CUSTOM_MODE_COMMANDS: Record<
    Exclude<RelayControlMode, 'SAFE_STOP'>,
    { cutoff: string; restore: { instId: string; instTemplate: string; params: string[]; commandText: string } }
> = {
    ACC_OFF: {
        cutoff: 'RELAY2,1#',
        restore: { instId: '99', instTemplate: '{0}', params: ['RELAY2,0#'], commandText: 'RELAY2,0#' },
    },
    PROGRESSIVE: {
        cutoff: 'RELAY3,ON,10,5#',
        restore: { instId: '99', instTemplate: '{0}', params: ['RELAY3,OFF#'], commandText: 'RELAY3,OFF#' },
    },
    IMMEDIATE: {
        cutoff: 'PRELAY,1#',
        restore: { instId: '114', instTemplate: 'RELAY,0#', params: [], commandText: 'RELAY,0#' },
    },
};

@Injectable()
export class JimiClient {
    private readonly logger = new Logger(JimiClient.name);
    private accessToken: string | null = null;
    private refreshToken: string | null = null;
    private expiryTime: number | null = null;
    private fetchTokenPromise: Promise<string> | null = null;

    constructor(
        private readonly configService: ConfigService,
        private readonly httpService: HttpService,
    ) { }

    private generateSignature(params: Record<string, any>): string {
        this.logger.debug(`Generating signature for params: ${JSON.stringify(params)}`);
        const appSecret = this.configService.get<string>('jimi.appSecret');

        // 1. Sort keys alphabetically
        const sortedKeys = Object.keys(params).sort();

        // 2. Concatenate key + value (no = or ,)
        let paramString = "";
        for (const key of sortedKeys) {
            if (key !== 'sign' && params[key] !== undefined && params[key] !== null) {
                paramString += key + params[key];
            }
        }

        // 3. MD5(appSecret + sortedParams + appSecret)
        const stringToHash = appSecret + paramString + appSecret;

        const signature = crypto
            .createHash('md5')
            .update(stringToHash)
            .digest('hex')
            .toUpperCase();
        
        this.logger.debug(`Signature generated: ${signature}`);
        return signature;
    }

    async getAccessToken(): Promise<string> {
        this.logger.log('Fetching Jimi access token...');
        // If token exists and has > 1 min left, use it
        if (this.accessToken && this.expiryTime && Date.now() < this.expiryTime - 60000) {
            this.logger.debug('Using cached Jimi access token');
            return this.accessToken;
        }

        // If an auth request is already in flight, wait for it
        if (this.fetchTokenPromise) {
            this.logger.debug('Auth request in flight, waiting...');
            return this.fetchTokenPromise;
        }

        this.fetchTokenPromise = (async () => {
            try {
                // If we have a refresh token, try to refresh first
                if (this.refreshToken) {
                    try {
                        this.logger.log('Attempting to refresh Jimi access token...');
                        const token = await this.refreshAccessToken();
                        this.fetchTokenPromise = null;
                        return token;
                    } catch (error) {
                        this.logger.warn(`Failed to refresh token, falling back to full authentication: ${error.message}`);
                    }
                }

                this.logger.log('Performing full Jimi authentication...');
                const baseUrl = this.configService.get<string>('jimi.baseUrl');
                const appKey = this.configService.get<string>('jimi.appKey');
                const userId = this.configService.get<string>('jimi.userId');
                const userPwdMd5 = this.configService.get<string>('jimi.userPwdMd5');

                const timestamp = new Date().toISOString().replace('T', ' ').split('.')[0];

                const params: any = {
                    method: "jimi.oauth.token.get",
                    timestamp,
                    app_key: appKey,
                    format: "json",
                    v: "1.0",
                    sign_method: "md5",
                    user_id: userId,
                    user_pwd_md5: userPwdMd5,
                    expires_in: 7200
                };

                params.sign = this.generateSignature(params);

                const response = await firstValueFrom(
                    this.httpService.post(baseUrl, new URLSearchParams(params).toString(), {
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    })
                );

                const data = response.data;
                if (data.code === '0' || data.code === 0) {
                    this.accessToken = data.result.accessToken;
                    this.refreshToken = data.result.refreshToken;
                    this.expiryTime = Date.now() + (data.result.expiresIn * 1000);
                    this.logger.log('✅ JIMI Authentication Successful');
                    this.fetchTokenPromise = null;
                    return this.accessToken;
                }

                this.logger.error(`❌ JIMI Native Auth Error Response: \n${JSON.stringify(data, null, 2)}`);
                throw new Error(`JIMI Auth Failed: ${data.message || JSON.stringify(data)}`);
            } catch (error) {
                this.fetchTokenPromise = null;
                const errDetails = error.response?.data ? JSON.stringify(error.response.data) : error.message;
                this.logger.error(`❌ JIMI HTTP Connection Error: ${errDetails}`);
                throw error;
            }
        })();

        return this.fetchTokenPromise;
    }

    async refreshAccessToken(): Promise<string> {
        this.logger.log('Refreshing Jimi access token...');
        const baseUrl = this.configService.get<string>('jimi.baseUrl');
        const appKey = this.configService.get<string>('jimi.appKey');
        const timestamp = new Date().toISOString().replace('T', ' ').split('.')[0];

        const params: any = {
            method: "jimi.oauth.token.refresh",
            timestamp,
            app_key: appKey,
            format: "json",
            v: "1.0",
            sign_method: "md5",
            access_token: this.accessToken,
            refresh_token: this.refreshToken,
            expires_in: 7200
        };

        params.sign = this.generateSignature(params);

        const response = await firstValueFrom(
            this.httpService.post(baseUrl, new URLSearchParams(params).toString(), {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            })
        );

        const data = response.data;
        if (data.code === '0' || data.code === 0) {
            this.accessToken = data.result.accessToken;
            this.refreshToken = data.result.refreshToken;
            this.expiryTime = Date.now() + (data.result.expiresIn * 1000);
            this.logger.log('✅ JIMI Token Refreshed Successfully');
            return this.accessToken;
        }
        this.logger.error(`❌ JIMI Token Refresh Failed: ${data.message || JSON.stringify(data)}`);
        throw new Error(`JIMI Token Refresh Failed: ${data.message || JSON.stringify(data)}`);
    }

    async execute<T = any>(method: string, privateParams: Record<string, any> = {}, isRetry = false): Promise<T> {
        this.logger.log(`Executing Jimi method: ${method}`);
        this.logger.debug(`Private params for ${method}: ${JSON.stringify(privateParams)}`);
        
        const accessToken = await this.getAccessToken();
        const baseUrl = this.configService.get<string>('jimi.baseUrl');
        const appKey = this.configService.get<string>('jimi.appKey');
        const timestamp = new Date().toISOString().replace('T', ' ').split('.')[0];

        const commonParams = {
            method,
            timestamp,
            app_key: appKey,
            format: "json",
            v: "1.0",
            sign_method: "md5",
            access_token: accessToken,
        };

        const allParams = { ...commonParams, ...privateParams };
        allParams['sign'] = this.generateSignature(allParams);

        try {
            const response = await firstValueFrom(
                this.httpService.post(baseUrl, new URLSearchParams(allParams).toString(), {
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                })
            );

            const data = response.data;
            if (data.code === '0' || data.code === 0) {
                // Some Jimi APIs use 'result', others use 'data' (especially platform reports)
                const payload = (data.result !== undefined && data.result !== null) ? data.result : data.data;
                this.logger.debug(`API Call Success (${method})`);
                this.logger.debug(`Response from (${method}): ${JSON.stringify(payload)}`);
                return payload;
            }

            // Handle token issues (1004-1006)
            const errCode = Number(data.code);
            if (errCode >= 1004 && errCode <= 1006 && !isRetry) {
                this.logger.warn(`Token expired or invalid (Code ${errCode}). Retrying with fresh token...`);
                this.accessToken = null;
                this.refreshToken = null; // Clear both
                this.expiryTime = null;
                return this.execute(method, privateParams, true);
            }

            this.logger.error(`❌ JIMI API Native Error (${method}): \n${JSON.stringify(data, null, 2)}`);
            throw new Error(`JIMI API Error (${method}): ${data.message || JSON.stringify(data)}`);
        } catch (error) {
            // Check for HTTP 401
            if (error.response?.status === 401 && !isRetry) {
                this.logger.warn(`JIMI HTTP 401 (Unauthorized). Retrying with fresh token...`);
                this.accessToken = null;
                this.refreshToken = null;
                this.expiryTime = null;
                return this.execute(method, privateParams, true);
            }

            const errDetails = error.response?.data ? JSON.stringify(error.response.data) : error.message;
            this.logger.error(`❌ JIMI HTTP Call failed (${method}): ${errDetails}`);
            throw error;
        }
    }

    // Specific Methods

    /** Get all devices for the account or sub-account */
    async getDeviceList(targetAccount?: string) {
        this.logger.log(`Fetching device list for account: ${targetAccount || 'self'}`);
        return this.execute('jimi.user.device.list', {
            target: targetAccount || this.configService.get('jimi.userId'),
        });
    }

    /** Get real-time location for IMEIs */
    async getLocation(imeis: string) {
        this.logger.log(`Fetching location for IMEIs: ${imeis}`);
        return this.execute('jimi.device.location.get', {
            imeis,
            map_type: 'GOOGLE',
        });
    }

    /** Get OBD/CAN bus diagnostics including coolantTemperature (°C), RPM, battery, fuel */
    async getObdData(imeis: string, account?: string, startTime?: string, endTime?: string, pageNo = 1, pageSize = 100) {
        this.logger.log(`Fetching OBD data for IMEIs: ${imeis}`);
        const now = new Date();
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const format = (date: Date) => date.toISOString().replace('T', ' ').split('.')[0];

        const params: any = {
            imeis,
            start_time: startTime || format(yesterday),
            end_time: endTime || format(now),
            page_no: pageNo,
            page_size: pageSize,
            v: "0.9", // Explicitly overriding version as per docs
        };

        // Some versions of the Jimi API conflict if both account and imeis are provided.
        if (!imeis && account) {
            params.account = account;
        } else if (!imeis) {
            params.account = this.configService.get('jimi.userId');
        }

        const result = await this.execute<any>('jimi.device.obd.list', params);

        // data.result may be a paginated object { list: [...], total: N } or { result: [...] }
        // or a bare array depending on firmware/API version
        if (result && !Array.isArray(result)) {
            if (Array.isArray(result.result)) {
                return result.result;
            }
            if (Array.isArray(result.list)) {
                return result.list;
            }
        }
        return result;
    }

    /** Send remote instruction to device */
    async sendInstruction(imei: string, content: string) {
        this.logger.log(`Sending instruction to device ${imei}: ${content}`);
        // First check if instruction is supported
        const supported = await this.execute('jimi.open.instruction.list', { imei });
        this.logger.log(`Supported instructions for ${imei}: ${JSON.stringify(supported)}`);

        return this.execute('jimi.open.instruction.send', {
            imei,
            content,
        });
    }

    /** Get child accounts */
    async getChildAccounts() {
        this.logger.log('Fetching child accounts...');
        return this.execute('jimi.user.child.list', {
            target: this.configService.get('jimi.userId'),
        });
    }

    /** Create a sub-account */
    async createChildAccount(data: {
        account_id: string;
        nick_name: string;
        account_type: 1 | 2;
        password_md5: string;
        email?: string;
        permissions?: string;
    }) {
        this.logger.log(`Creating child account: ${data.account_id}`);
        return this.execute('jimi.user.child.create', {
            ...data,
            user_pwd_md5: data.password_md5, // Map to API field
        });
    }

    /** Get latest location for all devices under an account */
    async getDeviceLocationList(targetAccount: string) {
        this.logger.log(`Fetching latest location list for account: ${targetAccount}`);
        return this.execute('jimi.user.device.location.list', {
            target: targetAccount,
            map_type: 'GOOGLE',
        });
    }

    /** Get historical track data for a device */
    async getTrackList(imei: string, beginTime: string, endTime: string) {
        this.logger.log(`Fetching track list for IMEI: ${imei} from ${beginTime} to ${endTime}`);
        // Validate range
        const start = new Date(beginTime).getTime();
        const end = new Date(endTime).getTime();
        const sevenDays = 7 * 24 * 60 * 60 * 1000;

        // Validate 3-month limit
        const threeMonthsAgo = Date.now() - (90 * 24 * 60 * 60 * 1000);
        if (start < threeMonthsAgo) {
            this.logger.error(`Track list start date too old: ${start}`);
            throw new Error('Historical track data is only available for the last 3 months');
        }

        const formatToJimi = (timeMs: number) => {
            return new Date(timeMs).toISOString().replace('T', ' ').split('.')[0];
        };

        if (end - start > sevenDays) {
            this.logger.warn(`Track list range exceeded 7 days: chunking into 7-day intervals.`);
            const allTracks: any[] = [];
            let currentStart = start;
            
            while (currentStart < end) {
                const currentEnd = Math.min(currentStart + sevenDays, end);
                const chunkResult = await this.execute('jimi.device.track.list', {
                    imei,
                    begin_time: formatToJimi(currentStart),
                    end_time: formatToJimi(currentEnd),
                });
                
                if (Array.isArray(chunkResult)) {
                    allTracks.push(...chunkResult);
                } else if (chunkResult && Array.isArray(chunkResult.list)) {
                    allTracks.push(...chunkResult.list);
                } else if (chunkResult && Array.isArray(chunkResult.data)) {
                    allTracks.push(...chunkResult.data);
                }
                currentStart += sevenDays;
            }
            return allTracks;
        }

        return this.execute('jimi.device.track.list', {
            imei,
            begin_time: beginTime,
            end_time: endTime,
        });
    }

    /** Get detailed static information about a device (ICCID, expiry, model, etc.) */
    async getDeviceDetail(imei: string) {
        this.logger.log(`Fetching device detail for IMEI: ${imei}`);
        return this.execute('jimi.track.device.detail', {
            imei,
        });
    }

    /** Get trip segments (start/end, distance) for multiple IMEIs */
    async getTripsReport(imeis: string, startTime: string, endTime: string, account?: string) {
        this.logger.log(`Fetching trips report for IMEIs: ${imeis} from ${startTime} to ${endTime}`);
        const result = await this.execute('jimi.open.platform.report.trips', {
            imeis,
            start_time: startTime,
            end_time: endTime,
            account: account || this.configService.get('jimi.userId'),
            type: 'list',
            start_row: '1',
            page_size: '100',
        });
        this.logger.log(`🚗 Received ${(result as any[])?.length || 0} trip segments for account: ${account || 'main'}`);
        return result;
    }

    /** Get parking/idling data for multiple IMEIs */
    async getParkingReport(imeis: string, startTime: string, endTime: string, accType: 'on' | 'off', account?: string) {
        this.logger.log(`Fetching parking report (Type: ${accType}) for IMEIs: ${imeis}`);
        const result = await this.execute('jimi.open.platform.report.parking', {
            imeis,
            start_time: startTime,
            end_time: endTime,
            acc_type: accType, // on for idling, off for parking
            account: account || this.configService.get('jimi.userId'),
            start_row: '1',
            page_size: '100',
        });
        this.logger.log(`🅿️ Received ${(result as any[])?.length || 0} parking entries for account: ${account || 'main'}`);
        return result;
    }

    /** Get mileage report for multiple IMEIs */
    async getMileageReport(imeis: string, beginTime: string, endTime: string) {
        this.logger.log(`Fetching mileage report for IMEIs: ${imeis} from ${beginTime} to ${endTime}`);
        const result = await this.execute('jimi.device.track.mileage', {
            imeis,
            // Standard naming
            begin_time: beginTime,
            end_time: endTime,
            // Report naming variants
            start_time: beginTime,
            // CamelCase variants
            startTime: beginTime,
            endTime: endTime,
        });

        this.logger.log(`📏 Received ${(result as any[])?.length || 0} mileage records for IMEIs: ${imeis.substring(0, 20)}...`);
        if (result) {
            this.logger.debug(`Mileage Response Data: ${JSON.stringify(result)}`);
        }
        return result;
    }

    /** Get historical alarms for multiple IMEIs */
    async getAlarmList(imeis: string, begin_time: string, end_time: string): Promise<any[]> {
        this.logger.log(`Fetching alarm list for IMEIs: ${imeis} from ${begin_time} to ${end_time}`);
        const result = await this.execute('jimi.device.alarm.list', {
            imeis,
            begin_time,
            end_time,
            start_time: begin_time,
            startTime: begin_time,
            endTime: end_time,
        });

        let alarms: any[] = [];
        if (Array.isArray(result)) {
            alarms = result;
        } else if (result && Array.isArray((result as any).list)) {
            alarms = (result as any).list;
        } else if (result && Array.isArray((result as any).result)) {
            alarms = (result as any).result;
        } else if (result && Array.isArray((result as any).data)) {
            alarms = (result as any).data;
        } else if (result && typeof result === 'object') {
            this.logger.warn(`Alarms response is an unexpected object structure: ${JSON.stringify(result)}`);
        }

        this.logger.log(`🚨 Received ${alarms.length} alarms from Jimi (jimi.device.alarm.list).`);
        return alarms;
    }

    /** Update device/vehicle information */
    async updateDevice(imei: string, updateData: {
        vehicle_name?: string;
        vehicle_number?: string;
        vehicle_icon?: string;
        driver_name?: string;
        mileage?: number; // Input in KM, convert to meters for update
        oil_wear?: number; // L/100km baseline
    }) {
        this.logger.log(`Updating device ${imei} with data: ${JSON.stringify(updateData)}`);
        const params: any = { ...updateData, imei };

        // Unit Conversion: KM to meters for mileage update
        if (updateData.mileage !== undefined) {
            params.mileage = Math.round(updateData.mileage * 1000);
        }

        return this.execute('jimi.open.device.update', params);
    }
    // --- GEOFENCING APIs ---

    /** --- 1. Terminal-Level Geofences (Hardware-Based) --- */

    async createTerminalFence(params: {
        imei: string;
        fence_name: string;
        alarm_type: 'in' | 'out' | 'in,out';
        lng: string;
        lat: string;
        radius: string; // 1-9999 (Unit: 100m)
        report_mode?: '0' | '1'; // 0: GPRS, 1: SMS+GPRS
        alarm_switch?: 'ON' | 'OFF';
    }) {
        this.logger.log(`Creating terminal fence for ${params.imei}: ${params.fence_name}`);
        return this.execute('jimi.open.device.fence.create', {
            ...params,
            radius_type: '0', // Default meter-based
        });
    }

    async deleteTerminalFence(imei: string, instruct_no: string) {
        this.logger.log(`Deleting terminal fence for ${imei}, instruction: ${instruct_no}`);
        return this.execute('jimi.open.device.fence.delete', {
            imei,
            instruct_no,
        });
    }

    /** --- 2. Platform-Level Geofences (Server-Based) --- */

    async createPlatformFence(params: {
        account: string;
        fence_name: string;
        fence_type: 'circle' | 'polygon';
        geom: string; // "lat,lng" for circle, "lat,lng#lat,lng" for polygon
        radius?: number; // 200-5000 for circles
        fence_id?: string; // For editing
    }) {
        this.logger.log(`Creating platform fence for account ${params.account}: ${params.fence_name}`);
        return this.execute('jimi.open.platform.fence.create', {
            ...params,
        });
    }

    async deletePlatformFence(account: string, fence_id: string) {
        this.logger.log(`Deleting platform fence ${fence_id} for account ${account}`);
        return this.execute('jimi.open.platform.fence.delete', {
            account,
            fence_id,
        });
    }

    async bindPlatformFence(params: {
        fence_id: string;
        imeis: string; // comma separated
        alert_type: 'in' | 'out' | 'stayTimeIn' | 'stayTimeOut';
        stay_time_in?: number; // Days
        stay_time_out?: number; // Days
    }) {
        this.logger.log(`Binding platform fence ${params.fence_id} to IMEIs: ${params.imeis}`);
        return this.execute('jimi.open.platform.fence.bind', {
            ...params,
        });
    }

    /** --- 3. Geofence Management and Reporting --- */

    async listPlatformFences(account: string, page_no = 1, page_size = 20) {
        this.logger.log(`Listing platform fences for account: ${account}`);
        return this.execute('jimi.open.platform.fence.list', {
            account,
            page_no,
            page_size,
        });
    }

    async getPlatformFenceDetail(fence_id: string) {
        this.logger.log(`Fetching platform fence detail for: ${fence_id}`);
        return this.execute('jimi.open.platform.fence.detail', {
            fence_id,
        });
    }

    async getGeofenceDurationReport(params: {
        account: string;
        imeis: string;
        start_time: string;
        end_time: string;
        start_row?: string; // Default "1"
        page_size?: number;
    }) {
        this.logger.log(`Fetching geofence duration report for account ${params.account}, IMEIs: ${params.imeis}`);
        return this.execute('jimi.open.platform.fence.duration', {
            start_row: '1',
            ...params,
        });
    }

    /** Detailed itinerary data including fuel consumption */
    async getPlatformTripReport(params: {
        account: string;
        imeis: string;
        begin_time: string;
        end_time: string;
    }) {
        this.logger.log(`Fetching platform trip report for account ${params.account}, IMEIs: ${params.imeis}`);
        return this.execute('jimi.open.platform.report.trips', {
            ...params,
        });
    }

    /** Build the Tracksolid Pro instruction payload for a given relay action & mode */
    resolveRelayInstruction(
        action: 'cutoff' | 'restore',
        mode: RelayControlMode = 'SAFE_STOP',
        safeSpeed?: number,
    ): RelayInstructionSpec {
        const clampedSpeed =
            typeof safeSpeed === 'number' && !Number.isNaN(safeSpeed)
                ? Math.min(30, Math.max(0, Math.round(safeSpeed)))
                : undefined;

        if (mode !== 'SAFE_STOP' && CUSTOM_MODE_COMMANDS[mode]) {
            const spec = CUSTOM_MODE_COMMANDS[mode];
            if (action === 'cutoff') {
                return {
                    mode,
                    instId: '99',
                    instTemplate: '{0}',
                    params: [spec.cutoff],
                    commandText: spec.cutoff,
                };
            }
            return { mode, ...spec.restore };
        }

        if (clampedSpeed !== undefined) {
            const cmd = `RELAY,${action === 'cutoff' ? 1 : 0},${clampedSpeed}#`;
            return {
                mode: 'SAFE_STOP',
                instId: '99',
                instTemplate: '{0}',
                params: [cmd],
                commandText: cmd,
            };
        }

        return action === 'cutoff'
            ? { mode: 'SAFE_STOP', instId: '113', instTemplate: 'RELAY,1#', params: [], commandText: 'RELAY,1#' }
            : { mode: 'SAFE_STOP', instId: '114', instTemplate: 'RELAY,0#', params: [], commandText: 'RELAY,0#' };
    }

    /** Send remote fuel/engine relay cut-off or matched restore instruction */
    async sendRelayCommand(
        imei: string,
        action: 'cutoff' | 'restore',
        mode: RelayControlMode = 'SAFE_STOP',
        safeSpeed?: number,
    ) {
        const spec = this.resolveRelayInstruction(action, mode, safeSpeed);
        this.logger.warn(`Sending Jimi relay command (${spec.commandText}, mode=${spec.mode}) to IMEI: ${imei}`);
        return this.execute('jimi.open.instruction.send', {
            imei,
            inst_param_json: JSON.stringify({
                inst_id: spec.instId,
                inst_template: spec.instTemplate,
                params: spec.params,
                is_cover: 'true',
            }),
        });
    }

    /** --- 4. Tracksolid Pro Video / Dashcam Media APIs (JC181 JT808/1078: CH1=Road, CH2=Cabin) --- */

    private generateMediaAppId(): string {
        return crypto.randomBytes(10).toString('hex').slice(0, 15).toUpperCase();
    }

    /**
     * Get live video streaming address (HTTP-FLV / HLS / RTMP).
     * JC181 (JT808/1078) channels are 1-based: "1" = Front/Road, "2" = In-Cabin/Driver.
     */
    async getLiveStreamAddress(imei: string, channel = '1', appId?: string) {
        const sessionAppId = (appId || this.generateMediaAppId()).slice(0, 15);
        this.logger.log(`Requesting Jimi live stream for IMEI ${imei}, CH${channel}, appId=${sessionAppId}`);
        const raw = await this.execute('jimi.device.media.live.stream', {
            imei,
            channel: String(channel),
            appId: sessionAppId,
        });
        const streamUrl =
            typeof raw === 'string'
                ? raw
                : raw?.url || raw?.streamUrl || raw?.flvUrl || raw?.hlsUrl || raw?.rtmpUrl || null;
        return {
            appId: sessionAppId,
            channel: String(channel),
            streamUrl,
            raw,
        };
    }

    /**
     * Stop an active live video stream to conserve SIM cellular data.
     */
    async closeLiveStream(imei: string, channel = '1', appId: string) {
        this.logger.log(`Closing Jimi live stream for IMEI ${imei}, CH${channel}, appId=${appId}`);
        return this.execute('jimi.device.media.close.stream', {
            imei,
            channel: String(channel),
            appId,
        });
    }

    /**
     * Get hosted live streaming web page URL (embeddable fallback with audio & GPS).
     */
    async getLivePageUrl(imei: string, options?: { type?: '1' | '2'; voice?: '0' | '1' }) {
        this.logger.log(`Requesting Jimi hosted live page URL for IMEI ${imei}`);
        const raw = await this.execute('jimi.device.live.page.url', {
            imei,
            type: options?.type || '1',
            voice: options?.voice || '1',
        });
        const item = Array.isArray(raw) ? raw[0] : raw;
        const urlCamera = item?.UrlCamera || item?.urlCamera || item?.url || (typeof raw === 'string' ? raw : null);
        return {
            urlCamera,
            raw,
        };
    }

    /** Send command to query TF-card historical video list */
    async queryMediaHistoryListCmd(imei: string, params: { channel?: string; startTime: string; endTime: string }) {
        return this.execute('jimi.device.media.history.list.cmd', {
            imei,
            channel: String(params.channel || '1'),
            startTime: params.startTime,
            endTime: params.endTime,
        });
    }

    /** Fetch TF-card historical video list */
    async getMediaHistoryList(imei: string, params: { channel?: string; startTime: string; endTime: string }) {
        return this.execute('jimi.device.media.history.list.get', {
            imei,
            channel: String(params.channel || '1'),
            startTime: params.startTime,
            endTime: params.endTime,
        });
    }

    /** Get historical video playback streaming address */
    async getMediaHistoryStream(imei: string, params: { channel?: string; startTime: string; endTime: string; appId?: string }) {
        const sessionAppId = (params.appId || this.generateMediaAppId()).slice(0, 15);
        const raw = await this.execute('jimi.device.media.history.stream', {
            imei,
            channel: String(params.channel || '1'),
            startTime: params.startTime,
            endTime: params.endTime,
            appId: sessionAppId,
        });
        return { appId: sessionAppId, raw };
    }

    /** Get device alarm/event media file URL (snapshots & clips) */
    async getMediaEventUrl(imei: string, params?: { startTime?: string; endTime?: string; fileId?: string }) {
        const payload: Record<string, any> = { imeis: imei };
        if (params?.startTime) payload.startTime = params.startTime;
        if (params?.endTime) payload.endTime = params.endTime;
        if (params?.fileId) payload.fileId = params.fileId;
        return this.execute('jimi.device.media.event.URL', payload);
    }
}
