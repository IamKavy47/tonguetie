import PlushieTutor from "./PlushieTutor";

/** A card with the mini plushie peeking over its top edge, paws and all. */
export default function PeekCard({ mood = "idle", children }) {
  return (
    <div className="relative pt-20">
      <PlushieTutor mood={mood} className="absolute left-1/2 top-0 w-32 -translate-x-1/2" />
      <div className="card relative">
        <span aria-hidden className="absolute -top-2.5 left-[calc(50%-3.25rem)] h-5 w-8 rounded-full bg-[#EE9489]" />
        <span aria-hidden className="absolute -top-2.5 right-[calc(50%-3.25rem)] h-5 w-8 rounded-full bg-[#EE9489]" />
        {children}
      </div>
    </div>
  );
}
