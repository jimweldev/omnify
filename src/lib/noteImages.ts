import { getDb, inOrder } from "./db";

/** Larger images are made smaller, so the database and its backups stay small. */
const MAX_SIDE = 2000;
const MAX_BYTES = 1024 * 1024;
/** Making these smaller would stop their animation, so they can be larger. */
const MAX_GIF_BYTES = 8 * MAX_BYTES;
const KEPT_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

const readDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

async function encode(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error(`Omnify can't read "${file.name}" as an image`);
  });
  const { width, height } = image;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const isGif = file.type === "image/gif";
  const small = isGif
    ? file.size <= MAX_GIF_BYTES
    : scale === 1 && file.size <= MAX_BYTES;
  if (small && KEPT_TYPES.includes(file.type)) {
    image.close();
    return readDataUrl(file);
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/webp", 0.85);
}

/** Resolves to the image's id. */
export async function addImage(file: File): Promise<string> {
  const data = await encode(file);
  const id = crypto.randomUUID();
  await inOrder(async () => {
    const db = await getDb();
    await db.execute("INSERT INTO note_images (id, data) VALUES ($1, $2)", [id, data]);
  });
  return id;
}

/** Resolves to a data URL, or null if the image no longer exists. */
export async function getImage(id: string): Promise<string | null> {
  const db = await getDb();
  const [row] = await db.select<{ data: string }[]>(
    "SELECT data FROM note_images WHERE id = $1",
    [id],
  );
  return row?.data ?? null;
}

let cleaned = false;

/**
 * Deletes images that no note has. Only once after the app starts, because until it
 * closes, undo or the clipboard can still bring one back.
 */
export async function deleteUnusedImages() {
  if (cleaned) return;
  cleaned = true;
  await inOrder(async () => {
    const db = await getDb();
    await db.execute(
      `DELETE FROM note_images
       WHERE NOT EXISTS (SELECT 1 FROM notes WHERE instr(notes.content, note_images.id))`,
    );
  });
}
