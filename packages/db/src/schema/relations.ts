import { relations } from "drizzle-orm";
import { tenants } from "./tenants";
import { users } from "./users";
import { memberships } from "./memberships";
import { sessions } from "./sessions";
import { accounts } from "./accounts";
import { locations } from "./locations";
import { serviceCategories } from "./service-categories";
import { services } from "./services";
import { staff } from "./staff";
import { staffServices } from "./staff-services";
import { resources } from "./resources";
import { serviceResources } from "./service-resources";
import { availabilityRules } from "./availability-rules";
import { timeOff } from "./time-off";
import { clients } from "./clients";
import { bookings } from "./bookings";
import { bookingServices } from "./booking-services";
import { bookingResources } from "./booking-resources";
import { bookingStatusLog } from "./booking-status-log";
import { otpCodes } from "./otp-codes";
import { notificationLog } from "./notification-log";
import { auditLog } from "./audit-log";
import { tenantBranding } from "./tenant-branding";
import { tenantLanding } from "./tenant-landing";
import { tenantDomains } from "./tenant-domains";
import { products } from "./products";
import { stockMovements } from "./stock-movements";
import { orders } from "./orders";
import { orderItems } from "./order-items";
import { payments } from "./payments";
import { commissions } from "./commissions";
import { commissionPeriods } from "./commission-periods";
import { suppliers } from "./suppliers";
import { expenseCategories, expenses, accountingPeriods } from "./expenses";
import { invoicesReceived } from "./invoices-received";
import { formTemplates, clientForms, clientNotes } from "./forms";
import { tenantSubscriptions } from "./tenant-subscriptions";
import { agentConversations } from "./agent-conversations";
import { agentMessages } from "./agent-messages";
import { servicePackages } from "./service-packages";
import { packageItems } from "./package-items";
import { clientPackages } from "./client-packages";
import { packagePayments } from "./package-payments";
import { clientPackageSessions } from "./client-package-sessions";
import { clientPackageProducts } from "./client-package-products";

// ── Identity ──────────────────────────────────────────────────────────────────

