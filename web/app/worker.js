// Finds QR codes, away from the picture and the confetti so both stay smooth.
importScripts('zxing-3.1.9.js');
ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => 'zxing-3.1.9.wasm' }, fireImmediately: true }) // from here, never from another server
  .then(() => postMessage({ ready: true }), () => postMessage({ ready: false }));
onmessage = async ({ data }) => {
  let text = null;
  try {
    const picture = new ImageData(new Uint8ClampedArray(data.pixels), data.width, data.height);
    const found = await ZXingWASM.readBarcodes(picture, { formats: ['QRCode'], tryInvert: data.inverted, maxNumberOfSymbols: 1 });
    if (found.length && found[0].isValid) text = found[0].text;
  } catch (e) { console.warn(e); }
  postMessage({ text });
};
