import StageSkeleton from "@/components/molecules/StageSkeleton";

/* The skeleton fades in only after a short wait, so an address that turns out to be a 404 (or a page that loads fast) never flashes it; a page that really is slow still shows it. */
export default function Loading() {
  return (
    <div className="slug-loading">
      <style>{`.slug-loading{animation:slug-loading-in .25s ease-out .35s both}@keyframes slug-loading-in{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){.slug-loading{animation-duration:.01s}}`}</style>
      <StageSkeleton variant="stage" label="Loading page" />
    </div>
  );
}
