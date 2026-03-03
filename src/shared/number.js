(function initNumberUtils(global) {
  function toNumber(value) {
    const n = Number(value ?? 0);
    return Number.isFinite(n) ? n : 0;
  }

  global.LuriiNumber = {
    toNumber
  };
})(window);
