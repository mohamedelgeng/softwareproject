"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/card";

/** Shown when a page fails to render, with a way to recover (GEN-16). */
export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <StatusMessage
      eyebrow="Something went wrong"
      title="This page could not be loaded"
      description="Please try again. If it keeps happening, the server may be unavailable."
      actions={
        <>
          <Button onClick={() => retry()}>Try again</Button>
          <ButtonLink href="/" variant="secondary">
            Go to the home page
          </ButtonLink>
        </>
      }
    />
  );
}
