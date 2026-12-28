/** The rulebook's Title Case for a label; upstream's strings ("Mark played") are sentence case. */
export const titleCase = (words: string) => words.replace(/(^|\s)([a-z])(\w*)/g, (all, gap: string, first: string, rest: string) => (
    /^(a|an|and|at|by|for|from|in|of|on|or|the|to|with)$/.test(first + rest) && gap ? all : gap + first.toUpperCase() + rest));