export const tenantsRelations = relations(tenants, ({ one, many }) => ({
  memberships: many(memberships),
  locations: many(locations),
  serviceCategories: many(serviceCategories),
  services: many(services),
  staff: many(staff),
  resources: many(resources),
  clients: many(clients),
  availabilityRules: many(availabilityRules),
  timeOff: many(timeOff),
  bookings: many(bookings),
  otpCodes: many(otpCodes),
  notificationLog: many(notificationLog),
  auditLog: many(auditLog),
  branding: one(tenantBranding, { fields: [tenants.id], references: [tenantBranding.tenantId] }),
  landing: one(tenantLanding, { fields: [tenants.id], references: [tenantLanding.tenantId] }),
  domains: many(tenantDomains),
  products: many(products),
  stockMovements: many(stockMovements),
  orders: many(orders),
  commissions: many(commissions),
  commissionPeriods: many(commissionPeriods),
  suppliers: many(suppliers),
  expenseCategories: many(expenseCategories),
  expenses: many(expenses),
  accountingPeriods: many(accountingPeriods),
  invoicesReceived: many(invoicesReceived),
  formTemplates: many(formTemplates),
  subscription: one(tenantSubscriptions, { fields: [tenants.id], references: [tenantSubscriptions.tenantId] }),
  agentConversations: many(agentConversations),
  servicePackages: many(servicePackages),
}));

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(memberships),
  sessions: many(sessions),
  accounts: many(accounts),
  staff: many(staff),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  tenant: one(tenants, { fields: [memberships.tenantId], references: [tenants.id] }),
  user: one(users, { fields: [memberships.userId], references: [users.id] }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

// ── Operational ───────────────────────────────────────────────────────────────

export const locationsRelations = relations(locations, ({ one, many }) => ({
  tenant: one(tenants, { fields: [locations.tenantId], references: [tenants.id] }),
  staff: many(staff),
  resources: many(resources),
  availabilityRules: many(availabilityRules),
}));

export const serviceCategoriesRelations = relations(serviceCategories, ({ one, many }) => ({
  tenant: one(tenants, { fields: [serviceCategories.tenantId], references: [tenants.id] }),
  services: many(services),
}));

export const servicesRelations = relations(services, ({ one, many }) => ({
  tenant: one(tenants, { fields: [services.tenantId], references: [tenants.id] }),
  category: one(serviceCategories, { fields: [services.categoryId], references: [serviceCategories.id] }),
  staffServices: many(staffServices),
  serviceResources: many(serviceResources),
}));

export const staffRelations = relations(staff, ({ one, many }) => ({
  tenant: one(tenants, { fields: [staff.tenantId], references: [tenants.id] }),
  location: one(locations, { fields: [staff.locationId], references: [locations.id] }),
  user: one(users, { fields: [staff.userId], references: [users.id] }),
  staffServices: many(staffServices),
  availabilityRules: many(availabilityRules),
  timeOff: many(timeOff),
  bookings: many(bookings),
  commissions: many(commissions),
}));

export const staffServicesRelations = relations(staffServices, ({ one }) => ({
  staff: one(staff, { fields: [staffServices.staffId], references: [staff.id] }),
  service: one(services, { fields: [staffServices.serviceId], references: [services.id] }),
}));

export const resourcesRelations = relations(resources, ({ one, many }) => ({
  tenant: one(tenants, { fields: [resources.tenantId], references: [tenants.id] }),
  location: one(locations, { fields: [resources.locationId], references: [locations.id] }),
  serviceResources: many(serviceResources),
}));

export const serviceResourcesRelations = relations(serviceResources, ({ one }) => ({
  service: one(services, { fields: [serviceResources.serviceId], references: [services.id] }),
  resource: one(resources, { fields: [serviceResources.resourceId], references: [resources.id] }),
}));

export const availabilityRulesRelations = relations(availabilityRules, ({ one }) => ({
  tenant: one(tenants, { fields: [availabilityRules.tenantId], references: [tenants.id] }),
  staff: one(staff, { fields: [availabilityRules.staffId], references: [staff.id] }),
  location: one(locations, { fields: [availabilityRules.locationId], references: [locations.id] }),
}));

export const timeOffRelations = relations(timeOff, ({ one }) => ({
  tenant: one(tenants, { fields: [timeOff.tenantId], references: [tenants.id] }),
  staff: one(staff, { fields: [timeOff.staffId], references: [staff.id] }),
}));

export const clientsRelations = relations(clients, ({ one, many }) => ({
  tenant: one(tenants, { fields: [clients.tenantId], references: [tenants.id] }),
  bookings: many(bookings),
  clientPackages: many(clientPackages),
}));

// ── Bookings ──────────────────────────────────────────────────────────────────

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  tenant: one(tenants, { fields: [bookings.tenantId], references: [tenants.id] }),
  client: one(clients, { fields: [bookings.clientId], references: [clients.id] }),
  staff: one(staff, { fields: [bookings.staffId], references: [staff.id] }),
  location: one(locations, { fields: [bookings.locationId], references: [locations.id] }),
  services: many(bookingServices),
  resources: many(bookingResources),
  statusLog: many(bookingStatusLog),
}));

export const bookingServicesRelations = relations(bookingServices, ({ one }) => ({
  booking: one(bookings, { fields: [bookingServices.bookingId], references: [bookings.id] }),
  service: one(services, { fields: [bookingServices.serviceId], references: [services.id] }),
}));

export const bookingResourcesRelations = relations(bookingResources, ({ one }) => ({
  booking: one(bookings, { fields: [bookingResources.bookingId], references: [bookings.id] }),
  resource: one(resources, { fields: [bookingResources.resourceId], references: [resources.id] }),
}));

export const bookingStatusLogRelations = relations(bookingStatusLog, ({ one }) => ({
  booking: one(bookings, { fields: [bookingStatusLog.bookingId], references: [bookings.id] }),
}));

export const otpCodesRelations = relations(otpCodes, ({ one }) => ({
  tenant: one(tenants, { fields: [otpCodes.tenantId], references: [tenants.id] }),
}));

export const notificationLogRelations = relations(notificationLog, ({ one }) => ({
  tenant: one(tenants, { fields: [notificationLog.tenantId], references: [tenants.id] }),
  booking: one(bookings, { fields: [notificationLog.bookingId], references: [bookings.id] }),
}));

export const auditLogRelations = relations(auditLog, ({ one }) => ({
  tenant: one(tenants, { fields: [auditLog.tenantId], references: [tenants.id] }),
}));

