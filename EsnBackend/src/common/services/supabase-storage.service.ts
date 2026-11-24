import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseStorageService {
  private readonly logger = new Logger(SupabaseStorageService.name);
  private supabase: SupabaseClient;

  constructor(private configService: ConfigService) {
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL');
    const supabaseKey = this.configService.get<string>('SUPABASE_SERVICE_ROLE_KEY') || this.configService.get<string>('SUPABASE_ANON_KEY');

    if (!supabaseUrl || !supabaseKey) {
      this.logger.error('Supabase URL or Key is missing. Storage service will not work properly.');
      // Initialize with dummies just to not break DI completely if missing, though uploads will fail
      this.supabase = createClient(
        supabaseUrl || 'https://dummy.supabase.co',
        supabaseKey || 'dummy'
      );
    } else {
        this.supabase = createClient(supabaseUrl, supabaseKey);
    }
  }

  /**
   * Uploads a logo buffer to the 'logos' bucket in Supabase Storage.
   * @param fileBuffer The file buffer to upload
   * @param filename The generated filename
   * @param mimetype The mimetype of the file
   * @returns The public URL of the uploaded file
   */
  async uploadLogo(fileBuffer: Buffer, filename: string, mimetype: string): Promise<string> {
    try {
      const { error } = await this.supabase.storage
        .from('logos')
        .upload(filename, fileBuffer, {
          contentType: mimetype,
          upsert: true,
        });

      if (error) {
        this.logger.error(`Failed to upload logo to Supabase: ${error.message}`);
        throw new InternalServerErrorException('Failed to upload logo');
      }

      // Return an HTTPS-safe relative API path so the frontend loads it over https://api.energysmartng.com
      return `/api/v1/public/logos/${encodeURIComponent(filename)}`;
    } catch (err) {
      this.logger.error(`Error uploading logo: ${(err as Error).message}`);
      throw new InternalServerErrorException('Failed to upload logo');
    }
  }

  async downloadLogo(filename: string): Promise<{ buffer: Buffer; contentType: string } | null> {
    try {
      const { data, error } = await this.supabase.storage
        .from('logos')
        .download(filename);

      if (error || !data) {
        this.logger.warn(`Logo not found in Supabase Storage: ${filename}`);
        return null;
      }

      const arrayBuffer = await data.arrayBuffer();
      const lower = filename.toLowerCase();
      const contentType = lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.svg')
          ? 'image/svg+xml'
          : lower.endsWith('.webp')
            ? 'image/webp'
            : lower.endsWith('.gif')
              ? 'image/gif'
              : 'image/jpeg';

      return { buffer: Buffer.from(arrayBuffer), contentType };
    } catch (err) {
      this.logger.warn(`Error downloading logo ${filename}: ${(err as Error).message}`);
      return null;
    }
  }

  /**
   * Deletes a logo from the 'logos' bucket in Supabase Storage.
   * @param logoUrl The full public URL of the logo to delete
   */
  async deleteLogo(logoUrl: string): Promise<void> {
    try {
      if (!logoUrl) return;
      
      // We check if it is a full URL, or just a path
      if (!logoUrl.includes('supabase.co') && !logoUrl.includes('database.energysmartng.com')) {
          // Might be a legacy path, skip or try to parse
          if (logoUrl.startsWith('/uploads/logos/')) {
               // This is a local file, skip supabase delete
               return;
          }
      }

      // Extract filename from URL
      // e.g., https://xxx.supabase.co/storage/v1/object/public/logos/logo-123.png -> logo-123.png
      const urlParts = logoUrl.split('/');
      const filename = urlParts[urlParts.length - 1];

      if (!filename) return;

      const { error } = await this.supabase.storage
        .from('logos')
        .remove([filename]);

      if (error) {
        this.logger.warn(`Failed to delete old logo from Supabase: ${error.message}`);
      }
    } catch (err) {
        this.logger.warn(`Error deleting logo: ${(err as Error).message}`);
    }
  }
}
