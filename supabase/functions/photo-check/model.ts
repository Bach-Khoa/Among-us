// Chạy mô hình NSFWJS MobileNetV2 bằng JavaScript thuần, không thư viện: Edge Function chỉ có 2 giây CPU và 256 MB nên phải gọn.
// Kết quả khớp với TensorFlow.js (xem web/tests/photo.test.ts).

/** Theo đúng thứ tự đầu ra của mô hình. */
export type Scores = { drawing: number; hentai: number; neutral: number; porn: number; sexy: number };
export type Pixels = { width: number; height: number; data: Uint8Array };
type Conv = { w: Float32Array; b: Float32Array; out: number };
type Block = { expand: Conv | null; depth: Conv; project: Conv; stride: 1 | 2; add: boolean };
export type Model = { first: Conv; blocks: Block[]; last: Conv; dense: Conv[] };

const SIZE = 224;

export function parseModel(file: Uint8Array): Model {
  const n = new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  const specs = JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + n))) as [string, number[], number, number][];
  const all = new Map<string, { v: Float32Array; shape: number[] }>();
  let at = 4 + n;
  for (const [name, shape, min, scale] of specs) {
    const v = new Float32Array(shape.reduce((a, b) => a * b, 1));
    for (let i = 0; i < v.length; i++) v[i] = file[at + i] * scale + min;
    at += v.length;
    all.set(name, { v, shape });
  }
  if (at !== file.length) throw new Error('model');
  const get = (k: string) => { const x = all.get(k); if (!x) throw new Error('model'); return x; };
  // Gộp luôn bước chuẩn hoá (batch norm) vào tích chập để lúc chạy đỡ tính.
  const conv = (name: string, bn: string, kernel = 'kernel'): Conv => {
    const w = get(`${name}/${kernel}`).v, g = get(bn + '/gamma').v, beta = get(bn + '/beta').v, mean = get(bn + '/moving_mean').v, va = get(bn + '/moving_variance').v;
    const out = g.length, b = new Float32Array(out), k = g.map((x, i) => x / Math.sqrt(va[i] + 0.001));
    for (let i = 0; i < w.length; i++) w[i] *= k[i % out];
    for (let i = 0; i < out; i++) b[i] = beta[i] - mean[i] * k[i];
    return { w, b, out };
  };
  const blocks: Block[] = [];
  for (let i = 0; i <= 16; i++) {
    const p = i ? `block_${i}_` : 'expanded_conv_';
    blocks.push({
      expand: i ? conv(p + 'expand', p + 'expand_BN') : null, depth: conv(p + 'depthwise', p + 'depthwise_BN', 'depthwise_kernel'), project: conv(p + 'project', p + 'project_BN'),
      stride: [1, 3, 6, 13].includes(i) ? 2 : 1, add: ![0, 1, 3, 6, 10, 13, 16].includes(i),
    });
  }
  const dense = [1, 2, 3].map((i) => ({ w: get(`dense_${i}/kernel`).v, b: get(`dense_${i}/bias`).v, out: get(`dense_${i}/bias`).v.length }));
  return { first: conv('Conv1', 'bn_Conv1'), blocks, last: conv('Conv_1', 'Conv_1_bn'), dense };
}

function relu6(x: Float32Array) { for (let i = 0; i < x.length; i++) { const v = x[i]; x[i] = v < 0 ? 0 : v > 6 ? 6 : v; } return x; }

/** Tích chập 1x1; cũng là lớp dense khi chỉ có một điểm. Bốn kênh một lượt cho nhanh. */
function point(x: Float32Array, c: Conv): Float32Array {
  const { w, b, out } = c, inp = w.length / out, n = x.length / inp, y = new Float32Array(n * out), row = new Float32Array(out);
  for (let p = 0; p < n; p++) {
    row.set(b);
    const s = p * inp;
    let i = 0;
    for (; i + 3 < inp; i += 4) {
      const x0 = x[s + i], x1 = x[s + i + 1], x2 = x[s + i + 2], x3 = x[s + i + 3];
      if (x0 === 0 && x1 === 0 && x2 === 0 && x3 === 0) continue;
      const a = i * out, d = a + out, e = d + out, f = e + out;
      for (let o = 0; o < out; o++) row[o] += x0 * w[a + o] + x1 * w[d + o] + x2 * w[e + o] + x3 * w[f + o];
    }
    for (; i < inp; i++) { const v = x[s + i], a = i * out; for (let o = 0; o < out; o++) row[o] += v * w[a + o]; }
    y.set(row, p * out);
  }
  return y;
}

