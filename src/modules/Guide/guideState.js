export const exercises = [[1,1,1], [2,2,2], [5,5,5,5], [3,'deliver'], [1,2], [1,2,5]];
export const guideReward = 300;
export const freshGuide = () => ({ page: 0, counts: exercises.map(() => 0), completed: false });

function credits(guide) {
  return guide.earned ?? guide.counts.map((n,i) => n === exercises[i].length);
}

export function guideActions(set) {
  return {
    guide: freshGuide(), guideActive: false,
    enterGuide: () => set(({guide}) => ({
      guideActive: true,
      guide: guide.counts.every((n,i) => n === exercises[i].length)
        ? {...freshGuide(), completed: true} : guide,
    })),
    guidePage: page => set(state => Number.isInteger(page) && page >= 0 && page < exercises.length
      ? {guide: {...state.guide, page, earned: credits(state.guide),
          counts: state.guide.counts.map((n,i) => i === page && page !== state.guide.page && (page < state.guide.page || n === exercises[i].length) ? 0 : n)}} : state),
    guideAction: action => set(state => {
      const {guide} = state, {page, counts} = guide;
      if (!state.guideActive || action !== exercises[page][counts[page]] || action === undefined) return state;
      const next = counts.map((n,i) => n + Number(i === page));
      const earned = credits(guide).map((was,i) => was || next[i] === exercises[i].length);
      const completed = earned.every(Boolean);
      return {guide: {page, counts: next, earned, completed: completed || guide.completed}, stones: state.stones + (completed && !guide.completed ? guideReward : 0)};
    }),
  };
}
