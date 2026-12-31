export { sendEmail, sendReceiptEmail, sendLowStockEmail } from "./email/client";
export type { ReceiptInfo, ReceiptItem, LowStockInfo } from "./email/client";
export { sendWhatsAppTemplate, sendWhatsAppText, sendWhatsAppImage } from "./whatsapp/client";
export { getTransport } from "./whatsapp/transport";
export type { WhatsAppTransport } from "./whatsapp/transport";
export {
  confirmationMessage,
  reminder24hMessage,
  reminder2hMessage,
} from "./whatsapp/templates";
export type { BookingInfo } from "./whatsapp/templates";
