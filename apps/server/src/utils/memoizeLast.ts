/** Keeps the last result for as long as the arguments are the same ones */
export function memoizeLast<Args extends readonly unknown[], Result>(calculate: (...args: Args) => Result) {
  let last: { args: Args; result: Result } | null = null;
  return (...args: Args): Result => {
    if (last === null || args.some((arg, index) => !Object.is(arg, last?.args[index]))) {
      last = { args, result: calculate(...args) };
    }
    return last.result;
  };
}
