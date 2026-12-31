import { MembershipRole } from "./context";

export type McpToolName =
  | "list_businesses"
  | "get_today_summary"
  | "list_appointments"
  | "search_clients"
  | "get_client"
  | "list_services"
  | "list_staff"
  | "check_availability"
  | "get_sales_report"
  | "get_low_stock"
  | "create_booking"
  | "cancel_booking"
  | "reschedule_booking"
  | "create_client";

// Definir qué roles pueden acceder a cada tool
const rolePermissions: Record<MembershipRole, Set<McpToolName>> = {
  owner: new Set<McpToolName>([
    // Read-only tools
    "list_businesses",
    "get_today_summary",
    "list_appointments",
    "search_clients",
    "get_client",
    "list_services",
    "list_staff",
    "check_availability",
    "get_sales_report",
    "get_low_stock",
    // Write tools
    "create_booking",
    "cancel_booking",
    "reschedule_booking",
    "create_client",
  ]),
  admin: new Set<McpToolName>([
    // Read-only tools
    "list_businesses",
    "get_today_summary",
    "list_appointments",
    "search_clients",
    "get_client",
    "list_services",
    "list_staff",
    "check_availability",
    "get_sales_report",
    "get_low_stock",
    // Write tools
    "create_booking",
    "cancel_booking",
    "reschedule_booking",
    "create_client",
  ]),
  staff: new Set<McpToolName>([
    // Read-only tools (general)
    "list_businesses",
    "get_today_summary",
    "list_appointments",
    "search_clients",
    "get_client",
    "list_services",
    "list_staff",
    "check_availability",
    // Write tools (limited to booking operations)
    "create_booking",
    "cancel_booking",
    "reschedule_booking",
    "create_client",
  ]),
  reception: new Set<McpToolName>([
    // Read-only tools (general)
    "list_businesses",
    "get_today_summary",
    "list_appointments",
    "search_clients",
    "get_client",
    "list_services",
    "list_staff",
    "check_availability",
    // Write tools (limited to booking operations)
    "create_booking",
    "cancel_booking",
    "reschedule_booking",
    "create_client",
  ]),
};

export function canAccessTool(role: MembershipRole, toolName: string): boolean {
  const permissions = rolePermissions[role];
  return permissions.has(toolName as McpToolName);
}

export function getAccessibleTools(role: MembershipRole): McpToolName[] {
  return Array.from(rolePermissions[role]);
}
