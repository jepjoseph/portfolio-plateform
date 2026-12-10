export function createRefreshGuard(revision = () => 0) {
  let generation = 0;
  return {
    begin() {
      const token = ++generation;
      const version = revision();
      return { latest: () => token === generation, current: () => token === generation && version === revision() };
    },
    invalidate() { generation++; }
  };
}
