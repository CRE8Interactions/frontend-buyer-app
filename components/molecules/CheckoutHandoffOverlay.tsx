import { Loader } from "@/components/ui/loader";

/** Full-screen loader during client navigation (checkout, login, etc. — matches route `loading.tsx` shells). */
export default function CheckoutHandoffOverlay({ label = "Securing checkout" }: { label?: string }) {
  return (
    <div
      className="fixed inset-0 z-[200] grid min-h-[100svh] place-items-center bg-white [:root[data-nt=dark]_&]:bg-h-surface"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <Loader state="connecting" label={label} />
    </div>
  );
}