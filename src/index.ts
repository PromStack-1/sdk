// Types
export interface Prompt {
    id: number;
    title: string;
    content: string;
    userPromptTemplate?: string;
    category?: string;
    tags?: string;
    notes?: string;
    versionNumber?: number;
    likesCount?: number;
    isFavorite?: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface PromptVersion {
    id: number;
    promptId: number;
    versionNumber: number;
    title: string;
    content: string;
    createdAt: string;
    createdBy?: number;
}

export interface Project {
    id: number;
    name: string;
    description?: string;
    visibility?: 'public' | 'private';
    promptCount?: number;
    memberCount?: number;
    createdAt: string;
}

export interface Run {
    id: number;
    promptId: number;
    provider: string;
    response: string;
    variables?: Record<string, unknown>;
    userInput?: string;
    createdAt: string;
}

export interface RunInput {
    promptId: number;
    response: string;
    provider?: string;
    variables?: Record<string, unknown>;
    userInput?: string;
    tokenUsage?: TokenUsage;
}

export interface TokenUsage {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
}

export interface GetPromptsOptions {
    q?: string;
    tag?: string;
    category?: string;
    limit?: number;
    offset?: number;
    sort?: 'created' | 'updated' | 'title' | 'likes';
    order?: 'asc' | 'desc';
}

export interface GetRunsOptions {
    promptId?: number;
    limit?: number;
    offset?: number;
}

export interface ClientOptions {
    apiKey: string;
    baseUrl?: string;
    timeout?: number;
    retries?: number;
    retryDelay?: number;
    enableCache?: boolean;
    cacheTTL?: number;
}

export interface Category {
    name: string;
    count: number;
}

export interface Tag {
    name: string;
    count: number;
}

export interface SearchResult {
    prompts: Prompt[];
    total: number;
    page: number;
    pageSize: number;
}

export interface BatchRunResult {
    successful: number;
    failed: number;
    results: Array<{
        promptId: number;
        runId?: number;
        error?: string;
    }>;
}

// Agent Types
export interface Agent {
    id: number;
    name: string;
    description?: string;
    icon?: string;
    model: string;
    systemPrompt?: string;
    temperature?: number;
    welcomeMessage?: string;
    topP?: number;
    maxTokens?: number;
    isPublic: boolean;
    tools?: AgentTool[];
    createdAt: string;
    updatedAt: string;
}

export interface AgentTool {
    id: string;
    config?: Record<string, unknown>;
}

export interface AgentChatInput {
    message: string;
    sessionId?: number;
    messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface AgentChatResponse {
    sessionId: number;
    message: string;
    toolsUsed?: Array<{
        name: string;
        args: Record<string, unknown>;
        result: string;
    }>;
}

// Workflow Types
export interface Workflow {
    id: number;
    name: string;
    description?: string;
    icon: string;
    isActive: boolean;
    triggerType: 'manual' | 'schedule' | 'webhook';
    triggerConfig?: Record<string, unknown>;
    nodeCount?: number;
    nodes?: WorkflowNode[];
    edges?: WorkflowEdge[];
    createdAt: string;
    updatedAt: string;
}

export interface WorkflowNode {
    id: number;
    workflowId: number;
    nodeType: string;
    agentId?: number;
    agentName?: string;
    config?: Record<string, unknown>;
    positionX: number;
    positionY: number;
}

export interface WorkflowEdge {
    id: number;
    workflowId: number;
    sourceNodeId: number;
    targetNodeId: number;
    conditionType: 'always' | 'on_success' | 'on_error' | 'custom';
    conditionConfig?: Record<string, unknown>;
}

export interface WorkflowRunInput {
    input: unknown;
}

export interface WorkflowRunResponse {
    runId: number;
    status: 'completed' | 'failed';
    output?: unknown;
    nodeResults?: Record<string, { success: boolean; output?: unknown; error?: string }>;
    error?: string;
}

// Errors
export class PromStackError extends Error {
    constructor(
        message: string,
        public readonly statusCode?: number,
        public readonly code?: string
    ) {
        super(message);
        this.name = 'PromStackError';
    }
}

// Backward compatibility alias
export const PromptManagerError = PromStackError;

export class AuthenticationError extends PromStackError {
    constructor(message = 'Invalid API key') {
        super(message, 401, 'AUTHENTICATION_ERROR');
        this.name = 'AuthenticationError';
    }
}

export class NotFoundError extends PromStackError {
    constructor(resource: string) {
        super(`${resource} not found`, 404, 'NOT_FOUND');
        this.name = 'NotFoundError';
    }
}

export class RateLimitError extends PromStackError {
    public readonly retryAfter: number;
    constructor(retryAfter?: number) {
        super(`Rate limit exceeded. Retry after ${retryAfter}s`, 429, 'RATE_LIMIT');
        this.name = 'RateLimitError';
        this.retryAfter = retryAfter || 60;
    }
}

export class ValidationError extends PromStackError {
    constructor(message: string) {
        super(message, 400, 'VALIDATION_ERROR');
        this.name = 'ValidationError';
    }
}

export class TimeoutError extends PromStackError {
    constructor() {
        super('Request timeout', 408, 'TIMEOUT');
        this.name = 'TimeoutError';
    }
}

// Cache implementation
class SimpleCache<T> {
    private cache = new Map<string, { value: T; expiry: number }>();

