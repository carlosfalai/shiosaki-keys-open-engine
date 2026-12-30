export function createSetlistController(maxItems = 20) {
  let queue = [];
  let currentIndex = 0;
  let endless = false;

  function add(songId) {
    if (!songId || queue.length >= maxItems) return false;
    queue.push(songId);
    return true;
  }

  function remove(idx) {
    if (idx < 0 || idx >= queue.length) return false;
    queue.splice(idx, 1);
    if (currentIndex >= queue.length) currentIndex = Math.max(0, queue.length - 1);
    return true;
  }

  function move(from, to) {
    if (from < 0 || from >= queue.length || to < 0 || to >= queue.length) return false;
    const [item] = queue.splice(from, 1);
    queue.splice(to, 0, item);
    return true;
  }

  function clear() {
    queue = [];
    currentIndex = 0;
  }

  function toggleEndless(forceValue) {
    endless = typeof forceValue === 'boolean' ? forceValue : !endless;
    return endless;
  }

  function current() {
    return queue[currentIndex] || null;
  }

  function advance(carryStreak = 0) {
    if (queue.length === 0) return { songId: null, carriedStreak: carryStreak, done: true };
    if (currentIndex + 1 < queue.length) {
      currentIndex += 1;
      return { songId: queue[currentIndex], carriedStreak: carryStreak, done: false };
    }
    if (endless) {
      currentIndex = 0;
      return { songId: queue[0], carriedStreak: carryStreak, done: false };
    }
    return { songId: null, carriedStreak: carryStreak, done: true };
  }

  return {
    add,
    remove,
    move,
    clear,
    toggleEndless,
    isEndless: () => endless,
    current,
    advance,
    list: () => [...queue],
    getIndex: () => currentIndex,
  };
}
