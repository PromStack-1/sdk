import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    PromptManagerClient,
    PromptManagerError,
    AuthenticationError,
    NotFoundError,
    ValidationError,
    TimeoutError,
    RateLimitError
} from './index';

// Mock global fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('PromptManagerClient', () => {
    let client: PromptManagerClient;

    beforeEach(() => {
        mockFetch.mockReset();
        client = new PromptManagerClient({
            apiKey: 'test-api-key',
            baseUrl: 'https://api.example.com',
        });
    });

    describe('constructor', () => {
        it('should create client with string API key', () => {
            const c = new PromptManagerClient('my-api-key');
            expect(c).toBeInstanceOf(PromptManagerClient);
        });

        it('should create client with options object', () => {
            const c = new PromptManagerClient({
                apiKey: 'my-api-key',
                baseUrl: 'https://custom.api.com',
                timeout: 5000,
                retries: 5,
                retryDelay: 500,
                enableCache: true,
                cacheTTL: 30000,
            });
            expect(c).toBeInstanceOf(PromptManagerClient);
        });

        it('should throw error if API key is not provided', () => {
            expect(() => new PromptManagerClient({ apiKey: '' })).toThrow('API key is required');
        });
    });

    describe('getPrompts', () => {
        it('should fetch prompts successfully', async () => {
            const mockPrompts = [
                { id: 1, title: 'Test Prompt', content: 'Hello {{name}}', category: 'test', tags: 'a,b' }
            ];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockPrompts),
            });

            const prompts = await client.getPrompts();

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/prompts',
                expect.objectContaining({
                    headers: expect.objectContaining({
                        'Authorization': 'Bearer test-api-key',
                        'X-SDK-Version': '0.1.0',
                    }),
                })
            );
            expect(prompts).toEqual(mockPrompts);
        });

        it('should include query parameters', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve([]),
            });

            await client.getPrompts({ q: 'search', tag: 'test', limit: 10, sort: 'created', order: 'desc' });

            expect(mockFetch).toHaveBeenCalledWith(
                expect.stringContaining('q=search'),
                expect.any(Object)
            );
            expect(mockFetch).toHaveBeenCalledWith(
                expect.stringContaining('sort=created'),
                expect.any(Object)
            );
        });

        it('should throw AuthenticationError on 401', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: false,
                status: 401,
                statusText: 'Unauthorized',
                text: () => Promise.resolve(''),
            });

            await expect(client.getPrompts()).rejects.toThrow(AuthenticationError);
        });

        it('should throw ValidationError on 400', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: false,
                status: 400,
                statusText: 'Bad Request',
                text: () => Promise.resolve('Invalid parameter'),
            });

            await expect(client.getPrompts()).rejects.toThrow(ValidationError);
        });
    });

    describe('getPromptVersion', () => {
        it('should fetch specific version', async () => {
            const mockPrompt = { id: 1, title: 'Test', versionNumber: 2 };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockPrompt),
            });

            const prompt = await client.getPromptVersion(1, 2);

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/prompts/1/version/2',
                expect.any(Object)
            );
            expect(prompt).toEqual(mockPrompt);
        });
    });

    describe('getPromptVersions', () => {
        it('should fetch all versions', async () => {
            const mockVersions = [
                { id: 1, versionNumber: 1 },
                { id: 2, versionNumber: 2 },
            ];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockVersions),
            });

            const versions = await client.getPromptVersions(1);
            expect(versions).toHaveLength(2);
        });
    });

    describe('searchPrompts', () => {
        it('should search prompts and return SearchResult', async () => {
            const mockPrompts = [
                { id: 1, title: 'Test' },
                { id: 2, title: 'Test 2' },
            ];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockPrompts),
            });

            const result = await client.searchPrompts('test', { limit: 10 });

            expect(result.prompts).toEqual(mockPrompts);
            expect(result.total).toBe(2);
            expect(result.pageSize).toBe(10);
        });
    });

    describe('getCategories', () => {
        it('should extract categories from prompts', async () => {
            const mockPrompts = [
                { id: 1, category: 'writing' },
                { id: 2, category: 'writing' },
                { id: 3, category: 'coding' },
            ];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockPrompts),
            });

            const categories = await client.getCategories();

            expect(categories).toEqual([
                { name: 'writing', count: 2 },
                { name: 'coding', count: 1 },
            ]);
        });
    });

    describe('getTags', () => {
        it('should extract tags from prompts', async () => {
            const mockPrompts = [
                { id: 1, tags: 'gpt,ai' },
                { id: 2, tags: 'gpt,writing' },
            ];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockPrompts),
            });

            const tags = await client.getTags();

            expect(tags).toContainEqual({ name: 'gpt', count: 2 });
            expect(tags).toContainEqual({ name: 'ai', count: 1 });
            expect(tags).toContainEqual({ name: 'writing', count: 1 });
        });
    });

    describe('recordRun', () => {
        it('should record run successfully', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ id: 123 }),
            });

            const result = await client.recordRun({
                promptId: 1,
                response: 'AI response',
                provider: 'openai',
            });

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/run',
                expect.objectContaining({
                    method: 'POST',
                    body: expect.stringContaining('"promptId":1'),
                })
            );
            expect(result.id).toBe(123);
        });

        it('should throw ValidationError if promptId is missing', async () => {
            await expect(client.recordRun({
                promptId: 0,
                response: 'test',
            })).rejects.toThrow(ValidationError);
        });

        it('should throw ValidationError if response is missing', async () => {
            await expect(client.recordRun({
                promptId: 1,
                response: '',
            })).rejects.toThrow(ValidationError);
        });
    });

    describe('getRuns', () => {
        it('should fetch runs with options', async () => {
            const mockRuns = [{ id: 1, promptId: 1, response: 'test' }];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockRuns),
            });

            const runs = await client.getRuns({ promptId: 1, limit: 10 });

            expect(mockFetch).toHaveBeenCalledWith(
                expect.stringContaining('promptId=1'),
                expect.any(Object)
            );
            expect(runs).toEqual(mockRuns);
        });
    });

    describe('batchRecordRuns', () => {
        it('should batch record multiple runs', async () => {
            mockFetch
                .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ id: 1 }) })
                .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ id: 2 }) });

            const result = await client.batchRecordRuns([
                { promptId: 1, response: 'Response 1' },
                { promptId: 2, response: 'Response 2' },
            ]);

            expect(result.successful).toBe(2);
        });
    });

    describe('getProject', () => {
        it('should fetch project info', async () => {
            const mockProject = { id: 1, name: 'My Project', visibility: 'public' };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockProject),
            });

            const project = await client.getProject();
            expect(project).toEqual(mockProject);
        });
    });

    describe('getStats', () => {
        it('should fetch project statistics', async () => {
            const mockStats = {
                promptCount: 10,
                runCount: 50,
                versionCount: 25,
                categories: [{ name: 'writing', count: 5 }],
                tags: [{ name: 'gpt', count: 8 }],
                lastUpdated: '2024-12-05T00:00:00Z'
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockStats),
            });

            const stats = await client.getStats();

            expect(stats.promptCount).toBe(10);
            expect(stats.runCount).toBe(50);
            expect(stats.versionCount).toBe(25);
            expect(stats.categories).toHaveLength(1);
            expect(stats.tags).toHaveLength(1);
        });
    });

    describe('renderPrompt', () => {
        it('should replace variables in template', () => {
            const template = 'Hello {{name}}, your age is {{age}}';
            const result = client.renderPrompt(template, { name: 'John', age: '30' });

            expect(result).toBe('Hello John, your age is 30');
        });

        it('should handle variables with spaces', () => {
            const template = 'Hello {{ name }}';
            const result = client.renderPrompt(template, { name: 'World' });

            expect(result).toBe('Hello World');
        });
    });

    describe('parseVariables', () => {
        it('should extract variable names from template', () => {
            const template = 'Hello {{name}}, you are {{age}} years old. {{name}} is great!';
            const variables = client.parseVariables(template);

            expect(variables).toEqual(['name', 'age']);
        });

        it('should handle empty template', () => {
            const variables = client.parseVariables('No variables here');
            expect(variables).toEqual([]);
        });
    });

    describe('validateVariables', () => {
        it('should return true when all variables provided', () => {
            const template = 'Hello {{name}}, age: {{age}}';
            const isValid = client.validateVariables(template, { name: 'John', age: '30' });

            expect(isValid).toBe(true);
        });

        it('should return false when variables are missing', () => {
            const template = 'Hello {{name}}, age: {{age}}';
            const isValid = client.validateVariables(template, { name: 'John' });

            expect(isValid).toBe(false);
        });
    });

    describe('createRunner', () => {
        it('should create a reusable runner function', async () => {
            const mockPrompts = [{ id: 1, title: 'Test', content: 'Say {{greeting}}' }];

            mockFetch
                .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(mockPrompts) })
                .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ id: 100 }) });

            const runner = client.createRunner({
                provider: 'test-provider',
                executor: async (content) => `Executed: ${content}`,
            });

            const result = await runner(1, undefined, { greeting: 'Hello' });

            expect(result.response).toBe('Executed: Say Hello');
            expect(result.runId).toBe(100);
        });
    });

    describe('cache', () => {
        it('should clear cache', () => {
            const cachedClient = new PromptManagerClient({
                apiKey: 'test',
                enableCache: true,
            });

            // Should not throw
            cachedClient.clearCache();
            cachedClient.invalidateCache('test-key');
        });
    });

    // ============ Agent Tests ============
    describe('getAgents', () => {
        it('should fetch agents successfully', async () => {
            const mockAgents = [
                { id: 1, name: 'Agent 1', model: 'gpt-4o', isPublic: false },
                { id: 2, name: 'Agent 2', model: 'gpt-4', isPublic: true },
            ];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockAgents),
            });

            const agents = await client.getAgents();

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/agents',
                expect.objectContaining({
                    headers: expect.objectContaining({
                        'Authorization': 'Bearer test-api-key',
                    }),
                })
            );
            expect(agents).toEqual(mockAgents);
            expect(agents).toHaveLength(2);
        });
    });

    describe('getAgent', () => {
        it('should fetch specific agent by ID', async () => {
            const mockAgent = {
                id: 1,
                name: 'Test Agent',
                model: 'gpt-4o',
                systemPrompt: 'You are helpful',
                tools: [{ id: 'web_search', config: null }]
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockAgent),
            });

            const agent = await client.getAgent(1);

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/agents/1',
                expect.any(Object)
            );
            expect(agent).toEqual(mockAgent);
            expect(agent.tools).toHaveLength(1);
        });

        it('should throw NotFoundError on 404', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: false,
                status: 404,
                statusText: 'Not Found',
                text: () => Promise.resolve(''),
            });

            await expect(client.getAgent(999)).rejects.toThrow(NotFoundError);
        });
    });

    describe('chatWithAgent', () => {
        it('should chat with agent and get response', async () => {
            const mockResponse = {
                sessionId: 123,
                message: 'Hello! How can I help you?',
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockResponse),
            });

            const response = await client.chatWithAgent(1, { message: 'Hi' });

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/agents/1/chat',
                expect.objectContaining({
                    method: 'POST',
                    body: expect.stringContaining('"message":"Hi"'),
                })
            );
            expect(response.sessionId).toBe(123);
            expect(response.message).toBe('Hello! How can I help you?');
        });

        it('should handle tools used in response', async () => {
            const mockResponse = {
                sessionId: 123,
                message: 'Here is the search result...',
                toolsUsed: [
                    { name: 'web_search', args: { query: 'test' }, result: 'results...' }
                ]
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockResponse),
            });

            const response = await client.chatWithAgent(1, {
                message: 'Search for test',
                sessionId: 100
            });

            expect(response.toolsUsed).toHaveLength(1);
            expect(response.toolsUsed![0].name).toBe('web_search');
        });
    });

    describe('sendMessage', () => {
        it('should be a convenience wrapper for chatWithAgent', async () => {
            const mockResponse = {
                sessionId: 456,
                message: 'Agent response',
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockResponse),
            });

            const response = await client.sendMessage(1, 'Hello agent', 456);

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/agents/1/chat',
                expect.objectContaining({
                    method: 'POST',
                })
            );
            expect(response.sessionId).toBe(456);
        });
    });

    // ============ Workflow Tests ============
    describe('getWorkflows', () => {
        it('should fetch workflows successfully', async () => {
            const mockWorkflows = [
                { id: 1, name: 'Workflow 1', isActive: true, triggerType: 'manual' },
                { id: 2, name: 'Workflow 2', isActive: false, triggerType: 'schedule' },
            ];

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockWorkflows),
            });

            const workflows = await client.getWorkflows();

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/workflows',
                expect.objectContaining({
                    headers: expect.objectContaining({
                        'Authorization': 'Bearer test-api-key',
                    }),
                })
            );
            expect(workflows).toEqual(mockWorkflows);
            expect(workflows).toHaveLength(2);
        });
    });

    describe('getWorkflow', () => {
        it('should fetch specific workflow with nodes and edges', async () => {
            const mockWorkflow = {
                id: 1,
                name: 'Test Workflow',
                isActive: true,
                triggerType: 'manual',
                nodes: [
                    { id: 1, nodeType: 'start', positionX: 0, positionY: 0 },
                    { id: 2, nodeType: 'agent', agentId: 5, positionX: 100, positionY: 0 },
                    { id: 3, nodeType: 'end', positionX: 200, positionY: 0 },
                ],
                edges: [
                    { id: 1, sourceNodeId: 1, targetNodeId: 2, conditionType: 'always' },
                    { id: 2, sourceNodeId: 2, targetNodeId: 3, conditionType: 'on_success' },
                ]
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockWorkflow),
            });

            const workflow = await client.getWorkflow(1);

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/workflows/1',
                expect.any(Object)
            );
            expect(workflow.nodes).toHaveLength(3);
            expect(workflow.edges).toHaveLength(2);
        });
    });

    describe('runWorkflow', () => {
        it('should run workflow with input and get result', async () => {
            const mockResponse = {
                runId: 789,
                status: 'completed',
                output: 'Workflow output result',
                nodeResults: {
                    '1': { success: true, output: 'input data' },
                    '2': { success: true, output: 'processed data' },
                    '3': { success: true, output: 'Workflow output result' },
                }
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockResponse),
            });

            const result = await client.runWorkflow(1, 'input data');

            expect(mockFetch).toHaveBeenCalledWith(
                'https://api.example.com/api/sdk/workflows/1/run',
                expect.objectContaining({
                    method: 'POST',
                    body: expect.stringContaining('"input":"input data"'),
                })
            );
            expect(result.runId).toBe(789);
            expect(result.status).toBe('completed');
            expect(result.output).toBe('Workflow output result');
        });

        it('should handle workflow failure', async () => {
            // Use 400 error which doesn't trigger retries
            mockFetch.mockResolvedValueOnce({
                ok: false,
                status: 400,
                statusText: 'Bad Request',
                text: () => Promise.resolve('Workflow has no start node'),
            });

            await expect(client.runWorkflow(1, 'test')).rejects.toThrow(PromptManagerError);
        });

        it('should run workflow with complex input object', async () => {
            const mockResponse = {
                runId: 999,
                status: 'completed',
                output: { result: 'processed' },
            };

            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve(mockResponse),
            });

            const complexInput = {
                text: 'Hello',
                options: { format: 'json', verbose: true }
            };
            const result = await client.runWorkflow(1, complexInput);

            expect(result.status).toBe('completed');
        });
    });
});

