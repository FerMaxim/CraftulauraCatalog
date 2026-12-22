const dialog = document.getElementById('cropDialog');
const preview = document.getElementById('cropPreview');
const zoom = document.getElementById('cropZoom');
const horizontal = document.getElementById('cropX');
const vertical = document.getElementById('cropY');

function draw(canvas, image, rectangle) {
  const ctx = canvas.getContext('2d', {alpha: false});
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, ...rectangle, 0, 0, canvas.width, canvas.height);
}

export async function cropPhoto(source, title) {
  const image = new Image();
  image.src = source;
  await image.decode();
  document.getElementById('cropTitle').textContent = title;
  zoom.value = 1;
  horizontal.value = vertical.value = 50;
  const rectangle = () => {
    const size = Math.min(image.naturalWidth, image.naturalHeight) / Number(zoom.value);
    return [
      (image.naturalWidth - size) * Number(horizontal.value) / 100,
      (image.naturalHeight - size) * Number(vertical.value) / 100,
      size,
      size
    ];
  };
  const paint = () => {
    const [, , size] = rectangle();
    horizontal.disabled = image.naturalWidth === size;
    vertical.disabled = image.naturalHeight === size;
    draw(preview, image, rectangle());
  };
  for (const control of [zoom, horizontal, vertical]) control.oninput = paint;
  let last;
  preview.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    last = [event.clientX, event.clientY];
    preview.setPointerCapture(event.pointerId);
  };
  preview.onpointermove = event => {
    if (!last || !preview.hasPointerCapture(event.pointerId)) return;
    const [, , size] = rectangle();
    const scale = size / preview.clientWidth;
    for (const [axis, control, length, point] of [
      [0, horizontal, image.naturalWidth, event.clientX],
      [1, vertical, image.naturalHeight, event.clientY]
    ]) {
      if (length > size) {
        const value = Number(control.value) - (point - last[axis]) * scale / (length - size) * 100;
        control.value = Math.max(0, Math.min(100, value));
      }
      last[axis] = point;
    }
    paint();
  };
  preview.onlostpointercapture = () => { last = undefined; };
  paint();
  dialog.returnValue = '';
  const choice = await new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue), {once: true});
    dialog.showModal();
  });
  for (const control of [zoom, horizontal, vertical]) control.oninput = null;
  preview.onpointerdown = preview.onpointermove = preview.onlostpointercapture = null;
  if (!choice) return null;
  const region = choice === 'crop' ? rectangle() : [0, 0, image.naturalWidth, image.naturalHeight];
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1600 / Math.max(region[2], region[3]));
  canvas.width = Math.max(1, Math.round(region[2] * scale));
  canvas.height = Math.max(1, Math.round(region[3] * scale));
  draw(canvas, image, region);
  return canvas.toDataURL('image/jpeg', 0.88);
}
