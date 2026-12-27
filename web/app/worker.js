// Finds QR codes, away from the picture and the confetti so both stay smooth.
importScripts('qr-reader-2.js');
postMessage({ ready: true });
onmessage = ({ data }) => {
  let text = null;
  try {
    const found = readQR({ data: new Uint8ClampedArray(data.pixels), width: data.width, height: data.height });
    if (found) text = found.text;
  } catch (e) { console.warn(e); }
  postMessage({ text });
};
