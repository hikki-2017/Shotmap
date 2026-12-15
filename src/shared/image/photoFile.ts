import { decodeImage, resizeToJpeg } from './canvas';
import { readExif, type ExifInfo } from './exif';

export type PreparedPhoto = { image: Blob; thumb: Blob; exif: ExifInfo };

/** 写真の長辺（保存用・一覧用） */
const IMAGE_LONG = 2000;
const THUMB_LONG = 400;

/** カメラや端末から来た写真を、保存用の大きさとサムネイルにする。EXIFも読む */
export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  const [exif, bitmap] = await Promise.all([readExif(file), decodeImage(file)]);
  try {
    const image = await resizeToJpeg(bitmap, IMAGE_LONG, 0.85);
    const thumb = await resizeToJpeg(bitmap, THUMB_LONG, 0.8);
    return { image: image.blob, thumb: thumb.blob, exif };
  } finally {
    bitmap.close();
  }
}
