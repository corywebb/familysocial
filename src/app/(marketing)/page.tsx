import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-5 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">familysocial</h1>
      <p className="text-muted-foreground">
        A private place for your family to share photos, plan events and talk,
        seen only by the people you invite.
      </p>
      <Button size="lg" disabled>
        Sign in (coming soon)
      </Button>
    </main>
  );
}
