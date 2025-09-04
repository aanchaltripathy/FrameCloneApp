import AsyncStorage from '@react-native-async-storage/async-storage';

export const COMMENTS_KEY = '@framecloneapp_comments';
export const DRAWINGS_KEY = '@framecloneapp_drawings';

export type Point = { x: number; y: number };
export type Stroke = { color: string; points: Point[] };

export type CommentItem = {
  id: string;
  text: string;
  time: number; // seconds
  author: string;
  createdAt: string; // ISO string
};

export type DrawingItem = {
  time: number; // seconds (integer)
  strokes: Stroke[];
};

export type DrawingsBySecond = Record<string, Stroke[]>; // key is seconds as string

async function readJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJSON<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // noop
  }
}

export async function saveComment(comment: CommentItem): Promise<void> {
  const current = await readJSON<CommentItem[]>(COMMENTS_KEY, []);
  const updated = [comment, ...current];
  await writeJSON(COMMENTS_KEY, updated);
}

export async function getComments(): Promise<CommentItem[]> {
  return readJSON<CommentItem[]>(COMMENTS_KEY, []);
}

export async function saveDrawing(drawing: DrawingItem): Promise<void> {
  const key = String(Math.floor(drawing.time));
  const current = await readJSON<DrawingsBySecond>(DRAWINGS_KEY, {});
  const updated: DrawingsBySecond = { ...current, [key]: drawing.strokes };
  await writeJSON(DRAWINGS_KEY, updated);
}

export async function getDrawings(): Promise<DrawingsBySecond> {
  return readJSON<DrawingsBySecond>(DRAWINGS_KEY, {});
}
