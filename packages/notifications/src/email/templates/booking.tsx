import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import React from "react";

interface BookingEmailProps {
  businessName: string;
  clientName: string;
  serviceName: string;
  date: string;
  time: string;
  duration: string;
  bookingId: string;
}

export function BookingConfirmedEmail({
  businessName,
  clientName,
  serviceName,
  date,
  time,
  duration,
  bookingId,
}: BookingEmailProps): React.ReactElement {
  return (
    <Html>
      <Head />
      <Preview>Your booking at {businessName} is confirmed</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Booking Confirmed</Heading>
          <Text style={text}>Hi {clientName},</Text>
          <Text style={text}>
            Your appointment at <strong>{businessName}</strong> has been confirmed.
          </Text>
          <Section style={details}>
            <Text style={detailRow}>
              <strong>Service:</strong> {serviceName}
            </Text>
            <Text style={detailRow}>
              <strong>Date:</strong> {date}
            </Text>
            <Text style={detailRow}>
              <strong>Time:</strong> {time}
            </Text>
            <Text style={detailRow}>
              <strong>Duration:</strong> {duration}
            </Text>
            <Text style={detailRow}>
              <strong>Booking ID:</strong> {bookingId}
            </Text>
          </Section>
          <Button style={button} href="#">
            View Details
          </Button>
        </Container>
      </Body>
    </Html>
  );
}

export function BookingReminderEmail({
  businessName,
  clientName,
  serviceName,
  date,
  time,
}: Omit<BookingEmailProps, "duration" | "bookingId">): React.ReactElement {
  return (
    <Html>
      <Head />
      <Preview>Reminder: Your appointment at {businessName}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Appointment Reminder</Heading>
          <Text style={text}>Hi {clientName},</Text>
          <Text style={text}>
            This is a reminder for your upcoming appointment at{" "}
            <strong>{businessName}</strong>.
          </Text>
          <Section style={details}>
            <Text style={detailRow}>
              <strong>Service:</strong> {serviceName}
            </Text>
            <Text style={detailRow}>
              <strong>Date:</strong> {date}
            </Text>
            <Text style={detailRow}>
              <strong>Time:</strong> {time}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const main = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "20px 0 48px",
  marginBottom: "64px",
};

const h1 = {
  color: "#333",
  fontSize: "24px",
  fontWeight: "bold",
  padding: "0 48px",
};

const text = {
  color: "#333",
  fontSize: "16px",
  lineHeight: "24px",
  padding: "0 48px",
};

const details = {
  padding: "24px 48px",
  backgroundColor: "#f6f9fc",
  margin: "16px 48px",
  borderRadius: "4px",
};

const detailRow = {
  margin: "4px 0",
  fontSize: "14px",
};

const button = {
  backgroundColor: "#2563eb",
  borderRadius: "4px",
  color: "#fff",
  fontSize: "14px",
  fontWeight: "bold",
  textDecoration: "none",
  textAlign: "center" as const,
  display: "block",
  width: "200px",
  padding: "12px",
  margin: "24px 48px",
};
