let fall: (() => void) | null = null;

/** Starts a fall of snow over the page; nothing outside the Christmas theme. Call it freely. */
export const letItSnow = () => {
  fall?.();
};

/** `letItSnow` calls `answer` until the returned function is called. */
export const answerLetItSnow = (answer: () => void) => {
  fall = answer;

  return () => {
    if (fall === answer) {
      fall = null;
    }
  };
};
