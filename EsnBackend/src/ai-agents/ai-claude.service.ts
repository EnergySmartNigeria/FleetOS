import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { AiBillingService } from './ai-billing.service';

export type ClaudeTier = 'FAST' | 'SMART';

@Injectable()
export class AiClaudeService {
    private readonly logger = new Logger(AiClaudeService.name);

    constructor(
        private readonly configService: ConfigService,
        private readonly billingService: AiBillingService,
    ) {}

    getModelForTier(tier: ClaudeTier): string {
        if (tier === 'SMART') {
            return this.configService.get<string>('ANTHROPIC_MODEL_SMART') || 'claude-sonnet-4-6';
        }
        return this.configService.get<string>('ANTHROPIC_MODEL_FAST') || 'claude-haiku-4-5';
    }

    /**
     * Executes a metered Claude completion for a tenant company.
     * Enforces pre-flight credit check (HTTP 402 if 0 credits & non-BYOK),
     * decrypts BYOK key when enabled, and logs token usage.
     */
    async generateText(params: {
        companyId: string;
        userId?: string | null;
        agentName: string;
        tier: ClaudeTier;
        systemPrompt: string;
        userPrompt: string;
        maxTokens?: number;
    }): Promise<{ text: string; model: string; creditsDeducted: number; usedByok: boolean }> {
        const { apiKey, usedByok, company } = await this.billingService.resolveExecutionCredentials(
            params.companyId,
        );
        const model = this.getModelForTier(params.tier);

        const client = new Anthropic({ apiKey });
        const response = await client.messages.create({
            model,
            max_tokens: params.maxTokens || (params.tier === 'SMART' ? 1024 : 384),
            system: params.systemPrompt,
            messages: [{ role: 'user', content: params.userPrompt }],
        });

        const text = response.content
            .filter((block): block is Anthropic.TextBlock => block.type === 'text')
            .map((block) => block.text)
            .join('\n')
            .trim();

        const inputTokens = response.usage?.input_tokens || 0;
        const outputTokens = response.usage?.output_tokens || 0;

        const usageLog = await this.billingService.recordUsageAndDeduct({
            company,
            userId: params.userId,
            agentName: params.agentName,
            model,
            inputTokens,
            outputTokens,
            usedByok,
        });

        return {
            text,
            model,
            creditsDeducted: usageLog.creditsDeducted,
            usedByok,
        };
    }

    /**
     * Executes a metered Claude Vision (Multimodal Image + Text) analysis for a tenant company.
     */
    async analyzeImage(params: {
        companyId: string;
        userId?: string | null;
        agentName: string;
        tier: ClaudeTier;
        systemPrompt: string;
        userPrompt: string;
        imageBase64: string;
        mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
        maxTokens?: number;
    }): Promise<{ text: string; model: string; creditsDeducted: number; usedByok: boolean }> {
        const { apiKey, usedByok, company } = await this.billingService.resolveExecutionCredentials(
            params.companyId,
        );
        const model = this.getModelForTier(params.tier);

        const client = new Anthropic({ apiKey });
        const response = await client.messages.create({
            model,
            max_tokens: params.maxTokens || 1024,
            system: params.systemPrompt,
            messages: [
                {
                    role: 'user',
                    content: [
                        {
                            type: 'image',
                            source: {
                                type: 'base64',
                                media_type: params.mediaType,
                                data: params.imageBase64,
                            },
                        },
                        {
                            type: 'text',
                            text: params.userPrompt,
                        },
                    ],
                },
            ],
        });

        const text = response.content
            .filter((block): block is Anthropic.TextBlock => block.type === 'text')
            .map((block) => block.text)
            .join('\n')
            .trim();

        const inputTokens = response.usage?.input_tokens || 0;
        const outputTokens = response.usage?.output_tokens || 0;

        const usageLog = await this.billingService.recordUsageAndDeduct({
            company,
            userId: params.userId,
            agentName: params.agentName,
            model,
            inputTokens,
            outputTokens,
            usedByok,
        });

        return {
            text,
            model,
            creditsDeducted: usageLog.creditsDeducted,
            usedByok,
        };
    }

    /**
     * Tool-use loop for "Ask Your Fleet" (Sonnet tier, metered once at end or summed across turns).
     */
    async runWithTools(params: {
        companyId: string;
        userId: string;
        question: string;
        systemPrompt: string;
        tools: Anthropic.Tool[];
        executeTool: (name: string, input: Record<string, any>) => Promise<any>;
    }): Promise<{ answer: string; toolsUsed: string[]; creditsDeducted: number; usedByok: boolean }> {
        const { apiKey, usedByok, company } = await this.billingService.resolveExecutionCredentials(
            params.companyId,
        );
        const model = this.getModelForTier('SMART');
        const client = new Anthropic({ apiKey });

        const messages: Anthropic.MessageParam[] = [
            { role: 'user', content: params.question },
        ];

        let totalInput = 0;
        let totalOutput = 0;
        const toolsUsed: string[] = [];
        let finalAnswer = '';

        // Max 4 tool-use iterations to keep latency & token cost bounded
        for (let step = 0; step < 4; step++) {
            const response = await client.messages.create({
                model,
                max_tokens: 1024,
                system: params.systemPrompt,
                tools: params.tools,
                messages,
            });

            totalInput += response.usage?.input_tokens || 0;
            totalOutput += response.usage?.output_tokens || 0;

            const toolUses = response.content.filter(
                (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
            );

            if (toolUses.length === 0 || response.stop_reason === 'end_turn') {
                finalAnswer = response.content
                    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
                    .map((b) => b.text)
                    .join('\n')
                    .trim();
                break;
            }

            messages.push({ role: 'assistant', content: response.content });

            const toolResults: Anthropic.ToolResultBlockParam[] = [];
            for (const tu of toolUses) {
                toolsUsed.push(tu.name);
                try {
                    const result = await params.executeTool(tu.name, (tu.input as Record<string, any>) || {});
                    toolResults.push({
                        type: 'tool_result',
                        tool_use_id: tu.id,
                        content: JSON.stringify(result),
                    });
                } catch (err: any) {
                    this.logger.warn(`Tool ${tu.name} failed: ${err?.message}`);
                    toolResults.push({
                        type: 'tool_result',
                        tool_use_id: tu.id,
                        is_error: true,
                        content: err?.message || 'Tool execution error',
                    });
                }
            }
            messages.push({ role: 'user', content: toolResults });
        }

        const usageLog = await this.billingService.recordUsageAndDeduct({
            company,
            userId: params.userId,
            agentName: 'Ask Your Fleet',
            model,
            inputTokens: totalInput,
            outputTokens: totalOutput,
            usedByok,
        });

        return {
            answer: finalAnswer || 'I could not formulate an answer from the available fleet records.',
            toolsUsed: [...new Set(toolsUsed)],
            creditsDeducted: usageLog.creditsDeducted,
            usedByok,
        };
    }
}