    set(key: string, value: T, ttlMs: number): void {
        this.cache.set(key, { value, expiry: Date.now() + ttlMs });
    }

    get(key: string): T | undefined {
        const item = this.cache.get(key);
        if (!item) return undefined;
        if (Date.now() > item.expiry) {
            this.cache.delete(key);
            return undefined;
        }
        return item.value;
    }

    delete(key: string): void {
        this.cache.delete(key);
    }

    clear(): void {
        this.cache.clear();
    }
}

// Client
export class PromStackClient {
    private readonly apiKey: string;
    private readonly baseUrl: string;
    private readonly timeout: number;
    private readonly maxRetries: number;
    private readonly retryDelay: number;
    private readonly cache: SimpleCache<unknown>;
    private readonly enableCache: boolean;
    private readonly cacheTTL: number;

    constructor(options: ClientOptions | string) {
        if (typeof options === 'string') {
            this.apiKey = options;
            this.baseUrl = 'https://promstack.com';
            this.timeout = 30000;
            this.maxRetries = 3;
            this.retryDelay = 1000;
            this.enableCache = false;
            this.cacheTTL = 60000;
        } else {
            this.apiKey = options.apiKey;
            this.baseUrl = options.baseUrl?.replace(/\/$/, '') || 'http://localhost:3000';
            this.timeout = options.timeout || 30000;
            this.maxRetries = options.retries || 3;
            this.retryDelay = options.retryDelay || 1000;
            this.enableCache = options.enableCache || false;
            this.cacheTTL = options.cacheTTL || 60000;
        }

        if (!this.apiKey) {
            throw new PromStackError('API key is required');
        }

        this.cache = new SimpleCache();
    }

    private async sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    private async request<T>(
        path: string,
        options: RequestInit = {},
        useCache = false
    ): Promise<T> {
        const cacheKey = `${options.method || 'GET'}:${path}:${options.body || ''}`;

        // Check cache for GET requests
        if (useCache && this.enableCache && (!options.method || options.method === 'GET')) {
            const cached = this.cache.get(cacheKey) as T | undefined;
            if (cached) return cached;
        }

        const url = `${this.baseUrl}${path}`;
        let lastError: Error | null = null;

        for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), this.timeout);

            try {
                const response = await fetch(url, {
                    ...options,
                    headers: {
                        'Authorization': `Bearer ${this.apiKey}`,
                        'Content-Type': 'application/json',
                        'X-SDK-Version': '0.1.0',
                        ...options.headers,
                    },
                    signal: controller.signal,
                });

                clearTimeout(timeoutId);

                if (!response.ok) {
                    const errorBody = await response.text().catch(() => '');

                    if (response.status === 401) {
                        throw new AuthenticationError();
                    }
                    if (response.status === 404) {
                        throw new NotFoundError('Resource');
                    }
                    if (response.status === 400) {
                        throw new ValidationError(errorBody || 'Invalid request');
                    }
                    if (response.status === 429) {
                        const retryAfter = parseInt(response.headers.get('Retry-After') || '60');
                        if (attempt < this.maxRetries) {
                            await this.sleep(retryAfter * 1000);
                            continue;
                        }
                        throw new RateLimitError(retryAfter);
                    }
                    if (response.status >= 500 && attempt < this.maxRetries) {
                        await this.sleep(this.retryDelay * Math.pow(2, attempt));
                        continue;
                    }

                    throw new PromptManagerError(
                        `Request failed: ${response.statusText}. ${errorBody}`,
                        response.status
                    );
                }

                const data = await response.json() as T;

                // Cache successful GET responses
                if (useCache && this.enableCache && (!options.method || options.method === 'GET')) {
                    this.cache.set(cacheKey, data, this.cacheTTL);
                }

                return data;
            } catch (error) {
                clearTimeout(timeoutId);
                lastError = error as Error;

                if (error instanceof PromStackError) {
                    throw error;
                }

                if (error instanceof Error && error.name === 'AbortError') {
                    if (attempt < this.maxRetries) {
                        await this.sleep(this.retryDelay * Math.pow(2, attempt));
                        continue;
                    }
                    throw new TimeoutError();
                }

                if (attempt < this.maxRetries) {
                    await this.sleep(this.retryDelay * Math.pow(2, attempt));
                    continue;
                }
            }
        }

