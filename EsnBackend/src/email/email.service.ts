import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
    private transporter: nodemailer.Transporter;
    private readonly logger = new Logger(EmailService.name);

    constructor(private configService: ConfigService) {
        this.transporter = nodemailer.createTransport({
            host: 'smtp.zoho.com',
            port: 465,
            secure: true, // SSL
            auth: {
                user: this.configService.get<string>('ZOHO_EMAIL_USER'),
                pass: this.configService.get<string>('ZOHO_EMAIL_PASSWORD'),
            },
        });
    }

    async sendMail(to: string, subject: string, html: string) {
        try {
            const from = this.configService.get<string>('ZOHO_EMAIL_USER');
            const info = await this.transporter.sendMail({
                from: `"ESN Admin" <${from}>`,
                to,
                subject,
                html,
            });
            this.logger.log(`Email sent: ${info.messageId}`);
            return info;
        } catch (error) {
            this.logger.error(`Error sending email to ${to}`, error.stack);
            throw error;
        }
    }

    async sendAdminPinChangeNotification(cardMask: string, companyName: string) {
        const adminEmail = this.configService.get<string>('ADMIN_NOTIFICATION_EMAIL');
        if (!adminEmail) {
            this.logger.warn('ADMIN_NOTIFICATION_EMAIL not set. Skipping PIN change notification.');
            return;
        }

        const subject = `Card PIN Changed - ${cardMask}`;
        const html = `
      <h3>Card PIN Changed</h3>
      <p>The PIN for the card ending in <strong>${cardMask}</strong> has been successfully changed.</p>
      <p>Company/User Context: <strong>${companyName || 'Unknown'}</strong></p>
      <p>Time: ${new Date().toLocaleString()}</p>
    `;

        return this.sendMail(adminEmail, subject, html);
    }

    async sendWelcomeEmail(to: string, password: string) {
        const websiteUrl = this.configService.get<string>('FRONTEND_URL') || 'https://client.energysmartng.com/';
        const subject = 'Welcome to ESN - Your Account is Ready';
        const html = `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #eee; border-radius: 10px; overflow: hidden;">
                <div style="background-color: #f97316; padding: 30px 20px; text-align: center;">
                    <h1 style="color: white; margin: 0; font-size: 24px;">Welcome to ESN!</h1>
                </div>
                <div style="padding: 30px 20px; line-height: 1.6; color: #334155;">
                    <p style="font-size: 18px; font-weight: bold;">Hello,</p>
                    <p>We are thrilled to welcome you to <strong>Energy Smart Nigeria (ESN)</strong>. Your account has been successfully created, and you now have full access to our Client Portal.</p>
                    
                    <p> Below are your secure login credentials to get you started:</p>
                    
                    <div style="background-color: #f8fafc; border-left: 4px solid #f97316; padding: 20px; margin: 25px 0; border-radius: 4px;">
                        <p style="margin: 0 0 10px 0; font-weight: bold; color: #0f172a; text-transform: uppercase; font-size: 12px; letter-spacing: 1px;">Access Details</p>
                        <p style="margin: 5px 0;"><strong>Email Address:</strong> ${to}</p>
                        <p style="margin: 5px 0;"><strong>Initial Password:</strong> ${password}</p>
                        <p style="margin: 5px 0;"><strong>Portal URL:</strong> <a href="${websiteUrl}" style="color: #f97316; text-decoration: none;">${websiteUrl.replace('https://', '')}</a></p>
                    </div>

                    <p>With the ESN Client Portal, you can efficiently manage your fleet, track fuel consumption, and monitor transactions in real-time.</p>

                    <div style="text-align: center; margin: 35px 0;">
                        <a href="${websiteUrl}" style="background-color: #f97316; color: white; padding: 14px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(249, 115, 22, 0.2);">Get Started Now</a>
                    </div>

                    <p style="font-size: 14px; color: #64748b; border-top: 1px solid #f1f5f9; padding-top: 20px;">
                        <strong>Security Tip:</strong> To keep your account safe, please change your password immediately after your first login.
                    </p>
                    
                    <p>If you have any questions or need assistance, our support team is always here to help.</p>
                    
                    <p style="margin-top: 25px;">Best Regards,<br><strong>The ESN Team</strong></p>
                </div>
                <div style="background-color: #f8fafc; padding: 20px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #eee;">
                    &copy; ${new Date().getFullYear()} Energy Smart Nigeria. All rights reserved.
                </div>
            </div>
        `;

        return this.sendMail(to, subject, html);
    }

    async sendBulkImportReport(email: string, total: number, success: number, failed: number, failedRows: { row: number, accountId: string, error: string }[]) {
        const subject = 'Bulk Card Import Report';
        
        let failedTable = '';
        if (failedRows.length > 0) {
            const rowsHtml = failedRows.map(f => `
                <tr>
                    <td style="padding: 8px; border: 1px solid #ddd;">${f.row}</td>
                    <td style="padding: 8px; border: 1px solid #ddd;">${f.accountId}</td>
                    <td style="padding: 8px; border: 1px solid #ddd; color: #ef4444;">${f.error}</td>
                </tr>
            `).join('');

            failedTable = `
                <h3 style="margin-top: 20px; color: #334155;">Failed Import Details</h3>
                <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 14px; text-align: left;">
                    <thead style="background-color: #f8fafc;">
                        <tr>
                            <th style="padding: 8px; border: 1px solid #ddd;">CSV Row</th>
                            <th style="padding: 8px; border: 1px solid #ddd;">Account ID</th>
                            <th style="padding: 8px; border: 1px solid #ddd;">Reason</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>
            `;
        }

        const html = `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #eee; border-radius: 10px; overflow: hidden;">
                <div style="background-color: #f97316; padding: 20px; text-align: center;">
                    <h2 style="color: white; margin: 0;">Bulk Import Complete</h2>
                </div>
                <div style="padding: 20px; line-height: 1.6; color: #334155;">
                    <p>Your bulk card import process has finished running in the background.</p>
                    <div style="background-color: #f8fafc; padding: 15px; border-radius: 4px; border-left: 4px solid #f97316;">
                        <ul style="list-style: none; padding: 0; margin: 0;">
                            <li style="margin-bottom: 5px;"><strong>Total Processed:</strong> ${total}</li>
                            <li style="margin-bottom: 5px; color: #16a34a;"><strong>Successful:</strong> ${success}</li>
                            <li style="color: #ef4444;"><strong>Failed / Bypassed:</strong> ${failed}</li>
                        </ul>
                    </div>
                    ${failedTable}
                </div>
            </div>
        `;

        return this.sendMail(email, subject, html);
    }
}
