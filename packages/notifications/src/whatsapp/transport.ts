import { sendWhatsAppImage, sendWhatsAppText } from "./client";

export interface WhatsAppTransport {
  send(tenantId: string, to: string, text: string): Promise<void>;
  sendImage(tenantId: string, to: string, imageUrl: string, caption: string): Promise<void>;
}

const evolutionTransport: WhatsAppTransport = {
  async send(tenantId, to, text) {
    await sendWhatsAppText(tenantId, to, text, "agent_reply");
  },
  async sendImage(tenantId, to, imageUrl, caption) {
    await sendWhatsAppImage(tenantId, to, imageUrl, caption, "agent_reply");
  },
};

// Swap to "cloud" here when tenants migrate to Meta Cloud API official.
// The implementation lives in ./client.ts (sendWhatsAppTemplate already exists).
export function getTransport(): WhatsAppTransport {
  return evolutionTransport;
}