        throw new PromStackError(
            `Network error after ${this.maxRetries} retries: ${lastError?.message || 'Unknown error'}`
        );
    }

    // ============ Cache Control ============

    /**
     * Clear the cache
     */
    clearCache(): void {
        this.cache.clear();
    }

    /**
     * Invalidate a specific cache key
     */
    invalidateCache(key: string): void {
        this.cache.delete(key);
    }

    // ============ Prompts ============

    /**
     * Get all prompts for the project
     */
    async getPrompts(options?: GetPromptsOptions): Promise<Prompt[]> {
        const params = new URLSearchParams();
        if (options?.q) params.append('q', options.q);
        if (options?.tag) params.append('tag', options.tag);
        if (options?.category) params.append('category', options.category);
        if (options?.limit) params.append('limit', options.limit.toString());
        if (options?.offset) params.append('offset', options.offset.toString());
        if (options?.sort) params.append('sort', options.sort);
        if (options?.order) params.append('order', options.order);

        const query = params.toString();
        return this.request<Prompt[]>(`/api/sdk/prompts${query ? `?${query}` : ''}`, {}, true);
    }

    /**
     * Get a specific prompt by ID
     */
    async getPrompt(id: number | string): Promise<Prompt> {
        const prompts = await this.getPrompts();
        const prompt = prompts.find(p => p.id === Number(id));
        if (!prompt) {
            throw new NotFoundError(`Prompt ${id}`);
        }
        return prompt;
    }

    /**
     * Get a specific version of a prompt
     */
    async getPromptVersion(id: number | string, version: number): Promise<PromptVersion> {
        return this.request<PromptVersion>(`/api/sdk/prompts/${id}/version/${version}`, {}, true);
    }

    /**
     * Get all versions of a prompt
     */
    async getPromptVersions(id: number | string): Promise<PromptVersion[]> {
        return this.request<PromptVersion[]>(`/api/sdk/prompts/${id}/versions`, {}, true);
    }

    /**
     * Search prompts with advanced options
     */
    async searchPrompts(query: string, options?: Omit<GetPromptsOptions, 'q'>): Promise<SearchResult> {
        const prompts = await this.getPrompts({ ...options, q: query });
        return {
            prompts,
            total: prompts.length,
            page: Math.floor((options?.offset || 0) / (options?.limit || 20)) + 1,
            pageSize: options?.limit || 20,
        };
    }

    // ============ Categories & Tags ============

    /**
     * Get all categories used in prompts
     */
    async getCategories(): Promise<Category[]> {
        const prompts = await this.getPrompts();
        const categoryMap = new Map<string, number>();

        for (const prompt of prompts) {
            if (prompt.category) {
                categoryMap.set(prompt.category, (categoryMap.get(prompt.category) || 0) + 1);
            }
        }

        return Array.from(categoryMap.entries())
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count);
    }

    /**
     * Get all tags used in prompts
     */
    async getTags(): Promise<Tag[]> {
        const prompts = await this.getPrompts();
        const tagMap = new Map<string, number>();

        for (const prompt of prompts) {
            if (prompt.tags) {
                const tags = prompt.tags.split(',').map(t => t.trim()).filter(Boolean);
                for (const tag of tags) {
                    tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
                }
            }
        }

        return Array.from(tagMap.entries())
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count);
    }

    // ============ Runs ============

    /**
     * Record a prompt run (execution log)
     */
    async recordRun(input: RunInput): Promise<{ id: number }> {
        if (!input.promptId) {
            throw new ValidationError('promptId is required');
        }
        if (!input.response) {
            throw new ValidationError('response is required');
        }

        return this.request<{ id: number }>('/api/sdk/run', {
            method: 'POST',
            body: JSON.stringify(input),
        });
    }

    /**
     * Get runs for a prompt
     */
    async getRuns(options?: GetRunsOptions): Promise<Run[]> {
        const params = new URLSearchParams();
        if (options?.promptId) params.append('promptId', options.promptId.toString());
        if (options?.limit) params.append('limit', options.limit.toString());
        if (options?.offset) params.append('offset', options.offset.toString());

        const query = params.toString();
        return this.request<Run[]>(`/api/sdk/runs${query ? `?${query}` : ''}`, {}, true);
    }

    /**
     * Batch record multiple runs
     */
    async batchRecordRuns(inputs: RunInput[]): Promise<BatchRunResult> {
        const results: BatchRunResult['results'] = [];
        let successful = 0;
        let failed = 0;

        for (const input of inputs) {
            try {
                const { id } = await this.recordRun(input);
                results.push({ promptId: input.promptId, runId: id });
                successful++;
            } catch (error) {
                results.push({
                    promptId: input.promptId,
                    error: error instanceof Error ? error.message : 'Unknown error',
                });
                failed++;
            }
        }

        return { successful, failed, results };
    }

    // ============ Project ============

    /**
     * Get project information
     */
    async getProject(): Promise<Project> {
        return this.request<Project>('/api/sdk/project', {}, true);
    }

    /**
     * Get project statistics
     */
    async getStats(): Promise<{
        promptCount: number;
        runCount: number;
        versionCount: number;
        categories: Category[];
        tags: Tag[];
        lastUpdated: string;
    }> {
        return this.request('/api/sdk/stats', {}, true);
    }

    // ============ Utility Methods ============

    /**
     * Render a prompt template with variables
     */
    renderPrompt(template: string, variables: Record<string, string>): string {
        let result = template;
        for (const [key, value] of Object.entries(variables)) {
            const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
            result = result.replace(regex, value);
        }
        return result;
    }

    /**
     * Parse variables from a template
     */
    parseVariables(template: string): string[] {
        const regex = /\{\{\s*(\w+)\s*\}\}/g;
        const variables: string[] = [];
        let match;
        while ((match = regex.exec(template)) !== null) {
            if (!variables.includes(match[1])) {
                variables.push(match[1]);
            }
        }
        return variables;
    }

    /**
     * Validate that all required variables are provided
     */
    validateVariables(template: string, variables: Record<string, string>): boolean {
        const required = this.parseVariables(template);
        const provided = Object.keys(variables);
        return required.every(v => provided.includes(v));
    }

    /**
     * Execute a prompt and record the run
     */
    async executeAndRecord(
        promptId: number,
        executor: (prompt: Prompt) => Promise<string>,
        options?: {
            provider?: string;
            variables?: Record<string, unknown>;
            userInput?: string;
            tokenUsage?: TokenUsage;
        }
    ): Promise<{ prompt: Prompt; response: string; runId: number }> {
        const prompt = await this.getPrompt(promptId);
        const response = await executor(prompt);

        const { id: runId } = await this.recordRun({
            promptId,
            response,
            provider: options?.provider || 'sdk',
            variables: options?.variables,
            userInput: options?.userInput,
            tokenUsage: options?.tokenUsage,
        });

        return { prompt, response, runId };
    }

    /**
     * Create a prompt runner with pre-configured options
     */
    createRunner(options: {
        provider: string;
        executor: (content: string, userInput?: string) => Promise<string>;
    }) {
        return async (promptId: number, userInput?: string, variables?: Record<string, string>) => {
            const prompt = await this.getPrompt(promptId);
            let content = prompt.content;

            if (variables) {
                content = this.renderPrompt(content, variables);
            }

            const response = await options.executor(content, userInput);

            const { id: runId } = await this.recordRun({
                promptId,
                response,
                provider: options.provider,
                variables,
                userInput,
            });

            return { prompt, response, runId };
        };
    }

    // ============ Agents ============

    /**
     * Get all agents for the project
     */
    async getAgents(): Promise<Agent[]> {
        return this.request<Agent[]>('/api/sdk/agents', {}, true);
    }

    /**
     * Get a specific agent by ID
     */
    async getAgent(id: number | string): Promise<Agent> {
        return this.request<Agent>(`/api/sdk/agents/${id}`, {}, true);
    }

    /**
     * Chat with an agent
     */
    async chatWithAgent(
        agentId: number | string,
        input: AgentChatInput
    ): Promise<AgentChatResponse> {
        return this.request<AgentChatResponse>(`/api/sdk/agents/${agentId}/chat`, {
            method: 'POST',
            body: JSON.stringify(input),
        });
    }

    /**
     * Send a simple message to an agent (convenience method)
     */
    async sendMessage(
        agentId: number | string,
        message: string,
        sessionId?: number
    ): Promise<AgentChatResponse> {
        return this.chatWithAgent(agentId, { message, sessionId });
    }

    // ============ Workflows ============

    /**
     * Get all workflows for the project
     */
    async getWorkflows(): Promise<Workflow[]> {
        return this.request<Workflow[]>('/api/sdk/workflows', {}, true);
    }

    /**
     * Get a specific workflow by ID
     */
    async getWorkflow(id: number | string): Promise<Workflow> {
        return this.request<Workflow>(`/api/sdk/workflows/${id}`, {}, true);
    }

    /**
     * Run a workflow with input data
     */
    async runWorkflow(
        workflowId: number | string,
        input: unknown
    ): Promise<WorkflowRunResponse> {
        return this.request<WorkflowRunResponse>(`/api/sdk/workflows/${workflowId}/run`, {
            method: 'POST',
            body: JSON.stringify({ input }),
        });
    }
}

// Default export
export default PromStackClient;

// Backward compatibility alias
export const PromptManagerClient = PromStackClient;
