import { Loader } from "@/components/ui/loader";

/** Shown while a route segment streams in (Next.js Suspense). Product-specific routes use their own loading.tsx. */
export default function Loading() {
  return (
    <div className="grid min-h-[70svh] place-items-center">
      <Loader label="Loading" />
    </div>
  );
}
