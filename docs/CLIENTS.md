# Client connection notes

EPK exposes one standards-based remote MCP endpoint for every compatible AI
client:

```text
https://mcp.epkproperties.com/mcp
```

Use Streamable HTTP with no authentication. Client settings use different
labels, but the endpoint and public tool surface do not change.

## MCP Apps

Clients that implement the MCP Apps extension can render the interactive EPK
Property Explorer. Clients without MCP Apps support still receive complete text
and structured results from all six tools.

## ChatGPT

During development or review, add the endpoint as a custom MCP app/connector in
ChatGPT developer settings. Public directory availability is tracked at
<https://mcp.epkproperties.com/status> and must not be assumed until OpenAI
review is complete.

## Claude

Claude clients that support remote custom connectors can use the same endpoint.
The standard MCP App resource is portable; public Connectors Directory
availability is tracked separately from protocol compatibility.

## IDEs and agents

Cursor, VS Code, Codex and other MCP clients can use the generic configuration
from the repository README when they support remote Streamable HTTP servers.

## Expected surface

- 6 read-only tools
- 2 prompts
- 1 MCP App resource
- no authentication
- no write operations

Verify current metadata from the public
[server card](https://mcp.epkproperties.com/.well-known/mcp/server-card.json).