export const tenantBrandingRelations = relations(tenantBranding, ({ one }) => ({
  tenant: one(tenants, { fields: [tenantBranding.tenantId], references: [tenants.id] }),
}));

export const tenantDomainsRelations = relations(tenantDomains, ({ one }) => ({
  tenant: one(tenants, { fields: [tenantDomains.tenantId], references: [tenants.id] }),
}));

// ── POS ───────────────────────────────────────────────────────────────────────

export const productsRelations = relations(products, ({ one, many }) => ({
  tenant: one(tenants, { fields: [products.tenantId], references: [tenants.id] }),
  stockMovements: many(stockMovements),
}));

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  tenant: one(tenants, { fields: [stockMovements.tenantId], references: [tenants.id] }),
  product: one(products, { fields: [stockMovements.productId], references: [products.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  tenant: one(tenants, { fields: [orders.tenantId], references: [tenants.id] }),
  client: one(clients, { fields: [orders.clientId], references: [clients.id] }),
  location: one(locations, { fields: [orders.locationId], references: [locations.id] }),
  items: many(orderItems),
  payments: many(payments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  booking: one(bookings, { fields: [orderItems.bookingId], references: [bookings.id] }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
}));

// ── Commissions ───────────────────────────────────────────────────────────────

export const commissionsRelations = relations(commissions, ({ one }) => ({
  tenant: one(tenants, { fields: [commissions.tenantId], references: [tenants.id] }),
  staff: one(staff, { fields: [commissions.staffId], references: [staff.id] }),
  period: one(commissionPeriods, { fields: [commissions.periodId], references: [commissionPeriods.id] }),
}));

export const commissionPeriodsRelations = relations(commissionPeriods, ({ one, many }) => ({
  tenant: one(tenants, { fields: [commissionPeriods.tenantId], references: [tenants.id] }),
  commissions: many(commissions),
}));

// ── Accounting ────────────────────────────────────────────────────────────────

export const suppliersRelations = relations(suppliers, ({ one, many }) => ({
  tenant: one(tenants, { fields: [suppliers.tenantId], references: [tenants.id] }),
  expenses: many(expenses),
  invoicesReceived: many(invoicesReceived),
}));

export const expenseCategoriesRelations = relations(expenseCategories, ({ one, many }) => ({
  tenant: one(tenants, { fields: [expenseCategories.tenantId], references: [tenants.id] }),
  expenses: many(expenses),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  tenant: one(tenants, { fields: [expenses.tenantId], references: [tenants.id] }),
  category: one(expenseCategories, { fields: [expenses.categoryId], references: [expenseCategories.id] }),
  supplier: one(suppliers, { fields: [expenses.supplierId], references: [suppliers.id] }),
  location: one(locations, { fields: [expenses.locationId], references: [locations.id] }),
}));

export const accountingPeriodsRelations = relations(accountingPeriods, ({ one }) => ({
  tenant: one(tenants, { fields: [accountingPeriods.tenantId], references: [tenants.id] }),
}));

export const invoicesReceivedRelations = relations(invoicesReceived, ({ one }) => ({
  tenant: one(tenants, { fields: [invoicesReceived.tenantId], references: [tenants.id] }),
  supplier: one(suppliers, { fields: [invoicesReceived.supplierId], references: [suppliers.id] }),
}));

// ── Forms ─────────────────────────────────────────────────────────────────────

export const formTemplatesRelations = relations(formTemplates, ({ one, many }) => ({
  tenant: one(tenants, { fields: [formTemplates.tenantId], references: [tenants.id] }),
  clientForms: many(clientForms),
}));

export const clientFormsRelations = relations(clientForms, ({ one }) => ({
  tenant: one(tenants, { fields: [clientForms.tenantId], references: [tenants.id] }),
  client: one(clients, { fields: [clientForms.clientId], references: [clients.id] }),
  template: one(formTemplates, { fields: [clientForms.templateId], references: [formTemplates.id] }),
  booking: one(bookings, { fields: [clientForms.bookingId], references: [bookings.id] }),
}));

export const clientNotesRelations = relations(clientNotes, ({ one }) => ({
  tenant: one(tenants, { fields: [clientNotes.tenantId], references: [tenants.id] }),
  client: one(clients, { fields: [clientNotes.clientId], references: [clients.id] }),
}));

// ── Subscriptions ─────────────────────────────────────────────────────────────

export const tenantSubscriptionsRelations = relations(tenantSubscriptions, ({ one }) => ({
  tenant: one(tenants, { fields: [tenantSubscriptions.tenantId], references: [tenants.id] }),
}));

// ── Agent / VitalBot ──────────────────────────────────────────────────────────

export const agentConversationsRelations = relations(agentConversations, ({ one, many }) => ({
  tenant: one(tenants, { fields: [agentConversations.tenantId], references: [tenants.id] }),
  client: one(clients, { fields: [agentConversations.clientId], references: [clients.id] }),
  assignedStaff: one(staff, { fields: [agentConversations.assignedStaffId], references: [staff.id] }),
  messages: many(agentMessages),
}));

export const agentMessagesRelations = relations(agentMessages, ({ one }) => ({
  tenant: one(tenants, { fields: [agentMessages.tenantId], references: [tenants.id] }),
  conversation: one(agentConversations, { fields: [agentMessages.conversationId], references: [agentConversations.id] }),
}));

// ── Packages ──────────────────────────────────────────────────────────────────

export const servicePackagesRelations = relations(servicePackages, ({ one, many }) => ({
  tenant: one(tenants, { fields: [servicePackages.tenantId], references: [tenants.id] }),
  items: many(packageItems),
  clientPackages: many(clientPackages),
}));

export const packageItemsRelations = relations(packageItems, ({ one, many }) => ({
  package: one(servicePackages, { fields: [packageItems.packageId], references: [servicePackages.id] }),
  service: one(services, { fields: [packageItems.serviceId], references: [services.id] }),
  product: one(products, { fields: [packageItems.productId], references: [products.id] }),
  sessions: many(clientPackageSessions),
}));

export const clientPackagesRelations = relations(clientPackages, ({ one, many }) => ({
  tenant: one(tenants, { fields: [clientPackages.tenantId], references: [tenants.id] }),
  client: one(clients, { fields: [clientPackages.clientId], references: [clients.id] }),
  package: one(servicePackages, { fields: [clientPackages.packageId], references: [servicePackages.id] }),
  sessions: many(clientPackageSessions),
  payments: many(packagePayments),
  products: many(clientPackageProducts),
}));

export const clientPackageSessionsRelations = relations(clientPackageSessions, ({ one }) => ({
  clientPackage: one(clientPackages, { fields: [clientPackageSessions.clientPackageId], references: [clientPackages.id] }),
  packageItem: one(packageItems, { fields: [clientPackageSessions.packageItemId], references: [packageItems.id] }),
  booking: one(bookings, { fields: [clientPackageSessions.bookingId], references: [bookings.id] }),
}));

export const clientPackageProductsRelations = relations(clientPackageProducts, ({ one }) => ({
  clientPackage: one(clientPackages, { fields: [clientPackageProducts.clientPackageId], references: [clientPackages.id] }),
  product: one(products, { fields: [clientPackageProducts.productId], references: [products.id] }),
}));

export const packagePaymentsRelations = relations(packagePayments, ({ one }) => ({
  tenant: one(tenants, { fields: [packagePayments.tenantId], references: [tenants.id] }),
  clientPackage: one(clientPackages, { fields: [packagePayments.clientPackageId], references: [clientPackages.id] }),
}));

// ── Insumos ──────────────────────────────────────────────────────────────────
import { supplies, serviceSupplies, supplyMovements } from "./supplies";

export const suppliesRelations = relations(supplies, ({ one, many }) => ({
  tenant: one(tenants, { fields: [supplies.tenantId], references: [tenants.id] }),
  serviceLinks: many(serviceSupplies),
  movements: many(supplyMovements),
}));

export const serviceSuppliesRelations = relations(serviceSupplies, ({ one }) => ({
  service: one(services, { fields: [serviceSupplies.serviceId], references: [services.id] }),
  supply: one(supplies, { fields: [serviceSupplies.supplyId], references: [supplies.id] }),
}));

export const supplyMovementsRelations = relations(supplyMovements, ({ one }) => ({
  supply: one(supplies, { fields: [supplyMovements.supplyId], references: [supplies.id] }),
  booking: one(bookings, { fields: [supplyMovements.bookingId], references: [bookings.id] }),
  service: one(services, { fields: [supplyMovements.serviceId], references: [services.id] }),
  client: one(clients, { fields: [supplyMovements.clientId], references: [clients.id] }),
}));
