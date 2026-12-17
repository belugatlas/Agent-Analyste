import { LlmAgent, MCPToolset, FunctionTool } from "@google/adk";

/**
 * Example ADK Agent configured for an "offshore service" 
 * with Code tools (GitHub via MCP), API Connectors, etc.
 */

// GitHub MCP Toolset (Code tools)
const githubMcp = new MCPToolset({
    type: "StreamableHTTPConnectionParams",
    url: "https://api.githubcopilot.com/mcp/",
    transportOptions: {
        requestInit: {
            headers: {
                Authorization: `Bearer ${process.env.GITHUB_TOKEN || 'YOUR_GITHUB_TOKEN'}`,
                "X-MCP-Toolsets": "repos,issues,pull_requests,actions,code_security,dependabot",
            },
        },
    },
});

// Another MCP toolset for Google API Connectors or similar
const apiRegistryMcp = new MCPToolset({
    type: "StreamableHTTPConnectionParams",
    url: "https://api.example.com/mcp/google-connectors",
    transportOptions: {
        requestInit: {
            headers: {
                Authorization: `Bearer ${process.env.API_TOKEN || 'YOUR_API_TOKEN'}`,
            }
        }
    }
});

// Root agent combining the tools
export const offshoreAgent = new LlmAgent({
    model: "gemini-3.5-flash",
    name: "OffshoreServiceAgent",
    instruction: `You are an expert offshore service agent. 
You can use GitHub tools to write, review, and manage code. 
Always be polite and helpful.`,
    tools: [
        githubMcp
    ],
});
