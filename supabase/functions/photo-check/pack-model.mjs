// Đóng gói mô hình NSFWJS MobileNetV2 (giấy phép MIT, https://github.com/infinitered/nsfwjs) thành web/public/photo-model.bin.
// Chỉ cần chạy lại khi đổi mô hình: npm i --no-save nsfwjs@4.3.0 && node pack-model.mjs <thư mục nsfwjs> <file ra>
// Rồi sửa MODEL_SHA256 trong index.ts theo mã in ra.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const dir = resolve(process.argv[2], 'dist/models/mobilenet_v2') + '/', load = createRequire(import.meta.url);
const model = load(dir + 'model.min.js'), weights = Buffer.from(load(dir + 'group1-shard1of1.min.js'), 'base64');
const specs = model.weightsManifest[0].weights.map((w) => {
  if (w.quantization?.dtype !== 'uint8') throw new Error('kiểu lạ: ' + w.name);
  return [w.name, w.shape, w.quantization.min, w.quantization.scale];
});
const head = Buffer.from(JSON.stringify(specs)), len = Buffer.alloc(4);
len.writeUInt32LE(head.length);
const out = Buffer.concat([len, head, weights]);
writeFileSync(process.argv[3], out);
console.log(out.length, createHash('sha256').update(out).digest('hex'));
