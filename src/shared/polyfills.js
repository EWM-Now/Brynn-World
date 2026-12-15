// Small stand-ins for newer browser features, so slightly older browsers (e.g. Safari 15 on older Macs) still work.
for (const C of [Array, String, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array]) {
  if (!C.prototype.at) {
    Object.defineProperty(C.prototype, 'at', {
      configurable: true, writable: true,
      value(i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return i < 0 || i >= this.length ? undefined : this[i]; },
    });
  }
}
if (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
