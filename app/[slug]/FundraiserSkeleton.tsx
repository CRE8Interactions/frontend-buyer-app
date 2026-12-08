import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* The loading state of a fundraiser: the same shapes as the page (nav pill, back link, crest and title, the picture, the progress card, the story, and on a computer the giving card at its real size), so nothing jumps when the page arrives. No hooks, so it renders on the server. Shapes use the two skeleton fills of the other stage skeletons. */
const S = ({ className, layer = 1 }: { className?: string; layer?: 1 | 2 }) => (
  <Skeleton aria-hidden className={cn(layer === 1 ? "bg-(color:--sk-1)" : "bg-(color:--sk-2)", className)} />
);

export default function FundraiserSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading fundraiser" className="relative min-h-screen">
      <S layer={2} className="absolute left-1/2 top-3.5 z-10 h-[52px] w-[min(520px,calc(100%-24px))] -translate-x-1/2 rounded-full" />
      <div className="mx-auto grid w-full max-w-[1240px] gap-6 px-4 pb-24 pt-[100px] min-[960px]:grid-cols-[minmax(0,1fr)_minmax(420px,480px)] min-[960px]:gap-10 min-[960px]:px-8 min-[960px]:pt-[112px]">
        <div className="grid content-start gap-6 min-[960px]:gap-8">
          <div className="grid gap-5">
            <S layer={2} className="h-5 w-44 rounded-lg" />
            <div className="flex items-center gap-5">
              <S layer={2} className="h-[66px] w-[88px] shrink-0 rounded-xl" />
              <div className="grid flex-1 gap-3"><S layer={2} className="h-9 w-4/5 max-w-[520px] rounded-xl" /><S layer={2} className="h-4 w-48 rounded-lg" /></div>
            </div>
          </div>
          <S className="h-[200px] rounded-[28px] min-[960px]:h-[340px]" />
          <S className="h-[190px] rounded-[22px]" />
          <div className="grid gap-3 px-1"><S layer={2} className="h-6 w-40 rounded-lg" /><S layer={2} className="h-5 w-full rounded-lg" /><S layer={2} className="h-5 w-11/12 rounded-lg" /><S layer={2} className="h-5 w-2/3 rounded-lg" /></div>
        </div>
        <div className="hidden min-[960px]:block"><S className="sticky top-[96px] h-[min(720px,calc(100svh-136px))] min-h-[520px] rounded-[28px]" /></div>
      </div>
    </div>
  );
}