describe('Error classes', () => {
    it('PromptManagerError has correct properties', () => {
        const error = new PromptManagerError('Test error', 500, 'TEST_CODE');
        expect(error.message).toBe('Test error');
        expect(error.statusCode).toBe(500);
        expect(error.code).toBe('TEST_CODE');
        expect(error.name).toBe('PromptManagerError');
    });

    it('AuthenticationError has correct defaults', () => {
        const error = new AuthenticationError();
        expect(error.statusCode).toBe(401);
        expect(error.code).toBe('AUTHENTICATION_ERROR');
        expect(error.name).toBe('AuthenticationError');
    });

    it('NotFoundError includes resource name', () => {
        const error = new NotFoundError('Prompt 123');
        expect(error.message).toBe('Prompt 123 not found');
        expect(error.statusCode).toBe(404);
        expect(error.name).toBe('NotFoundError');
    });

    it('ValidationError has correct properties', () => {
        const error = new ValidationError('Invalid input');
        expect(error.message).toBe('Invalid input');
        expect(error.statusCode).toBe(400);
        expect(error.code).toBe('VALIDATION_ERROR');
        expect(error.name).toBe('ValidationError');
    });

    it('TimeoutError has correct properties', () => {
        const error = new TimeoutError();
        expect(error.message).toBe('Request timeout');
        expect(error.statusCode).toBe(408);
        expect(error.code).toBe('TIMEOUT');
        expect(error.name).toBe('TimeoutError');
    });

    it('RateLimitError has retryAfter property', () => {
        const error = new RateLimitError(30);
        expect(error.retryAfter).toBe(30);
        expect(error.statusCode).toBe(429);
    });
});
