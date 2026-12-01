import { File } from 'expo-file-system';
import type { PickedFile } from '../components/ui';

/**
 * Turn a picked photo/PDF into something FormData can send.
 *
 * Expo SDK 53+ replaces the global `fetch` with `expo/fetch`, which does NOT understand React Native's
 * classic `{ uri, name, type }` file objects (it throws "Unsupported FormDataPart implementation").
 * It does accept `File` objects from `expo-file-system`, which read the bytes from the local file.
 */
export function toUploadFile(picked: PickedFile): File {
  if (!['image/jpeg', 'image/png', 'application/pdf'].includes(picked.type)) throw new Error('Choose a JPG, PNG or PDF document.');
  const file = new File(picked.uri);
  if (file.exists === false) throw new Error('This document is no longer available on your device. Choose it again.');
  // Picker size metadata is optional. Check the local file too before encoding it.
  const size = typeof file.size === 'number' ? file.size : picked.size;
  if (typeof size === 'number' && size > 5 * 1024 * 1024) throw new Error('File must be 5 MB or smaller.');
  if (file.exists === true && size === 0) throw new Error('This file is empty. Choose another document.');
  return file;
}
