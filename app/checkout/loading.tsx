import { Loader } from "@/components/ui/loader";

/** Route transition into checkout — same enter caption as CheckoutStates before cart shape is known. */
export default function Loading() {
  return (
    <div className="grid min-h-[100svh] place-items-center bg-white [:root[data-nt=dark]_&]:bg-h-surface">
      <Loader state="connecting" label="Securing checkout" />
    </div>
  );
}