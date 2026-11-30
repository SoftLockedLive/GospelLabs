/**
 * "About 15 min · 4 steps" on screen. Screen readers get the same line as one phrase ("Takes about 15 minutes,
 * 4 steps"), not the pieces read one by one with the dot between them (4.5.1 read "Time: About 15 min· , 4 steps").
 */
export function StudyLength({ minutes, steps }: { minutes: number; steps: number }) {
  const stepWord = steps === 1 ? "step" : "steps";
  return (
    <>
      <span className="sr-only">{`Takes about ${minutes} minutes, ${steps} ${stepWord}`}</span>
      <span aria-hidden>{`About ${minutes} min · ${steps} ${stepWord}`}</span>
    </>
  );
}
