/**
 * DEV-ONLY SEED SCRIPT — Populates 14 sample wardrobe items across all 5 main categories.
 *
 * SAFETY GUARD:
 *   Refuses to run when NODE_ENV === 'production' or unless VAULT_ALLOW_DEV_SEED=true.
 *
 * Usage (Windows PowerShell):
 *   $env:VAULT_ALLOW_DEV_SEED="true"; node scripts/seed-wardrobe.mjs <profile-uuid>
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run dev seed script in production.');
  process.exit(1);
}

if (process.env.VAULT_ALLOW_DEV_SEED !== 'true') {
  console.error(
    'DEV-ONLY guard: set VAULT_ALLOW_DEV_SEED=true to run this script.\n' +
      'PowerShell example: $env:VAULT_ALLOW_DEV_SEED="true"; node scripts/seed-wardrobe.mjs <profile-uuid>',
  );
  process.exit(1);
}

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const targetProfileId = process.argv[2];

if (!supabaseUrl || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.');
  process.exit(1);
}

if (!targetProfileId) {
  console.error('Usage: node scripts/seed-wardrobe.mjs <profile-uuid>');
  process.exit(1);
}

// Minimal valid PNG generator (solid editorial color swatch with dark border)
function createPngBuffer(width, height, rgb) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < width; x += 1) {
      const idx = rowStart + 1 + x * 3;
      const isBorder = x < 6 || y < 6 || x >= width - 6 || y >= height - 6;
      raw[idx] = isBorder ? 24 : rgb[0];
      raw[idx + 1] = isBorder ? 24 : rgb[1];
      raw[idx + 2] = isBorder ? 28 : rgb[2];
    }
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const SAMPLE_ITEMS = [
  {
    name: 'Heavyweight Ivory Crew Tee',
    cat: 'clothing',
    sub: 't-shirts',
    primary_color: 'Ivory',
    secondary_color: null,
    rgb: [242, 238, 228],
    style: 'Minimal',
    pattern: 'Solid',
    occasions: ['Casual outing', 'College', 'Travel'],
    seasons: ['Spring', 'Summer'],
    material: 'Supima Cotton',
    fit: 'Regular',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Crisp Poplin Oxford Shirt',
    cat: 'clothing',
    sub: 'shirts',
    primary_color: 'Warm Cream',
    secondary_color: 'Champagne',
    rgb: [232, 224, 208],
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Office', 'Date', 'Family function'],
    seasons: ['All-season'],
    material: 'Egyptian Cotton',
    fit: 'Tailored',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Selvedge Indigo Straight Jeans',
    cat: 'clothing',
    sub: 'jeans',
    primary_color: 'Denim Indigo',
    secondary_color: null,
    rgb: [59, 84, 120],
    style: 'Casual',
    pattern: 'Solid',
    occasions: ['Casual outing', 'College', 'Travel'],
    seasons: ['All-season'],
    material: 'Japanese Raw Denim',
    fit: 'Regular',
    status: 'worn',
    is_favorite: false,
  },
  {
    name: 'Pleated Charcoal Wool Trousers',
    cat: 'clothing',
    sub: 'trousers',
    primary_color: 'Charcoal',
    secondary_color: null,
    rgb: [55, 56, 62],
    style: 'Formal',
    pattern: 'Textured',
    occasions: ['Office', 'Date', 'Family function'],
    seasons: ['Autumn', 'Winter'],
    material: 'Merino Wool',
    fit: 'Tailored',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Double-Breasted Camel Overcoat',
    cat: 'clothing',
    sub: 'jackets',
    primary_color: 'Camel',
    secondary_color: 'Chocolate',
    rgb: [185, 141, 90],
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Office', 'Date', 'Travel'],
    seasons: ['Winter', 'Autumn'],
    material: 'Cashmere Blend',
    fit: 'Tailored',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Embroidered Ivory Kurta Ensemble',
    cat: 'clothing',
    sub: 'traditional-clothing',
    primary_color: 'Ivory',
    secondary_color: 'Champagne',
    rgb: [240, 232, 214],
    style: 'Traditional',
    pattern: 'Embroidered',
    occasions: ['Wedding', 'Family function'],
    seasons: ['All-season'],
    material: 'Raw Silk',
    fit: 'Regular',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Minimalist White Leather Sneakers',
    cat: 'footwear',
    sub: 'sneakers',
    primary_color: 'Ivory',
    secondary_color: 'Silver Grey',
    rgb: [236, 235, 232],
    style: 'Minimal',
    pattern: 'Solid',
    occasions: ['Casual outing', 'Travel', 'College'],
    seasons: ['All-season'],
    material: 'Full-Grain Calfskin',
    fit: 'Standard',
    status: 'clean',
    is_favorite: false,
  },
  {
    name: 'Chelsea Obsidian Leather Boots',
    cat: 'footwear',
    sub: 'boots',
    primary_color: 'Obsidian Black',
    secondary_color: null,
    rgb: [24, 24, 28],
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Office', 'Party', 'Date'],
    seasons: ['Autumn', 'Winter'],
    material: 'Box Calf Leather',
    fit: 'Standard',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Brushed Steel Chronograph Watch',
    cat: 'accessories',
    sub: 'watches',
    primary_color: 'Silver Grey',
    secondary_color: 'Obsidian Black',
    rgb: [167, 172, 181],
    style: 'Classic',
    pattern: 'Solid',
    occasions: ['Office', 'Wedding', 'Date'],
    seasons: ['All-season'],
    material: 'Stainless Steel',
    fit: 'Standard',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Tortoiseshell Acetate Sunglasses',
    cat: 'accessories',
    sub: 'sunglasses',
    primary_color: 'Chocolate',
    secondary_color: 'Champagne',
    rgb: [88, 59, 43],
    style: 'Smart-Casual',
    pattern: 'Textured',
    occasions: ['Travel', 'Casual outing'],
    seasons: ['Summer', 'Spring'],
    material: 'Cellulose Acetate',
    fit: 'Standard',
    status: 'clean',
    is_favorite: false,
  },
  {
    name: 'Olive Canvas Weekender Backpack',
    cat: 'bags',
    sub: 'backpacks',
    primary_color: 'Olive',
    secondary_color: 'Chocolate',
    rgb: [93, 102, 68],
    style: 'Casual',
    pattern: 'Solid',
    occasions: ['Travel', 'College'],
    seasons: ['All-season'],
    material: 'Waxed Canvas & Leather',
    fit: 'Standard',
    status: 'clean',
    is_favorite: false,
  },
  {
    name: 'Structured Noir Leather Crossbody',
    cat: 'bags',
    sub: 'sling-bags',
    primary_color: 'Obsidian Black',
    secondary_color: 'Champagne',
    rgb: [20, 20, 22],
    style: 'Minimal',
    pattern: 'Solid',
    occasions: ['Party', 'Date', 'Casual outing'],
    seasons: ['All-season'],
    material: 'Pebbled Leather',
    fit: 'Standard',
    status: 'clean',
    is_favorite: true,
  },
  {
    name: 'Reversible Calfskin Dress Belt',
    cat: 'other-essentials',
    sub: 'belts',
    primary_color: 'Obsidian Black',
    secondary_color: 'Chocolate',
    rgb: [28, 26, 26],
    style: 'Formal',
    pattern: 'Solid',
    occasions: ['Office', 'Wedding'],
    seasons: ['All-season'],
    material: 'Italian Leather',
    fit: 'Standard',
    status: 'clean',
    is_favorite: false,
  },
  {
    name: 'Oud & Bergamot Reserve Eau de Parfum',
    cat: 'other-essentials',
    sub: 'perfumes-and-personal-accessories',
    primary_color: 'Champagne',
    secondary_color: 'Obsidian Black',
    rgb: [212, 184, 140],
    style: 'Evening',
    pattern: 'Solid',
    occasions: ['Party', 'Date', 'Wedding'],
    seasons: ['All-season'],
    material: 'Glass Flacon (100 ml)',
    fit: 'Standard',
    status: 'clean',
    is_favorite: true,
  },
];

async function run() {
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('id, name')
    .eq('id', targetProfileId)
    .maybeSingle();

  if (profErr || !profile) {
    console.error(`Profile ${targetProfileId} not found.`);
    process.exit(1);
  }

  const [{ data: categories }, { data: subcategories }] = await Promise.all([
    supabase.from('categories').select('id, slug'),
    supabase.from('subcategories').select('id, category_id, slug'),
  ]);

  const catBySlug = new Map((categories ?? []).map((c) => [c.slug, c.id]));
  const subByKey = new Map((subcategories ?? []).map((s) => [`${s.category_id}:${s.slug}`, s.id]));

  let created = 0;
  for (const sample of SAMPLE_ITEMS) {
    const categoryId = catBySlug.get(sample.cat);
    const subcategoryId = subByKey.get(`${categoryId}:${sample.sub}`);
    if (!categoryId || !subcategoryId) {
      console.warn(`Skipping ${sample.name}: taxonomy slug missing.`);
      continue;
    }

    const { data: item, error: itemErr } = await supabase
      .from('wardrobe_items')
      .insert({
        profile_id: profile.id,
        name: sample.name,
        category_id: categoryId,
        subcategory_id: subcategoryId,
        primary_color: sample.primary_color,
        secondary_color: sample.secondary_color,
        style: sample.style,
        pattern: sample.pattern,
        occasions: sample.occasions,
        seasons: sample.seasons,
        material: sample.material,
        fit: sample.fit,
        status: sample.status,
        is_favorite: sample.is_favorite,
        is_shared: false,
      })
      .select('id')
      .single();

    if (itemErr || !item) {
      console.error(`Failed inserting ${sample.name}:`, itemErr?.message);
      continue;
    }

    const photoId = randomUUID();
    const storagePath = `${profile.id}/${item.id}/${photoId}.png`;
    const thumbPath = `${profile.id}/${item.id}/${photoId}_thumb.png`;
    const fullPng = createPngBuffer(300, 400, sample.rgb);
    const thumbPng = createPngBuffer(150, 200, sample.rgb);

    await supabase.storage
      .from('wardrobe-photos')
      .upload(storagePath, fullPng, { contentType: 'image/png' });
    await supabase.storage
      .from('wardrobe-photos')
      .upload(thumbPath, thumbPng, { contentType: 'image/png' });

    await supabase.from('item_photos').insert({
      id: photoId,
      item_id: item.id,
      profile_id: profile.id,
      storage_path: storagePath,
      thumbnail_path: thumbPath,
      mime_type: 'image/png',
      byte_size: fullPng.length,
      width: 300,
      height: 400,
      is_primary: true,
      sort_order: 0,
    });

    created += 1;
  }

  console.log(
    `Seeded ${created} sample wardrobe pieces for profile "${profile.name}" (${profile.id}).`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
