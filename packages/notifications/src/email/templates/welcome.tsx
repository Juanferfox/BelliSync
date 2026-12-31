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

interface WelcomeEmailProps {
  businessName: string;
  trialDays: number;
  loginUrl: string;
}

export function WelcomeEmail({
  businessName,
  trialDays,
  loginUrl,
}: WelcomeEmailProps): React.ReactElement {
  return (
    <Html>
      <Head />
      <Preview>{`Welcome to BelliSync — your ${trialDays}-day trial starts now`}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Welcome to BelliSync!</Heading>
          <Text style={text}>Hi {businessName},</Text>
          <Text style={text}>
            Your {trialDays}-day free trial has started. You have full access
            to all features during this period.
          </Text>
          <Section style={details}>
            <Text style={detailRow}>
              <strong>Trial ends:</strong>{" "}
              {new Date(Date.now() + trialDays * 86400000).toLocaleDateString()}
            </Text>
            <Text style={detailRow}>
              <strong>Plan:</strong> Starter (free)
            </Text>
          </Section>
          <Button style={button} href={loginUrl}>
            Go to Dashboard
          </Button>
          <Text style={footer}>
            If you have any questions, reply to this email.
          </Text>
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

const footer = {
  color: "#8898aa",
  fontSize: "12px",
  lineHeight: "16px",
  padding: "0 48px",
  marginTop: "32px",
};