/** Tích chập 3x3. Bước 2 thì đệm một hàng phía dưới và bên phải, bước 1 đệm đều bốn phía. full: lớp đầu, trộn mọi kênh. */
function conv3(x: Float32Array, size: number, c: Conv, stride: number, full: boolean): Float32Array {
  const { w, b, out } = c, inp = x.length / size / size, half = size / stride, pad = stride === 1 ? 1 : 0, y = new Float32Array(half * half * out);
  for (let r = 0; r < half; r++) for (let q = 0; q < half; q++) {
    const t = (r * half + q) * out;
    for (let o = 0; o < out; o++) y[t + o] = b[o];
    for (let i = 0; i < 3; i++) {
      const yy = r * stride + i - pad;
      if (yy < 0 || yy >= size) continue;
      for (let j = 0; j < 3; j++) {
        const xx = q * stride + j - pad;
        if (xx < 0 || xx >= size) continue;
        const s = (yy * size + xx) * inp, k = (i * 3 + j) * inp * (full ? out : 1);
        if (full) for (let m = 0; m < inp; m++) { const v = x[s + m], a = k + m * out; for (let o = 0; o < out; o++) y[t + o] += v * w[a + o]; }
        else for (let o = 0; o < out; o++) y[t + o] += x[s + o] * w[k + o];
      }
    }
  }
  return y;
}

/** Co ảnh RGBA về 224x224 (nội suy hai chiều, giống lúc NSFWJS chạy), giá trị 0 đến 1. */
function shrink({ width, height, data }: Pixels): Float32Array {
  const out = new Float32Array(SIZE * SIZE * 3), ky = (height - 1) / (SIZE - 1), kx = (width - 1) / (SIZE - 1);
  for (let r = 0, t = 0; r < SIZE; r++) {
    const y = r * ky, y0 = Math.floor(y), y1 = Math.min(height - 1, y0 + 1), fy = y - y0;
    for (let q = 0; q < SIZE; q++) {
      const x = q * kx, x0 = Math.floor(x), x1 = Math.min(width - 1, x0 + 1), fx = x - x0;
      const a = (y0 * width + x0) * 4, b = (y0 * width + x1) * 4, c = (y1 * width + x0) * 4, d = (y1 * width + x1) * 4;
      for (let m = 0; m < 3; m++) {
        const top = data[a + m] + (data[b + m] - data[a + m]) * fx, low = data[c + m] + (data[d + m] - data[c + m]) * fx;
        out[t++] = (top + (low - top) * fy) / 255;
      }
    }
  }
  return out;
}

export function classify(m: Model, px: Pixels): Scores {
  let size = SIZE / 2, x = relu6(conv3(shrink(px), SIZE, m.first, 2, true));
  for (const b of m.blocks) {
    let y = b.expand ? relu6(point(x, b.expand)) : x;
    y = relu6(conv3(y, size, b.depth, b.stride, false));
    size /= b.stride;
    y = point(y, b.project);
    if (b.add) for (let i = 0; i < y.length; i++) y[i] += x[i];
    x = y;
  }
  x = relu6(point(x, m.last));
  let v: Float32Array = new Float32Array(m.last.out);
  for (let i = 0; i < x.length; i++) v[i % v.length] += x[i] / (size * size);
  m.dense.forEach((d, i) => { v = point(v, d); if (i < 2) v = v.map((z) => Math.max(0, z)); });
  const top = Math.max(...v), e = Array.from(v, (z) => Math.exp(z - top)), sum = e.reduce((a, b) => a + b, 0);
  const [drawing, hentai, neutral, porn, sexy] = e.map((z) => z / sum);
  return { drawing, hentai, neutral, porn, sexy };
}
