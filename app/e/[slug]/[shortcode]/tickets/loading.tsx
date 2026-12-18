import { Loader } from "@/components/ui/loader";

/* Client navigations to tickets (e.g. leaving checkout after a hold ends) show this until the seat page is ready. */
export default function Loading() {
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-white [:root[data-nt=dark]_&]:bg-h-surface">
      <Loader state="working" label="Loading tickets" />
    </div>
  );
}