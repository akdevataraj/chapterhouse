let tail = Promise.resolve();
export async function commerceLock(fn) {
  const previous = tail;
  let done;
  tail = new Promise((resolve) => {
    done = resolve;
  });
  await previous;
  try {
    return await fn();
  } finally {
    done();
  }
}
