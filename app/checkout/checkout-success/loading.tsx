import { Loader } from "@/components/ui/loader";

/** Route transition from checkout into order confirmation. */
export default function Loading() {
  return (
    <div className="grid min-h-[100svh] place-items-center bg-white [:root[data-nt=dark]_&]:bg-h-surface">
      <Loader state="composing" label="Confirming your order" />
    </div>
  );
}
