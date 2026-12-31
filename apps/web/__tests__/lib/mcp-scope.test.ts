import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/mcp/context", () => ({ McpContextError: class extends Error {} }));
import { assertScopeFor, McpScopeError } from "@/lib/mcp/errors";

describe("scopes del MCP", () => {
  it("un token de solo lectura no puede escribir", () => {
    expect(() => assertScopeFor("write", ["vitalsync.read"])).toThrow(McpScopeError);
    expect(() => assertScopeFor("write", [])).toThrow(McpScopeError);
  });
  it("lectura con read o write; escritura con write", () => {
    expect(() => assertScopeFor("read", ["vitalsync.read"])).not.toThrow();
    expect(() => assertScopeFor("read", ["vitalsync.write"])).not.toThrow();
    expect(() => assertScopeFor("write", ["vitalsync.read", "vitalsync.write"])).not.toThrow();
  });
});
