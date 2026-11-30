/*
 * A slow, soft swell for the optional pause. It runs only when motion is on
 * (full or subtle), for a handful of breaths, then rests; with motion off the
 * circle is simply still. Nothing measures or shows how long the pause lasts.
 */
const BREATHE_KEYFRAMES =
  "@keyframes gl-connect-breathe{0%,100%{transform:scale(0.86);opacity:0.55}50%{transform:scale(1);opacity:1}}";

/** An optional, untimed pause, simply there: a still (or gently breathing) circle and a few quiet words. */
export function TakeAMoment() {
  return (
    <div role="group" aria-label="A quiet moment" className="flex flex-col items-center gap-6 text-center">
      <style href="gl-connect-breathe" precedence="default">
        {BREATHE_KEYFRAMES}
      </style>
      <div aria-hidden className="relative flex size-36 items-center justify-center sm:size-40">
        <div className="absolute inset-0 rounded-full bg-sacred-accent/10 motion-on:animate-[gl-connect-breathe_10s_ease-in-out_6]" />
        <div className="absolute inset-7 rounded-full bg-sacred-accent/15 motion-on:animate-[gl-connect-breathe_10s_ease-in-out_6]" />
        <div className="size-2.5 rounded-full bg-sacred-accent/70" />
      </div>
      <p className="max-w-xs font-serif text-lg leading-relaxed text-pretty text-sacred-fg">Be still. Read the verses again, or simply rest.</p>
    </div>
  );
}
