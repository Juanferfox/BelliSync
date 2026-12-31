import { Card } from "@/lib/primereact";
import { Button } from "@/lib/primereact";
import Link from "next/link";

export default function NoAccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-3">
      <Card className="w-full max-w-sm text-center">
        <h3 className="mb-2 text-xl font-semibold">Access denied</h3>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            You do not have access to this workspace.
          </p>
          <Button outlined>
            <Link href="/">Go home</Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
