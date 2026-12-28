// Finds QR codes, away from the picture and the confetti so both stay smooth.
importScripts('qr-reader-3.js');
postMessage({ ready: true });
onmessage = ({ data: { pixels, width, height } }) => {
  let found = null;
  try { found = readQR({ data: new Uint8ClampedArray(pixels), width, height }); } catch (e) { console.warn(e); }
  postMessage({ text: found ? found.text : null });
};
